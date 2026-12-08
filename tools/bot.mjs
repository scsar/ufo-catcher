// 각본 테스트 봇: 영상 공략 순서(평평 -> 한쪽 들어 3·4번(또는 1·2번)에 기울여 걸침 -> 세워서 2-3번 사이로)
// 1) 상태별로 상자 기준 조준점마다 손 오차를 넣어 여러 번 쳐서 성공률 표를 만들고
// 2) 그 표의 최선 수로 게임을 반복해 몇 판에 뽑히는지 센다
// 사용법: node tools/bot.mjs [경품 id] [게임 수] [최대 판수]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';

const { init, Sim, PRIZES, ARM, FIELD } = await import('../src/sim.js');
const { practiceDefaults } = await import('../src/tuning.js');
await init();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function sim(prize, pose) {
  const s = new Sim(prize, { power: practiceDefaults(prize).power, tab: false, com: prize.com });
  if (pose) {
    s.box.setTranslation(pose.t, true);
    s.box.setRotation(pose.r, true);
  }
  for (let i = 0; i < 60; i++) s.step();
  return s;
}

// 한 판: 집게를 (x, z) 위에 두고 내려서 집고, 들고, 돌아와서 놓을 때까지
function shoot(prize, pose, x, z) {
  const s = sim(prize, pose), o = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0, w: 1 };
  const y0 = s.box.translation().y;
  s.car = { x, y: FIELD.top, z };
  s.vel = { ...o };
  for (const [b, px, py] of [[s.head, x, FIELD.top], ...s.arms.map((a) => [a.b, x + a.s * ARM.px, FIELD.top + ARM.py])]) {
    b.setTranslation({ x: px, y: py, z }, true);
    b.setRotation(q, true);
    b.setLinvel(o, true);
    b.setAngvel(o, true);
  }
  s.armTarget = 0;
  s.go('open');
  for (let n = 0; n < 8000 && s.state !== 'idle' && !s.won && !s.outside; n++) {
    s.step();
    // 들어 올린 뒤 상자가 집게에 없으면 귀환 이동은 결과에 영향 없음
    if (s.state === 'return' && s.box.translation().y < y0 + 0.3) break;
  }
  for (let n = 0; n < 480 && !s.won && !s.outside; n++) {
    s.step();
    const l = s.box.linvel(), a = s.box.angvel();
    if (n > 60 && Math.hypot(l.x, l.y, l.z) + Math.hypot(a.x, a.y, a.z) < 0.05) break;
  }
  const t = s.box.translation(), r = s.box.rotation();
  const out = { won: s.won, outside: s.outside, t: { x: t.x, y: t.y, z: t.z }, r: { x: r.x, y: r.y, z: r.z, w: r.w } };
  s.w.free();
  return out;
}

// tilt: 상자 위아래 축이 수직에서 기운 각도(0 = 평평, 90 = 세워짐, 180 = 뒤집혀 평평)
const tiltOf = ({ x, z }) => Math.acos(clamp(1 - 2 * (x * x + z * z), -1, 1)) * 57.3;
// roll: 상자 위아래 축이 좌우(x)로 기운 각도, pitch: 앞뒤(z)로 기운 각도
const rollOf = ({ x, y, z, w }) => Math.asin(clamp(2 * (x * y - w * z), -1, 1)) * 57.3;
const pitchOf = ({ x, y, z, w }) => Math.asin(clamp(2 * (y * z + w * x), -1, 1)) * 57.3;
let OUTER_Z = Infinity; // 1·4번 봉 위치. 이보다 바깥에 멈추면 유리벽에 걸린 것
function classify(o, prize) {
  if (o.won) return 'won';
  if (o.outside) return 'out';
  if (Math.abs(o.t.z) > OUTER_Z) return 'stuck';
  const tilt = tiltOf(o.r), flat = tilt < 15 || tilt > 165;
  if (Math.abs(o.t.x) > 2.2 || o.t.y > prize.l) return 'other'; // 봉 끝 밖이나 집게에 들려 옮겨진 상태
  if (flat && Math.abs(o.t.z) < 0.3) return 'flat';
  if (!flat) return 'lean';
  return 'other';
}

if (!isMainThread) {
  parentPort.on('message', ({ id, task }) => parentPort.postMessage({ id, out: shoot(PRIZES.find((p) => p.id === task.prizeId), task.pose, task.x, task.z) }));
} else {
  const prize = PRIZES.find((p) => p.id === (process.argv[2] ?? 'rabbit'));
  if (!prize) throw new Error(`unknown prize: ${process.argv[2]} (${PRIZES.map((p) => p.id).join(', ')})`);
  const GAMES = +(process.argv[3] ?? 5), MAX = +(process.argv[4] ?? 60), NOISE = 0.05; // NOISE: 사람 손 오차 ±0.5cm
  let seed = 12345;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const jitter = () => (rand() * 2 - 1) * NOISE;

  const workers = Array.from({ length: cpus().length }, () => new Worker(new URL(import.meta.url)));
  const queue = [], waiting = new Map();
  let nextId = 0;
  const pump = (w) => {
    const job = queue.shift();
    if (!job) return (w.busy = false);
    w.busy = true;
    waiting.set(job.id, job.resolve);
    w.postMessage({ id: job.id, task: job.task });
  };
  for (const w of workers) {
    w.on('message', ({ id, out }) => {
      waiting.get(id)(out);
      waiting.delete(id);
      pump(w);
    });
    w.on('error', (e) => { console.error(e); process.exit(1); });
  }
  const run = (pose, x, z) => new Promise((resolve) => {
    queue.push({ id: nextId++, task: { prizeId: prize.id, pose, x: clamp(x, FIELD.home.x, FIELD.max.x), z: clamp(z, FIELD.max.z, FIELD.home.z) }, resolve });
    const idle = workers.find((w) => !w.busy);
    if (idle) pump(idle);
  });

  // 조준 오프셋(상자 중심 기준). lean일 때 dz는 상자가 기운 쪽(+) 기준으로 뒤집어 씀
  const OFFSETS = [];
  for (const dx of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) for (let k = -14; k <= 14; k++) OFFSETS.push({ dx, dz: k / 10 });
  const side = (pose) => (pose.t.z < 0 ? -1 : 1);
  const aim = (pose, o) => ({ x: pose.t.x + o.dx, z: pose.t.z + side(pose) * o.dz });

  // 상태별 표: 각 오프셋을 표본 자세들에서 손 오차를 넣어 쳐 보고 다음 상태 비율을 셈
  async function table(poses, reps) {
    return Promise.all(OFFSETS.map(async (o) => {
      const res = await Promise.all(poses.flatMap((pose) => Array.from({ length: reps }, () => {
        const a = aim(pose, o);
        return run(pose, a.x + jitter(), a.z + jitter());
      })));
      const count = {};
      for (const r of res) count[classify(r, prize)] = (count[classify(r, prize)] ?? 0) + 1;
      return { o, n: res.length, count, res };
    }));
  }
  const rate = (row, k) => (row.count[k] ?? 0) / row.n;
  const f = (v) => v.toFixed(2), pct = (v) => (v * 100).toFixed(0) + '%';
  const t0 = Date.now();

  const start = sim(prize, null), st = start.box.translation(), sr = start.box.rotation();
  const flatPose = { t: { x: st.x, y: st.y, z: st.z }, r: { x: sr.x, y: sr.y, z: sr.z, w: sr.w } };
  OUTER_Z = start.bridgeLayout().outerZ;
  start.w.free();
  console.log(`${prize.id} gap ${f(prize.gap)} box ${prize.w}x${prize.h}x${prize.l} power ${practiceDefaults(prize).power}`);

  const flatT = await table([flatPose], 4);
  // 서로 다른 기울어 걸침 자세를 고름(앞뒤·좌우 기울기 5도 단위로 중복 제거)
  const seen = new Set();
  const leanPoses = flatT.flatMap((row) => row.res.filter((r) => classify(r, prize) === 'lean')).filter((r) => {
    const key = [pitchOf(r.r), rollOf(r.r)].map((a) => Math.round(Math.abs(a) / 5)).join();
    return !seen.has(key) && seen.add(key);
  }).slice(0, 12);
  const flatScore = (row) => rate(row, 'won') + rate(row, 'lean');
  flatT.sort((a, b) => flatScore(b) - flatScore(a));
  console.log(`[flat] ${OFFSETS.length} aims x4. best:`);
  for (const row of flatT.slice(0, 5)) console.log(`  dx ${f(row.o.dx)} dz ${f(row.o.dz)} -> lean ${pct(rate(row, 'lean'))} won ${pct(rate(row, 'won'))} out ${pct(rate(row, 'out'))}`);

  let leanT = [];
  if (leanPoses.length) {
    leanT = await table(leanPoses, 2);
    const leanScore = (row) => rate(row, 'won') + 0.1 * rate(row, 'lean');
    leanT.sort((a, b) => leanScore(b) - leanScore(a));
    console.log(`[lean] ${leanPoses.length} sample poses (pitch/roll ${leanPoses.map((p) => pitchOf(p.r).toFixed(0) + '/' + rollOf(p.r).toFixed(0)).join(' ')}). best:`);
    for (const row of leanT.slice(0, 5)) console.log(`  dx ${f(row.o.dx)} dz ${f(row.o.dz)} -> won ${pct(rate(row, 'won'))} lean ${pct(rate(row, 'lean'))} flat ${pct(rate(row, 'flat'))} out ${pct(rate(row, 'out'))}`);
    // 자세별로 몇 개 조준점에서 한 번이라도 뽑혔는지(res는 자세마다 2번씩 순서대로)
    console.log('  per pose (pitch/roll y z: winning aims): ' + leanPoses.map((p, i) => {
      const wins = leanT.filter((row) => row.res.slice(2 * i, 2 * i + 2).some((r) => r.won)).length;
      return `${pitchOf(p.r).toFixed(0)}/${rollOf(p.r).toFixed(0)} y${f(p.t.y)} z${f(p.t.z)}: ${wins}`;
    }).join(' | '));
  } else console.log('[lean] no lean pose reached from flat');

  // 자세별 최선 조준: 그 자세에서 뽑힌 횟수가 많은 순, 같으면 전체 표 순서
  const poseBest = leanPoses.map((p, i) => leanT.reduce((best, row) => {
    const w = row.res.slice(2 * i, 2 * i + 2).filter((r) => r.won).length;
    return w > best.w ? { w, o: row.o } : best;
  }, { w: -1, o: leanT[0]?.o }).o);
  const near = (pose) => {
    const d = (p) => Math.abs(Math.abs(pitchOf(p.r)) - Math.abs(pitchOf(pose.r))) + Math.abs(Math.abs(rollOf(p.r)) - Math.abs(rollOf(pose.r))) + 30 * Math.abs(Math.abs(p.t.z) - Math.abs(pose.t.z));
    return leanPoses.reduce((bi, p, i) => (d(p) < d(leanPoses[bi]) ? i : bi), 0);
  };

  // 게임: flat이면 flat 표 1위, 그 밖에는 가장 비슷한 표본 자세의 최선 조준
  // 구덩이로 빠짐(out)이나 벽에 걸림(stuck)은 직원이 처음 자리로 되돌림(판수는 계속)
  const results = [];
  for (let g = 0; g < GAMES; g++) {
    let pose = flatPose, state = 'flat', plays = 0, resets = 0;
    const trace = [];
    while (plays < MAX && state !== 'won') {
      plays++;
      const best = state === 'flat' || !leanPoses.length ? flatT[0].o : poseBest[near(pose)], a = aim(pose, best);
      const r = await run(pose, a.x + jitter(), a.z + jitter());
      state = classify(r, prize);
      trace.push({ flat: 'f', lean: 'l', other: 'x', won: 'W', out: 'O', stuck: 'S' }[state]);
      if (state === 'out' || state === 'stuck') (resets++, (pose = flatPose), (state = 'flat'));
      else pose = { t: r.t, r: r.r };
    }
    results.push({ state, plays, resets });
    console.log(`game ${g + 1}: ${state === 'won' ? 'WON in ' + plays : 'FAIL ' + plays} resets ${resets}  ${trace.join('')}`);
  }
  const wins = results.filter((r) => r.state === 'won').map((r) => r.plays);
  console.log(`RESULT ${prize.id} won ${wins.length}/${GAMES} plays [${wins.join(',')}] resets [${results.map((r) => r.resets).join(',')}] (${((Date.now() - t0) / 1000).toFixed(0)}s)  trace: f=flat l=lean x=other W=won O=pit S=stuck`);
  for (const w of workers) w.terminate();
}
