// 경품 상자 그림(전부 자체 디자인)
import * as THREE from 'three';
import rabbitImg from './assets/prizes/rabbit.webp';
import robotImg from './assets/prizes/robot.webp';
import snackImg from './assets/prizes/snack.webp';
import figureImg from './assets/prizes/figure.webp';
import breadImg from './assets/prizes/bread.webp';
import frogImg from './assets/prizes/frog.webp';
import catImg from './assets/prizes/cat.webp';
import penguinImg from './assets/prizes/penguin.webp';
import dinoImg from './assets/prizes/dino.webp';
import ghostImg from './assets/prizes/ghost.webp';
import hamsterImg from './assets/prizes/hamster.webp';
import bearImg from './assets/prizes/bear.webp';
const tex = (w, h, f) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
export { tex };
const F = '"Black Han Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const rr = (g, x, y, w, h, r, c) => {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
// 캐릭터 그림은 GPT 이미지 생성(오리지널), 상자 색과 글자는 여기서 정함
const ART = {
  rabbit: { img: rabbitImg, bg: '#2b2f86', side: '#f7c93e', ink: '#2b2f86', t: ['달토끼', '피규어'] },
  robot: { img: robotImg, bg: '#04606b', side: '#ff6a3d', ink: '#fff', t: ['심해 탐사', '로봇'] },
  snack: { img: snackImg, bg: '#d8261c', side: '#ffd22e', ink: '#d8261c', t: ['왕', '감자칩'] },
  figure: { img: figureImg, bg: '#3a2a5c', side: '#c8f0e4', ink: '#3a2a5c', t: ['구름', '기사'] },
  bread: { img: breadImg, bg: '#7a9a2e', side: '#fff3c4', ink: '#5b7420', t: ['메론빵', '강아지'] },
  frog: { img: frogImg, bg: '#2f8f7a', side: '#d9f3ff', ink: '#2f8f7a', t: ['비옷', '찹쌀개구리'] },
  cat: { img: catImg, bg: '#e07a2e', side: '#ffe9c7', ink: '#b45a17', t: ['식빵', '낮잠고양이'] },
  penguin: { img: penguinImg, bg: '#1f3b6e', side: '#ffe08a', ink: '#1f3b6e', t: ['요리사', '펭귄'] },
  dino: { img: dinoImg, bg: '#e2566f', side: '#d8f5e3', ink: '#c23d56', t: ['딸기옷', '아기공룡'] },
  ghost: { img: ghostImg, bg: '#5b4b8a', side: '#fde7f0', ink: '#5b4b8a', t: ['마시멜로', '유령'] },
  hamster: { img: hamsterImg, bg: '#24324f', side: '#ffd36b', ink: '#24324f', t: ['우주', '햄스터'] },
  bear: { img: bearImg, bg: '#9b5a1e', side: '#fff0c2', ink: '#9b5a1e', t: ['푸딩', '곰'] },
};
const title = (g, a, w, y, s, fill, edge) => {
  g.textAlign = 'center';
  g.lineJoin = 'round';
  a.t.forEach((t, i) => {
    g.font = `${s}px ${F}`;
    g.lineWidth = s * 0.2;
    g.strokeStyle = edge;
    g.strokeText(t, w / 2, y + i * s);
    g.fillStyle = fill;
    g.fillText(t, w / 2, y + i * s);
  });
};
export function boxMaterials(p) {
  const a = ART[p.id],
    S = 360,
    m = (t) => new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  const front = tex((S * 1.4) | 0, ((S * 1.4 * p.l) / p.w) | 0, (g, w, h) => {
    g.fillStyle = a.bg;
    g.fillRect(0, 0, w, h);
    title(g, { t: [a.t.join(' ')] }, w, 92, 70, '#fff', a.bg);
    rr(g, 20, h - 62, 150, 42, 8, '#fff');
    g.fillStyle = a.bg;
    g.font = `24px ${F}`;
    g.textAlign = 'center';
    g.fillText('경품 전용', 95, h - 33);
  });
  // 그림은 비동기로 불러와 앞면 가운데 둥근 창에 그림
  const img = new Image();
  img.onload = () => {
    const c = front.image,
      g = c.getContext('2d'),
      size = Math.min(c.width * 0.82, c.height - 260),
      x = (c.width - size) / 2,
      y = 130 + (c.height - 260 - size) / 2;
    g.save();
    g.beginPath();
    g.roundRect(x, y, size, size, 40);
    g.clip();
    g.drawImage(img, x, y, size, size);
    g.restore();
    front.needsUpdate = true;
  };
  img.src = a.img;
  const side = (r) =>
    tex(((S * p.l) / p.h) | 0, S, (g, w, h) => {
      g.fillStyle = a.side;
      g.fillRect(0, 0, w, h);
      g.fillStyle = a.bg;
      g.fillRect(0, h * 0.86, w, h * 0.14);
      title(g, { t: [a.t.join(' ')] }, w, h * 0.58, 110, a.ink, a.side);
    });
  const end = tex(((S * p.w) / p.h) | 0, S, (g, w, h) => {
    g.fillStyle = a.side;
    g.fillRect(0, 0, w, h);
    title(g, a, w, h * 0.46, 104, a.ink, a.side);
  });
  const back = tex(64, 64, (g) => {
    g.fillStyle = a.bg;
    g.fillRect(0, 0, 64, 64);
  });
  return [m(side()), m(side()), m(front), m(back), m(end), m(end)];
}
