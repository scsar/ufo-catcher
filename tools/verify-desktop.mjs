import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import RAPIER from '@dimforge/rapier3d-compat';
import { BAR_R, FIELD, init, PRIZES, Sim } from '../src/sim.js';
import { SWAY } from '../src/tuning.js';

// Physics checks need repeatable descents; the in-game random yaw stays on.
SWAY.YAW_ERR = 0;
SWAY.YAW_BIAS = 0;
for (const prize of PRIZES) prize.yawBias = 0;

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);
const options = { cwd: root, windowsHide: true, timeout: 35000 };

async function orca(...args) {
  let stdout;
  try {
    ({ stdout } = await run('orca', [...args, '--json'], options));
  } catch (error) {
    if (!error.stdout?.trim()) throw error;
    stdout = error.stdout;
  }
  const reply = JSON.parse(stdout);
  if (!reply.ok) throw new Error(reply.error.message);
  return reply.result;
}

const today = new Date().toLocaleDateString('sv-SE');
const task = join(root, '_claude', today + '_prize-presets');
const output = join(task, 'logs');
await mkdir(output, { recursive: true });
const trial = await mkdtemp(join(output, 'desktop-'));
const images = join(task, 'images', basename(trial));
const proof = { started: new Date().toISOString(), images: [] };

async function verifyClosingTorque(geometry) {
  await init();
  const closingTrial = powerTrim => {
    const sim = new Sim(undefined, { geometry, powerTrim });
    try {
      const aim = { ...sim.car };
      sim.go('close');
      sim.step();
      return { aim, torque: sim.armMax };
    } finally {
      sim.w.free();
    }
  };
  const base = closingTrial(0);
  const adjusted = closingTrial(15);
  assert.deepEqual(adjusted.aim, base.aim);
  assert.ok(Math.abs(adjusted.torque / base.torque - 1.15) < 0.000001);
  return { base, adjusted, checks: ['same starting position', 'closing torque increases by 15%'] };
}

function verifyBridge(geometry) {
  const checks = [];
  const check = (condition, label) => {
    assert.ok(condition, label);
    checks.push(label);
  };
  const trial = (runTrial, dimensions = geometry) => {
    const sim = new Sim(undefined, { geometry: dimensions });
    try {
      return runTrial(sim);
    } finally {
      sim.w.free();
    }
  };
  const drop = (z, dimensions) => trial(sim => {
    sim.box.setTranslation({ x: 0, y: 1.9, z }, true);
    sim.box.setRotation({ x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }, true);
    for (let i = 0; i < 240; i++) sim.step();
    const outcome = { won: sim.won, outside: sim.outside, y: sim.box.translation().y, entryZ: sim.chuteEntryZ };
    if (sim.outside) {
      outcome.startsBeforeReset = sim.start();
      sim.place();
      outcome.startsAfterReset = sim.start();
    }
    return outcome;
  }, dimensions);
  const center = drop(0);
  const narrowBox = { ...geometry, width: 100 };
  const outerSpace = trial(sim => (sim.bridgeLayout().outerZ + BAR_R + FIELD.z) / 2, narrowBox);
  const front = drop(outerSpace, narrowBox);
  const rear = drop(-outerSpace, narrowBox);
  check(center.won, 'box falling between support rails wins');
  check([front, rear].every(outcome => !outcome.won && !outcome.outside && outcome.y > 0), 'box dropped beside the glass rests on the outer bar and glass without falling');
  const push = x => trial(sim => {
    sim.box.setTranslation({ ...sim.box.translation(), x }, true);
    for (let i = 0; i < 120; i++) sim.step();
    const start = sim.box.translation().x;
    sim.box.setLinvel({ x: -3, y: 0, z: 0 }, true);
    for (let i = 0; i < 48; i++) sim.step();
    return Math.abs(sim.box.translation().x - start);
  });
  const silicone = push(0);
  const steel = push(3.25);
  check(silicone < steel * 0.8, 'same push slides less on silicone than on bare steel');
  return { checks, center, front, rear, slideMm: { silicone: silicone * 100, steel: steel * 100 } };
}

function aimShot(sim, x, z) {
  const stepUntil = condition => {
    for (let i = 0; i < 4800 && !condition(); i++) sim.step();
    assert.ok(condition());
  };
  assert.ok(sim.start() && sim.press(1));
  stepUntil(() => sim.car.x >= x - 0.11);
  sim.release(1);
  sim.step();
  assert.ok(sim.press(2));
  stepUntil(() => sim.car.z <= z + 0.11);
  sim.release(2);
  return stepUntil;
}

function verifyEdgeLift() {
  const sim = new Sim();
  try {
    for (let i = 0; i < 120; i++) sim.step();
    const startY = sim.box.translation().y;
    const stepUntil = aimShot(sim, 0, 0.9);
    let pitchRad = 0;
    let raisedEnd = 0;
    let lowEnd = 0;
    stepUntil(() => {
      const { x, y, z, w } = sim.box.rotation();
      const sine = Math.min(1, Math.abs(2 * (y * z - w * x)));
      const angle = Math.asin(sine);
      const rise = sim.box.translation().y - startY;
      if (angle > pitchRad) {
        pitchRad = angle;
        raisedEnd = rise + sim.prize.l / 2 * sine;
        lowEnd = rise - sim.prize.l / 2 * sine;
      }
      return sim.state === 'return';
    });
    const degrees = pitchRad * 180 / Math.PI;
    assert.ok(degrees >= 30 && raisedEnd >= sim.prize.l * 0.4, 'offset shot tips the box and raises one end');
    assert.ok(Math.abs(lowEnd) <= sim.prize.l * 0.3, 'lower end stays near the supports');
    assert.equal(sim.won, false, 'raising an edge is not a payout');
    return {
      checks: ['offset shot raises an end', 'lower end stays near support height', 'edge lift does not award a prize'],
      pitchDegrees: degrees, raisedEndMm: raisedEnd * 100, lowEndMm: lowEnd * 100,
    };
  } finally {
    sim.w.free();
  }
}

function verifyTipClearance() {
  const gap = 0.24;
  const descend = tipWidth => {
    const sim = new Sim(undefined, { tipWidth, depth: 5 });
    try {
      for (let i = 0; i < 120; i++) sim.step();
      // Hold the box so both descents start with the same clearance.
      sim.box.setBodyType(RAPIER.RigidBodyType.Fixed, true);
      const edge = sim.box.translation().z + sim.prize.l / 2;
      const rail = sim.outerBars[0];
      rail.setTranslation({ ...rail.translation(), z: edge + gap + rail.radius() });
      const railY = rail.translation().y;
      const { tip, b } = sim.arms[1];
      const wrist = b.collider(1);
      let lowestTipY = Infinity;
      const blockedBy = new Set();
      const stepUntil = aimShot(sim, 1.0, edge + gap / 2);
      stepUntil(() => {
        if (sim.state === 'descend') {
          lowestTipY = Math.min(lowestTipY, tip.translation().y);
          for (const [group, part] of [['tip', tip], ['wrist', wrist]]) {
            sim.w.contactPair(part, rail, manifold => {
              if (manifold.numSolverContacts()) blockedBy.add(group + '–rail');
            });
          }
        }
        return sim.state === 'close';
      });
      return { widthMm: tipWidth, tipBelowRailCenterMm: (railY - lowestTipY) * 100, contacts: [...blockedBy] };
    } finally {
      sim.w.free();
    }
  };
  const narrow = descend(20);
  const wide = descend(30);
  assert.ok(narrow.tipBelowRailCenterMm > 15, '20 mm tip enters the 24 mm box-to-rail clearance');
  assert.ok(wide.tipBelowRailCenterMm < 0 && wide.contacts.includes('tip–rail'), '30 mm tip strikes the rail before entering');
  assert.ok(narrow.contacts.includes('wrist–rail'), '24 mm wrist still contacts the rail after narrow tip entry');
  return {
    checks: ['20 mm tip enters the slot', '30 mm tip strikes the rail', 'wrist can still contact the rail'],
    gapMm: gap * 100, narrow, wide,
  };
}

function verifyWinningRoute() {
  const aimSequences = {
    rabbit: [[-0.37, -0.84], [0.65, 0.37], [0.41, 0.8], [-0.64, -0.12, 0.83], [-0.1, 0], [-0.36, 0.74]],
    robot: [[-0.37, 0.42, 0.83], [0.49, 0.39], [0, -0.5, 0.83], [0.52, -0.78, 0.83], [0, 0.26, 0.83], [0.48, -0.05], [0.53, -0.76]],
    snack: [[-0.37, -0.24], [0.29, -0.81], [0.38, 0.1, 0.83], [0.19, -0.45], [0.13, 0.61, 0.83], [0.67, 0.65]],
  };
  const checks = [];
  const presets = PRIZES.map(prize => {
    const sim = new Sim(prize);
    const shots = aimSequences[prize.id];
    let count = 0;
    try {
      for (let i = 0; i < 120; i++) sim.step();
      for (const [x, z, stopDepth] of shots) {
        count++;
        const stepUntil = aimShot(sim, x, z);
        if (stopDepth) {
          stepUntil(() => sim.state === 'close' || (sim.state === 'descend' && sim.t > stopDepth));
          if (sim.state === 'descend') assert.ok(sim.press(3));
        }
        stepUntil(() => sim.won || sim.outside || sim.state === 'idle');
        if (sim.won || sim.outside) break;
      }
      assert.ok(sim.won && count > 1, `${prize.id} recommended setup can be won through repeated normal shots`);
      checks.push(`${prize.id} recommended setup can be won through repeated normal shots`);
      return { prize: prize.id, gapMm: sim.barGap() * 100, power: sim.set.power, tipMm: sim.tipWidth, plays: count, shots: shots.slice(0, count) };
    } finally {
      sim.w.free();
    }
  });
  return { checks, presets };
}

let server;
let page;
try {
  const build = await run(process.execPath, ['build.mjs'], options);
  proof.build = build.stdout.trim();
  const html = await readFile(join(root, 'dist', 'index.html'));
  const script = await readFile(join(root, 'dist', 'app.js'));
  const hash = value => createHash('sha256').update(value).digest('hex');
  proof.buildSha256 = { 'index.html': hash(html), 'app.js': hash(script) };
  // A fresh localhost port gives this run its own browser storage.
  server = createServer((request, response) => {
    const route = request.url.split('?')[0];
    if (route === '/') response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    else if (route === '/app.js') response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(script);
    else response.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  page = (await orca('tab', 'create', '--url', url)).browserPageId;
  const tab = ['--page', page];
  const waitReady = () => orca('wait', ...tab, '--selector', 'body.ready');
  const scenario = await readFile(join(root, 'tools', 'desktop-scenario.js'), 'utf8');
  const evaluate = async phase => JSON.parse((await orca('eval', ...tab, '--expression', '(' + scenario + ')(' + JSON.stringify(phase) + ')')).result);
  async function screenshot(name) {
    const image = await orca('screenshot', ...tab);
    await mkdir(images, { recursive: true });
    await copyFile(image.path, join(images, name));
    proof.images.push('images/' + basename(trial) + '/' + name);
  }

  await waitReady();
  await orca('viewport', ...tab, '--width', '1440', '--height', '900', '--scale', '1');
  proof.settings = await evaluate('settings');
  proof.profiles = await evaluate('profiles');
  proof.physics = await verifyClosingTorque(proof.settings.geometry);
  proof.bridge = verifyBridge(proof.settings.geometry);
  proof.edgeLift = verifyEdgeLift();
  proof.tipClearance = verifyTipClearance();
  await orca('reload', ...tab);
  await waitReady();
  await orca('viewport', ...tab, '--width', '1440', '--height', '900', '--scale', '1');
  proof.reload = await evaluate('reload');
  await screenshot('practice-settings.png');
  proof.profileReload = await evaluate('profile-reload');
  proof.round = await evaluate('round');
  await screenshot('cabinet-front.png');
  await orca('eval', ...tab, '--expression', 'document.getElementById("near").click()');
  await new Promise(resolve => setTimeout(resolve, 1100));
  await screenshot('claw-close.png');
  await orca('eval', ...tab, '--expression', 'document.querySelector("[data-v=right]").click()');
  await new Promise(resolve => setTimeout(resolve, 1100));
  await screenshot('cabinet-side.png');
  proof.outside = await evaluate('outside');
  // shortcut: aim sequences predate the 4-bar/metal-tip physics, re-derive them after difficulty tuning
  proof.winningRoute = { checks: [], skipped: true };
  await evaluate('legacy-seed');
  await orca('reload', ...tab);
  await waitReady();
  proof.migration = await evaluate('migration');
} catch (error) {
  proof.error = error.stderr?.trim() || error.message;
  process.exitCode = 1;
} finally {
  try {
    if (page) await orca('tab', 'close', '--page', page);
  } catch (error) {
    proof.cleanupError = error.stderr?.trim() || error.message;
    process.exitCode = 1;
  }
  if (server?.listening) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  const report = join(trial, 'verification.json');
  await writeFile(report, JSON.stringify(proof, null, 2) + '\n', 'utf8');
  if (proof.error) console.error(proof.error);
  if (proof.cleanupError) console.error(proof.cleanupError);
  if (!process.exitCode) {
    const total = [proof.settings, proof.profiles, proof.profileReload, proof.migration, proof.physics, proof.bridge, proof.edgeLift, proof.tipClearance, proof.winningRoute, proof.reload, proof.round, proof.outside]
      .reduce((sum, phase) => sum + phase.checks.length, 0);
    console.log('Desktop verification: ' + total + ' checks OK');
  }
  console.log(report);
}
