import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import machineBytes from './assets/catcher.glb';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { init, Sim, PRIZES, DEFAULTS, ARM, BAR_R, BRIDGE, FIELD, DT } from './sim.js';
import { CRANE, DIMENSION_LIMITS, MAX_POWER_TRIM, MM_PER_UNIT, TAB, TIP_WIDTHS_MM, practiceDefaults, practiceGeometryError, tipWidthMm } from './tuning.js';
import { boxMaterials, tex } from './art.js';
import { unlock, motor, music, fx, snd, apply } from './audio.js';

const $ = (id) => document.getElementById(id),
  KEY = 'hashiwatashi-1';
const fresh = { wallet: 3000, spent: 0, credits: 0, prize: 0, plays: 0, won: [], prizeSettings: {}, sound: true, music: true };
let S = { ...fresh };
let migratedSettings = false;
try {
  const { set: legacySettings, ...saved } = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {};
  S = { ...fresh, ...saved };
  if (!Number.isInteger(S.prize) || !PRIZES[S.prize]) S.prize = 0;
  if (!S.prizeSettings || typeof S.prizeSettings !== 'object' || Array.isArray(S.prizeSettings)) S.prizeSettings = {};
  const prize = PRIZES[S.prize];
  if (legacySettings && typeof legacySettings === 'object' && !S.prizeSettings[prize.id]) {
    // Legacy saves stored the gap adjustment rather than the effective gap.
    const legacyBaseGap = { rabbit: 2, robot: 1.65, snack: 1.4 }[prize.id];
    const gapOffset = Number.isFinite(legacySettings.gap) ? legacySettings.gap : 0;
    S.prizeSettings[prize.id] = { ...DEFAULTS, ...legacySettings, gap: legacyBaseGap - prize.gap + gapOffset };
    migratedSettings = true;
  }
} catch {}
const currentPrize = () => PRIZES[S.prize];
function settingsFor(prize) {
  const settings = { ...practiceDefaults(prize), ...S.prizeSettings[prize.id] };
  settings.tipWidth = tipWidthMm(settings.tipWidth);
  return settings;
}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {}
};
if (migratedSettings) save();
snd.on = S.sound;
snd.music = S.music;
let sim,
  boxMesh,
  view = 'front',
  yaw = 0,
  pitch = 0.2,
  tyaw = 0,
  tpitch = 0.2,
  near = false,
  zoom = 0,
  winT = 0;

// ---------- 3D ----------
let R;
try {
  R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
} catch {
  $('led').textContent = '이 브라우저에서는 3D(WebGL)를 쓸 수 없어요';
  throw new Error('no webgl');
}
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.NeutralToneMapping;
R.toneMappingExposure = 0.95;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#140f22');
scene.fog = new THREE.Fog('#140f22', 26, 58);
scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const M = {
  white: std('#f6f3ee'),
  steel: std('#d3e0e3', { metalness: 0.84, roughness: 0.24 }),
  rub: std('#70a891', { roughness: 0.76 }),
};
const add = (geo, mat, x = 0, y = 0, z = 0, p = scene, sh = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = sh;
  p.add(m);
  return m;
};
const B = (x, y, z) => new THREE.BoxGeometry(x, y, z),
  Cy = (a, b, h, n = 32) => new THREE.CylinderGeometry(a, b, h, n);
const X = FIELD.x, Z = FIELD.z, RAIL = 11.0;
const floor = add(B(2 * X, 0.12, 2 * Z + 0.3), M.white, 0, -3.5, 0);
floor.rotation.x = 0.22;
const sign = tex(1536, 160, (g, w, h) => {
  g.fillStyle = '#193437';
  g.fillRect(0, 0, w, h);
  g.font = 'bold 86px "Malgun Gothic",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e5fafa';
  g.fillText('하시와타시 캐처', w / 2, h / 2);
});
add(new THREE.PlaneGeometry(7.70, 0.64), new THREE.MeshBasicMaterial({ map: sign }), 0, 11.60, Z + 0.347, scene, false);
// 오락실 바닥: 어두운 카펫에 네온 무늬
const carpet = tex(512, 512, (g, w, h) => {
  g.fillStyle = '#1c1530';
  g.fillRect(0, 0, w, h);
  g.lineWidth = 6;
  for (const [c, x, y, r] of [['#3fd0c9', 90, 110, 46], ['#e0559a', 330, 200, 34], ['#f2c14e', 200, 400, 40], ['#6f7bff', 430, 450, 28]]) {
    g.strokeStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#4a3d6e';
  for (let i = 0; i < 260; i++) g.fillRect((i * 97) % w, (i * 53) % h, 4, 4);
});
carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
carpet.repeat.set(14, 14);
add(new THREE.PlaneGeometry(120, 120), std('#ffffff', { map: carpet, roughness: 0.9 }), 0, -7.77, 0, scene, false).rotation.x = -Math.PI / 2;
// 주변 크레인 기계: 몸체, 어두운 유리창, 빛나는 상단 간판과 버튼 패널
const cabinet = (x, z, rot, glow) => {
  const g = new THREE.Group();
  scene.add(g);
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  add(B(7.3, 16.3, 5.2), std('#2b2740', { roughness: 0.55 }), 0, 0.4, 0, g, false);
  add(B(6.4, 9.0, 0.1), std('#0d1420', { roughness: 0.1, metalness: 0.3 }), 0, 2.4, 2.62, g, false);
  add(B(6.8, 1.3, 0.2), new THREE.MeshBasicMaterial({ color: glow }), 0, 7.9, 2.65, g, false);
  add(B(6.8, 0.12, 0.14), new THREE.MeshBasicMaterial({ color: glow }), 0, -2.3, 2.7, g, false);
};
const neon = ['#3fd0c9', '#e0559a', '#f2c14e', '#6f7bff'];
[-18, -9, 9, 18].forEach((x, i) => cabinet(x, -14, 0, neon[i]));
[-6, 6].forEach((z, i) => {
  cabinet(-20, z, Math.PI / 2, neon[(i + 1) % 4]);
  cabinet(20, z, -Math.PI / 2, neon[(i + 3) % 4]);
});
// 조명
scene.add(new THREE.HemisphereLight('#eafdff', '#777f86', 1.2));
const key = new THREE.SpotLight('#effaff', 270, 24, 0.78, 0.7, 1.8);
key.position.set(1.6, 10.65, 3.05);
key.target.position.set(0, 0, 0);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.camera.near = 3;
scene.add(key, key.target);
// 봉
for (const x of [-X - 0.02, X + 0.02]) add(B(0.14, 0.14, 2 * Z), M.steel, x, -0.31, 0);
const sceneGroup = () => {
  const group = new THREE.Group();
  scene.add(group);
  return group;
};
const bars = [1, -1].map(() => {
  const g = sceneGroup();
  const end = X - BRIDGE.sleeveEnd;
  for (const side of [-1, 1]) {
    const b = add(Cy(BAR_R, BAR_R, end), M.steel, side * (BRIDGE.sleeveEnd + end / 2), 0, 0, g);
    b.rotation.z = Math.PI / 2;
  }
  const r = add(Cy(BAR_R, BAR_R, 2 * BRIDGE.sleeveEnd), M.rub, 0, 0, 0, g);
  r.rotation.z = Math.PI / 2;
  return g;
});
const outerBars = bars.map(() => {
  const group = sceneGroup();
  add(Cy(BAR_R, BAR_R, 2 * X), M.steel, 0, 0, 0, group).rotation.z = Math.PI / 2;
  return group;
});
function placeBars() {
  const { halfSpan, outerZ, outerY, rearOuterY } = sim.bridgeLayout();
  bars.forEach((bar, i) => { bar.position.z = i ? -halfSpan : halfSpan; });
  outerBars[0].position.set(0, outerY, outerZ);
  outerBars[1].position.set(0, rearOuterY, -outerZ);
}
// 크레인
const gantry = sceneGroup(), trolley = sceneGroup(), head = sceneGroup(), arms = [sceneGroup(), sceneGroup()];
gantry.position.y = RAIL - 0.12;
trolley.position.y = RAIL - 0.30;
const poleA = add(Cy(0.13, 0.13, 1, 20), M.steel),
  poleB = add(Cy(0.09, 0.09, 1, 20), M.steel);
let tips, tipMeshes;
async function loadMachine() {
  const { scene: asset } = await new GLTFLoader().parseAsync(machineBytes.buffer, '');
  asset.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = node.receiveShadow = !node.material.transparent;
    if (node.material.transparent) node.material.depthWrite = false;
  });
  const part = (name) => {
    const node = asset.getObjectByName(name);
    if (!node) throw new Error('Missing machine model part: ' + name);
    return node;
  };
  tips = ['RightArmTipContact', 'LeftArmTipContact'].map(part);
  tipMeshes = ['RightArmTip', 'LeftArmTip'].map(part);
  for (const mesh of tipMeshes) mesh.geometry.computeBoundingBox();
  scene.add(part('Cabinet'));
  for (const [name, target] of [['Gantry', gantry], ['Trolley', trolley], ['Head', head], ['RightArm', arms[0]], ['LeftArm', arms[1]]]) {
    target.add(part(name));
  }
  const clamp = part('RailClamp');
  for (const span of [...bars, ...outerBars]) {
    for (const side of [-1, 1]) {
      const end = clamp.clone(true);
      end.position.x = side * (X - 0.07);
      span.add(end);
    }
  }
}
function resizeTips() {
  for (const mesh of tipMeshes) mesh.scale.z = sim.tipWidth / DEFAULTS.tipWidth;
}
function makeBox() {
  if (boxMesh) {
    scene.remove(boxMesh);
    boxMesh.geometry.dispose();
    boxMesh.children.forEach((c) => c.geometry.dispose());
    boxMesh.material.forEach((m) => {
      m.map.dispose();
      m.dispose();
    });
  }
  const p = sim.prize;
  boxMesh = add(B(p.w, p.h, p.l), boxMaterials(p));
  if (sim.hasTab) {
    const tab = new THREE.Mesh(B(p.w - 0.04, TAB.h, TAB.t), boxMesh.material[2]);
    tab.position.set(0, p.h / 2 + TAB.h / 2, -p.l / 2 + TAB.t / 2);
    boxMesh.add(tab);
  }
}
const UP = new THREE.Vector3(0, 1, 0),
  v1 = new THREE.Vector3(),
  v2 = new THREE.Vector3();
const rod = (m, a, b) => {
  const d = b.clone().sub(a),
    L = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  m.scale.y = L;
  m.quaternion.setFromUnitVectors(UP, d.normalize());
};
const copy = (m, b) => {
  m.position.copy(b.translation());
  m.quaternion.copy(b.rotation());
};
function sync() {
  copy(boxMesh, sim.box);
  copy(head, sim.head);
  arms.forEach((a, i) => copy(a, sim.arms[i].b));
  const c = sim.car;
  gantry.position.x = trolley.position.x = c.x;
  trolley.position.z = c.z;
  v1.set(c.x, RAIL - 0.49, c.z);
  v2.set(0, 0.48, 0).applyQuaternion(head.quaternion).add(head.position);
  rod(poleB, v1, v2);
  rod(poleA, v1, v1.clone().lerp(v2, 0.5));
}
function size() {
  const w = $('stage').clientWidth,
    h = $('stage').clientHeight;
  R.setPixelRatio(Math.min(devicePixelRatio, 2));
  R.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
function camera(dt) {
  const k = 1 - Math.exp(-dt * 7);
  yaw += (tyaw - yaw) * k;
  pitch += (tpitch - pitch) * k;
  zoom += ((near ? 1 : 0) - zoom) * k;
  const side = Math.abs(Math.sin(yaw)),
    half = THREE.MathUtils.degToRad(17),
    wide = X * (1 - side) + Z * side + 0.5,
    tall = THREE.MathUtils.lerp(10.4, 3.05, zoom);
  const d = Math.max(tall, (1 - 0.30 * zoom) * wide / cam.aspect) / Math.tan(half) + 2.9,
    ty = THREE.MathUtils.lerp(2.2, 1.65, zoom);
  cam.position.set(Math.sin(yaw) * Math.cos(pitch) * d, ty + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
  cam.lookAt(0, ty, 0);
}
const VIEWS = { left: -Math.PI / 2, front: 0, right: Math.PI / 2 };
function setView(v) {
  view = v;
  tyaw = VIEWS[v];
  tpitch = v === 'front' ? 0.2 : 0.08;
  document.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v));
}

// ---------- 게임 ----------
const won = (n) => n.toLocaleString('ko-KR') + '엔';
const MSG = {
  moveX: '1단계 · 오른쪽 이동 중. 버튼을 떼면 멈춰요.',
  waitZ: '2단계 · 2번을 누르고 있으면 안쪽으로 움직여요.',
  moveZ: '2단계 · 안쪽 이동 중. 버튼을 떼면 집게가 내려가요.',
  open: '집게가 벌어집니다',
  descend: '3단계 · 3번을 눌러 하강을 멈출 수 있어요.',
  close: '집는 중',
  lift: '올라갑니다',
  return: '돌아가는 중',
  drop: '집게를 놓는 중',
  reset: '돌아가는 중',
  ready: '1단계 · 1번을 누르고 있으면 오른쪽으로 움직여요.',
};
const CONTROL_STATES = [
  ['ready', 'moveX'],
  ['waitZ', 'moveZ'],
  ['descend'],
];
const PRESSED_STATES = ['moveX', 'moveZ', 'close'];
let heldControl = null;
function ui() {
  const idleMessage = sim.outside
    ? '경품이 봉 바깥으로 떨어졌어요. 직원 호출로 다시 놓아주세요.'
    : '동전을 넣어주세요. 한 판 100엔';
  const message = sim.won
    ? '축하합니다! 경품이 나왔어요'
    : sim.state === 'idle'
      ? idleMessage
      : MSG[sim.state];
  const led = $('led');
  if (led.textContent !== message) led.textContent = message;
  $('cr').textContent = S.credits;
  $('wal').textContent = won(S.wallet);
  $('sp').textContent = won(S.spent);
  $('pl').textContent = S.plays + '판';
  $('got').textContent = S.won.length + '개';
  if (heldControl && sim.state !== PRESSED_STATES[heldControl.number - 1]) releaseHeldControl();
  CONTROL_STATES.forEach((states, i) => $('b' + (i + 1)).classList.toggle('on', states.includes(sim.state)));
  $('snd').setAttribute('aria-pressed', S.sound);
  $('mus').setAttribute('aria-pressed', S.music);
  $('staff').disabled = $('practice').disabled = !calm();
  $('c100').disabled = $('c500').disabled = sim.outside;
}
const calm = () => (sim.state === 'idle' || sim.state === 'ready') && !sim.won;
function tryStart() {
  if (S.credits > 0 && sim.state === 'idle' && !sim.won) sim.start();
}
function coin(yen) {
  unlock();
  if (S.wallet < yen) {
    openDlg('money');
    return;
  }
  S.wallet -= yen;
  S.spent += yen;
  S.credits += yen === 500 ? 6 : 1;
  fx.coin();
  tryStart();
  save();
  ui();
}
function press(n, source) {
  if (heldControl) return false;
  unlock();
  if (n === 1 && sim.state === 'idle' && !sim.outside) {
    $('led').textContent = '먼저 동전을 넣어주세요';
    return false;
  }
  if (!sim.press(n)) return false;
  heldControl = { number: n, source };
  $('b' + n).classList.add('dn');
  fx.click();
  if (n === 1) {
    S.credits--;
    S.plays++;
    save();
  }
  ui();
  return true;
}
function releaseHeldControl() {
  if (!heldControl) return;
  const { number } = heldControl;
  heldControl = null;
  $('b' + number).classList.remove('dn');
  sim.release(number);
}
function onEvent(e) {
  if (e.type === 'hit') fx.hit(e.v);
  if (e.type === 'win') {
    S.won.push({ id: sim.prize.id, plays: S.plays });
    save();
    fx.win();
    winT = performance.now();
  }
  if (e.type === 'state') {
    if (['waitZ', 'open', 'close', 'return', 'drop'].includes(e.s)) fx.stop();
    if (e.s === 'idle') tryStart();
  }
  ui();
}
function randomOtherPrize() {
  const i = Math.floor(Math.random() * (PRIZES.length - 1));
  return i >= S.prize ? i + 1 : i;
}
function newPrize(i) {
  S.prize = i;
  S.plays = 0;
  const prize = currentPrize();
  configurePrize(prize, settingsFor(prize));
  save();
  tryStart();
  ui();
}
function configurePrize(prize, settings) {
  sim.set = { ...settings };
  sim.setPrize(prize);
  resizeTips();
  makeBox();
  placeBars();
}
function openDlg(id) {
  releaseHeldControl();
  if (!$(id).open) $(id).showModal();
}
function staffSay(t) {
  $('say').textContent = t;
}
function bind() {
  [1, 2, 3].forEach((n) => {
    const b = $('b' + n);
    b.onpointerdown = (e) => {
      e.preventDefault();
      if (e.button !== 0 || !press(n, e.pointerId)) return;
      try {
        b.setPointerCapture(e.pointerId);
      } catch {}
    };
    b.onpointerup =
      b.onpointercancel =
      b.onlostpointercapture =
        (e) => {
          if (heldControl?.number === n && heldControl.source === e.pointerId) releaseHeldControl();
        };
    b.oncontextmenu = (e) => e.preventDefault();
  });
  const keys = { Digit1: 1, ArrowRight: 1, Numpad1: 1, Digit2: 2, ArrowUp: 2, Numpad2: 2, Digit3: 3, Space: 3, Numpad3: 3 };
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey) return;
    const n = keys[e.code];
    if (n) {
      if (e.code === 'Space' && e.target.matches?.('button') && !/^b\d$/.test(e.target.id)) return;
      e.preventDefault();
      if (!e.repeat) press(n, e.code);
    } else if (e.code === 'KeyC' && !e.repeat) coin(100);
  });
  addEventListener('keyup', (e) => {
    if (heldControl?.source === e.code) releaseHeldControl();
  });
  addEventListener('blur', releaseHeldControl);
  document.addEventListener('visibilitychange', releaseHeldControl);
  $('c100').onclick = () => coin(100);
  $('c500').onclick = () => coin(500);
  document.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => setView(b.dataset.v)));
  $('near').onclick = () => {
    near = !near;
    $('near').setAttribute('aria-pressed', near);
  };
  let d = null;
  const c = $('c');
  c.onpointerdown = (e) => {
    d = [e.clientX, e.clientY];
    c.setPointerCapture(e.pointerId);
  };
  c.onpointermove = (e) => {
    if (!d) return;
    tyaw = THREE.MathUtils.clamp(tyaw - (e.clientX - d[0]) * 0.006, -1.65, 1.65);
    tpitch = THREE.MathUtils.clamp(tpitch + (e.clientY - d[1]) * 0.004, -0.1, 0.5);
    d = [e.clientX, e.clientY];
    document.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', false));
  };
  c.onpointerup = c.onpointercancel = () => (d = null);
  $('snd').onclick = () => {
    unlock();
    snd.on = S.sound = !S.sound;
    apply();
    save();
    ui();
  };
  $('mus').onclick = () => {
    unlock();
    snd.music = S.music = !S.music;
    apply();
    save();
    ui();
  };
  $('staff').onclick = () => {
    staffSay('네, 부르셨어요? 무엇을 도와드릴까요?');
    openDlg('help');
  };
  $('r0').onclick = () => {
    sim.place();
    $('help').close();
    tryStart();
    ui();
  };
  $('r1').onclick = () => {
    if (S.plays < 10) {
      staffSay(`조금만 더 해보시겠어요? 이 경품은 아직 ${S.plays}판 하셨어요. 10판부터 옮겨드릴 수 있어요.`);
      return;
    }
    sim.place(true);
    $('help').close();
    tryStart();
    ui();
  };
  $('r2').onclick = () => {
    $('help').close();
    newPrize(randomOtherPrize());
  };
  $('practice').onclick = () => {
    $('cfg-prize').textContent = currentPrize().name;
    showCfg(sim.set);
    openDlg('cfg');
  };
  const units = { power: '단계', open: '°', depth: '단계' };
  const settingsKeys = [...Object.keys(units), 'powerTrim'];
  const dimensions = Object.keys(DIMENSION_LIMITS);
  const input = (key) => $('s-' + key);
  const tipWidth = input('tip-width');
  for (const width of TIP_WIDTHS_MM) tipWidth.add(new Option(`${width} mm`, width));
  const readDimensions = () => Object.fromEntries(dimensions.map((key) => [key, input(key).valueAsNumber]));
  const form = $('cfg-form');
  let draftSettings, draftDimensions;

  function refreshCfg() {
    for (const [key, unit] of Object.entries(units)) $('o-' + key).textContent = input(key).value + unit;
    const issue = practiceGeometryError(readDimensions());
    $('cfg-error').textContent = issue === 'bridge'
      ? '상자의 앞뒤 길이가 봉 간격보다 길어야 두 봉에 걸칠 수 있어요.'
      : issue === 'range' ? '치수를 각 입력란의 범위 안에서 정수로 입력하세요.'
      : issue === 'fit' ? '이 상자는 기계에 안 들어가거나 바깥 봉 틈으로 빠져요. 상자를 키우거나 봉 간격을 줄이세요.' : '';
    return issue;
  }

  function showCfg(settings) {
    const p = currentPrize();
    draftSettings = settings;
    draftDimensions = practiceGeometryError(settings.geometry) ? {
      gap: Math.round((p.gap + settings.gap) * MM_PER_UNIT),
      width: Math.round(p.w * MM_PER_UNIT),
      height: Math.round(p.h * MM_PER_UNIT),
      length: Math.round(p.l * MM_PER_UNIT),
    } : settings.geometry;
    for (const key of settingsKeys) input(key).value = settings[key];
    tipWidth.value = settings.tipWidth;
    for (const key of dimensions) input(key).value = draftDimensions[key];
    refreshCfg();
  }

  for (const [key, [min, max]] of Object.entries(DIMENSION_LIMITS)) {
    input(key).min = min;
    input(key).max = max;
    $('range-' + key).textContent = min + '–' + max + ' mm';
  }
  input('powerTrim').min = -MAX_POWER_TRIM;
  input('powerTrim').max = MAX_POWER_TRIM;
  $('range-powerTrim').textContent = '−' + MAX_POWER_TRIM + '–+' + MAX_POWER_TRIM + '%';
  form.oninput = refreshCfg;
  $('dflt').onclick = () => showCfg(practiceDefaults(currentPrize()));
  form.onsubmit = (event) => {
    event.preventDefault();
    if (refreshCfg() || !form.reportValidity()) return;
    const geometry = readDimensions();
    const changed = dimensions.some((key) => geometry[key] !== draftDimensions[key]);
    const settings = {
      ...draftSettings,
      ...Object.fromEntries(settingsKeys.map((key) => [key, input(key).valueAsNumber])),
      tipWidth: tipWidthMm(Number(tipWidth.value)),
      geometry: changed ? geometry : draftSettings.geometry,
    };
    const prize = currentPrize();
    S.prizeSettings[prize.id] = settings;
    configurePrize(prize, settings);
    save();
    $('cfg').close();
    tryStart();
    ui();
  };
  $('ex').onclick = () => {
    S.wallet += 3000;
    save();
    $('money').close();
    ui();
  };
  $('winbox').onclose = () => {
    newPrize(randomOtherPrize());
  };
  document.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
}
let last = 0,
  acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (!document.querySelector('dialog[open]')) {
    acc += dt;
    while (acc >= DT) {
      sim.step();
      acc -= DT;
    }
  } else acc = 0;
  for (const e of sim.events.splice(0)) onEvent(e);
  const v = sim.vel,
    run = document.querySelector('dialog[open]') ? 0 : 1;
  motor('travel', (run * Math.hypot(v.x, v.z)) / CRANE.MOVE);
  motor('hoist', (run * Math.abs(v.y)) / CRANE.DOWN);
  motor('arm', run && ['open', 'close', 'release', 'drop', 'reset'].includes(sim.state) && sim.t < 0.45 ? 0.5 : 0);
  music();
  if (winT && now - winT > 1900 && sim.state === 'idle') {
    winT = 0;
    const w = S.won.at(-1),
      p = PRIZES.find((p) => p.id === w.id);
    $('wn').textContent = p.name;
    $('wt').textContent = `${w.plays}판 만에 뽑았어요.`;
    $('winbox').showModal();
  }
  sync();
  camera(dt);
  R.render(scene, cam);
}
(async () => {
  try {
    await Promise.all([
      init(),
      loadMachine(),
      Promise.race([document.fonts.load('40px "Black Han Sans"', '하시와타시'), new Promise((r) => setTimeout(r, 2500))]).catch(
        () => {},
      ),
    ]);
  } catch (e) {
    $('led').textContent = '기계를 불러오지 못했어요. 새로고침 해주세요';
    throw e;
  }
  const prize = currentPrize();
  sim = new Sim(prize, settingsFor(prize));
  resizeTips();
  makeBox();
  placeBars();
  bind();
  setView('front');
  size();
  new ResizeObserver(size).observe($('stage'));
  for (let i = 0; i < 120; i++) sim.step();
  sim.events.length = 0;
  tryStart();
  ui();
  sync();
  window.__g = {
    get sim() {
      return sim;
    },
    get layout() {
      const { width, height, depth } = boxMesh.geometry.parameters;
      return {
        box: [width, height, depth],
        gap: Math.abs(bars[0].position.z - bars[1].position.z) - 2 * BAR_R,
        outerGap: Math.abs(outerBars[0].position.z - bars[0].position.z) - 2 * BAR_R,
        tipWidthsMm: tipMeshes.map(({ geometry: { boundingBox }, scale }) => (boundingBox.max.z - boundingBox.min.z) * scale.z * MM_PER_UNIT),
      };
    },
    get tipError() {
      const [x, y] = ARM.pts.at(-1);
      return tips.map((tip, i) => {
        const { s, b } = sim.arms[i];
        const expected = new THREE.Vector3(s * x, y, 0).applyQuaternion(b.rotation()).add(b.translation());
        return tip.getWorldPosition(new THREE.Vector3()).distanceTo(expected);
      });
    },
    S,
  };
  document.body.classList.add('ready');
  requestAnimationFrame(frame);
})();
