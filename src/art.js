// 경품 상자 그림(전부 자체 디자인)
import * as THREE from 'three';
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
const circ = (g, x, y, r, c) => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
const ell = (g, x, y, a, b, r, c) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, a, b, r, 0, 7);
  g.fill();
};
const rr = (g, x, y, w, h, r, c) => {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const ART = {
  rabbit: {
    bg: '#2b2f86',
    side: '#f7c93e',
    ink: '#2b2f86',
    t: ['달토끼', '피규어'],
    draw(g, w, h) {
      for (let i = 0, s = 9; i < 60; i++) {
        s = (s * 16807) % 2147483647;
        circ(g, s % w, (s >> 9) % h, 1 + (s % 3), '#fff8');
      }
      circ(g, w / 2, h * 0.5, w * 0.44, '#f7c93e');
      circ(g, w * 0.3, h * 0.4, 26, '#e8b32c');
      circ(g, w * 0.74, h * 0.6, 34, '#e8b32c');
      const x = w / 2,
        y = h * 0.47;
      ell(g, x - 42, y - 120, 24, 78, -0.15, '#fff');
      ell(g, x + 42, y - 120, 24, 78, 0.15, '#fff');
      ell(g, x - 42, y - 116, 11, 54, -0.15, '#ffb3c4');
      ell(g, x + 42, y - 116, 11, 54, 0.15, '#ffb3c4');
      ell(g, x, y + 130, 84, 98, 0, '#e2486d');
      ell(g, x, y + 150, 50, 66, 0, '#fff');
      ell(g, x - 46, y + 222, 40, 20, 0, '#fff');
      ell(g, x + 46, y + 222, 40, 20, 0, '#fff');
      ell(g, x, y, 100, 82, 0, '#fff');
      circ(g, x - 38, y - 2, 11, '#2b2f86');
      circ(g, x + 38, y - 2, 11, '#2b2f86');
      circ(g, x - 34, y - 6, 4, '#fff');
      circ(g, x + 42, y - 6, 4, '#fff');
      ell(g, x - 62, y + 24, 16, 9, 0, '#ffb3c4');
      ell(g, x + 62, y + 24, 16, 9, 0, '#ffb3c4');
      ell(g, x, y + 20, 8, 6, 0, '#e2486d');
    },
  },
  robot: {
    bg: '#04606b',
    side: '#ff6a3d',
    ink: '#fff',
    t: ['심해 탐사', '로봇'],
    draw(g, w, h) {
      const l = g.createLinearGradient(0, 0, 0, h);
      l.addColorStop(0, '#19a3a8');
      l.addColorStop(1, '#03303f');
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = '#fff5';
        g.lineWidth = 3;
        g.beginPath();
        g.arc((i * 97) % w, (i * 173) % h, 6 + (i % 5) * 4, 0, 7);
        g.stroke();
      }
      const x = w / 2,
        y = h * 0.45;
      rr(g, x - 150, y + 60, 60, 150, 30, '#d94f25');
      rr(g, x + 90, y + 60, 60, 150, 30, '#d94f25');
      rr(g, x - 76, y + 190, 60, 90, 18, '#26343b');
      rr(g, x + 16, y + 190, 60, 90, 18, '#26343b');
      rr(g, x - 105, y + 40, 210, 180, 46, '#ff6a3d');
      rr(g, x - 60, y + 96, 120, 64, 14, '#26343b');
      circ(g, x - 28, y + 128, 14, '#ffd84a');
      circ(g, x + 28, y + 128, 14, '#6ff0e0');
      circ(g, x, y - 40, 118, '#ff6a3d');
      circ(g, x, y - 40, 88, '#26343b');
      circ(g, x, y - 40, 74, '#6ff0e0');
      circ(g, x - 26, y - 40, 14, '#03303f');
      circ(g, x + 26, y - 40, 14, '#03303f');
      ell(g, x - 34, y - 78, 26, 12, -0.5, '#fffb');
    },
  },
  figure: {
    bg: '#3a2a5c',
    side: '#c8f0e4',
    ink: '#3a2a5c',
    t: ['대형', '피규어'],
    draw(g, w, h) {
      const l = g.createLinearGradient(0, 0, 0, h);
      l.addColorStop(0, '#6a4fa0');
      l.addColorStop(1, '#1d1433');
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
      const x = w / 2,
        y = h * 0.5;
      ell(g, x, y + 150, 120, 30, 0, '#0005');
      ell(g, x, y + 40, 70, 120, 0, '#c8f0e4');
      circ(g, x, y - 110, 58, '#ffe0cc');
      ell(g, x, y - 150, 72, 40, 0, '#e8e8f8');
      ell(g, x - 110, y, 30, 120, 0.4, '#8fd8c4');
      ell(g, x + 110, y, 30, 120, -0.4, '#8fd8c4');
    },
  },
  snack: {
    bg: '#d8261c',
    side: '#ffd22e',
    ink: '#d8261c',
    t: ['왕', '감자칩'],
    draw(g, w, h) {
      g.save();
      g.translate(w / 2, h * 0.5);
      for (let i = 0; i < 24; i++) {
        g.rotate(Math.PI / 12);
        g.fillStyle = i % 2 ? '#d8261c' : '#ef4a2d';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-90, -700);
        g.lineTo(90, -700);
        g.fill();
      }
      g.restore();
      for (let i = 0; i < 9; i++) {
        const x = w / 2 + Math.cos(i * 2.4) * (30 + i * 13),
          y = h * 0.52 + Math.sin(i * 2.4) * (30 + i * 12);
        ell(g, x + 5, y + 8, 84, 60, i, '#0003');
        ell(g, x, y, 84, 60, i, '#f2a71b');
        ell(g, x, y, 74, 51, i, '#ffd65c');
        circ(g, x - 20, y + 8, 5, '#d98b12');
        circ(g, x + 24, y - 12, 4, '#d98b12');
      }
    },
  },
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
    a.draw(g, w, h);
    title(g, { t: [a.t.join(' ')] }, w, 92, 70, '#fff', a.bg);
    rr(g, 20, h - 62, 150, 42, 8, '#fff');
    g.fillStyle = a.bg;
    g.font = `24px ${F}`;
    g.textAlign = 'center';
    g.fillText('경품 전용', 95, h - 33);
  });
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
