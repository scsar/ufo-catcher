// 모든 소리는 Web Audio로 합성
let C,
  out,
  noise,
  motors = {},
  bgmG,
  next = 0,
  beat = 0;
export const snd = { on: true, music: true };
export function unlock() {
  if (C) {
    if (C.state === 'suspended') C.resume();
    return;
  }
  try {
    C = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  out = C.createDynamicsCompressor();
  const m = (snd.master = C.createGain());
  m.gain.value = snd.on ? 0.8 : 0;
  out.connect(m).connect(C.destination);
  noise = C.createBuffer(1, C.sampleRate, C.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  bgmG = C.createGain();
  bgmG.gain.value = snd.music ? 0.16 : 0;
  bgmG.connect(out);
  next = C.currentTime + 0.1;
  for (const [k, f, cut] of [
    ['travel', 92, 520],
    ['hoist', 138, 800],
    ['arm', 310, 1500],
  ]) {
    // 모터: 톱니파 두 개 + 기어 잡음
    const g = C.createGain(),
      lp = C.createBiquadFilter();
    g.gain.value = 0;
    lp.type = 'lowpass';
    lp.frequency.value = cut;
    lp.Q.value = 3;
    const o = [f, f * 2.02].map((q) => {
      const n = C.createOscillator();
      n.type = 'sawtooth';
      n.frequency.value = q;
      n.connect(lp);
      n.start();
      return n;
    });
    const s = C.createBufferSource(),
      sg = C.createGain();
    s.buffer = noise;
    s.loop = true;
    sg.gain.value = 0.35;
    s.connect(sg).connect(lp);
    s.start();
    lp.connect(g).connect(out);
    motors[k] = { g, o, f };
  }
}
export function motor(k, v) {
  const m = motors[k];
  if (!m) return;
  const t = C.currentTime;
  m.g.gain.setTargetAtTime(v > 0.02 ? 0.05 + 0.05 * v : 0, t, 0.03);
  m.o.forEach((o, i) => o.frequency.setTargetAtTime(m.f * (i ? 2.02 : 1) * (0.6 + 0.4 * v), t, 0.04));
}
function tone(f, t, d, v, type = 'sine', dst = out) {
  const o = C.createOscillator(),
    g = C.createGain();
  o.type = type;
  o.frequency.value = f;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  o.connect(g).connect(dst);
  o.start(t);
  o.stop(t + d + 0.02);
}
function burst(f, t, d, v, q = 1) {
  const s = C.createBufferSource(),
    b = C.createBiquadFilter(),
    g = C.createGain();
  s.buffer = noise;
  b.type = 'bandpass';
  b.frequency.value = f;
  b.Q.value = q;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + d);
  s.connect(b).connect(g).connect(out);
  s.start(t, Math.random() * 0.5, d + 0.02);
}
export const fx = {
  coin() {
    if (!C) return;
    const t = C.currentTime;
    [
      [0, 3900],
      [0.07, 5200],
      [0.16, 3400],
      [0.2, 4700],
    ].forEach(([d, f]) => {
      tone(f, t + d, 0.16, 0.1);
      burst(f, t + d, 0.03, 0.2, 4);
    });
    tone(988, t + 0.38, 0.1, 0.14, 'square');
    tone(1319, t + 0.46, 0.35, 0.14, 'square');
  },
  click() {
    if (!C) return;
    const t = C.currentTime;
    burst(1800, t, 0.03, 0.5);
    tone(160, t, 0.05, 0.25);
  },
  stop() {
    if (!C) return;
    burst(500, C.currentTime, 0.05, 0.5);
    tone(90, C.currentTime, 0.08, 0.3);
  },
  hit(v) {
    if (!C) return;
    const a = Math.min(1, v / 7),
      t = C.currentTime;
    burst(260, t, 0.12, 0.9 * a, 0.8);
    tone(95, t, 0.13, 0.6 * a);
    burst(1500, t, 0.03, 0.3 * a);
  },
  win() {
    if (!C) return;
    const t = C.currentTime + 0.15;
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      tone(f, t + i * 0.11, 0.3, 0.16, 'square');
      tone(f / 2, t + i * 0.11, 0.3, 0.14, 'triangle');
    });
  },
};
const MEL = [76, 0, 79, 81, 0, 79, 76, 0, 74, 0, 76, 72, 0, 69, 72, 0, 74, 0, 76, 79, 0, 76, 74, 0, 72, 74, 72, 69, 67, 0, 0, 0],
  BAS = [48, 45, 50, 43];
export function music() {
  if (!C || !snd.music || !snd.on) {
    if (C) next = C.currentTime + 0.1;
    return;
  }
  if (next < C.currentTime) next = C.currentTime + 0.05;
  while (next < C.currentTime + 0.25) {
    const hz = (n) => 440 * 2 ** ((n - 69) / 12),
      i = beat % 32,
      n = MEL[i];
    if (n) tone(hz(n), next, 0.2, 0.3, 'square', bgmG);
    if (i % 2 === 0) tone(hz(BAS[i >> 3] + (i % 4 ? 12 : 0)), next, 0.16, 0.6, 'triangle', bgmG);
    next += 0.16;
    beat++;
  }
}
export function apply() {
  if (!C) return;
  snd.master.gain.setTargetAtTime(snd.on ? 0.8 : 0, C.currentTime, 0.02);
  bgmG.gain.setTargetAtTime(snd.music ? 0.16 : 0, C.currentTime, 0.02);
}
