// 물리·집게 튜닝 값 모음. 저장하면 npm run dev 화면이 자동으로 새로고침됩니다.
// 단위: 길이 1 = 10cm, 질량 kg, 시간 s  (힘 10 = 1N, 토크 100 = 1N·m)

// ── 집게 힘 ─────────────────────────────────────────
// 점주 설정 1~5단계의 닫는 토크. 0번 칸은 안 씀.
// 10~14 사이에서 난이도가 크게 바뀝니다(0.5만 바꿔도 체감됨).
// 금속 끝팁-상자 마찰(0.4)이 고무 때(0.6)보다 낮아진 만큼 1.5배
export const POWER = [0, 15, 16.8, 17.7, 18.9, 21];
export const MAX_POWER_TRIM = 20;
// 10cm 올라갈 때마다 빠지는 힘의 비율. 0이면 끝까지 같은 힘, 클수록 금방 놓침
export const FADE = 0.22;
// 아무리 올라가도 남는 최소 힘의 비율
export const MIN_GRIP = 0.35;
// 벌릴 때와 대기 중의 토크
export const OPEN_TORQUE = 40;
// 집게가 여닫히는 최고 속도(rad/s)
export const ARM_SPEED = 1.5;

// ── 집게 모양 ───────────────────────────────────────
// 오른팔 기준, 닫힌 자세 좌표(왼팔은 좌우 반전): 어깨 → 팔꿈치 → 손목 → 집게 끝
// 손목→끝이 아래로 기울수록 잘 미끄러지고, 수평에 가까울수록 잘 걸립니다.
// px, py: 머리에서 어깨까지 / hw: 팔 두께의 절반 / dz: 마디별 앞뒤 폭의 절반
export const ARM = {
  // UFO CATCHER 10+ 실측(오므림 290x230mm, 벌림 400x210mm)에 맞춘 값. 벌림은 DEFAULTS.open 34도 기준
  px: 0.34,
  py: -0.12,
  pts: [[0, 0], [1.06, -1.3], [0.1, -1.72], [-0.21, -1.89]],
  hw: 0.055,
  dz: [0.13, 0.12],
};
export const TIP_WIDTHS_MM = [20, 30];

// ── 마찰 ────────────────────────────────────────────
// 집게 몸통-상자는 ARM, 금속 끝팁은 상대와 TIP 중 작은 값, 맨봉·실리콘-상자는 해당 재질과 BOX의 평균이 적용됩니다.
export const FRICTION = { ARM: 0.12, TIP: 1.0, BAR: 0.35, SILICONE: 1.0, BOX: 0.4 };

// ── 크레인 ──────────────────────────────────────────
// MOVE: 좌우·앞뒤, DOWN: 하강, UP: 상승 속도 / ACC: 수평, ACC_Y: 수직 가속도
// HEAD_MASS: 머리 무게(상자를 누르는 힘) / CLOSE_TIME: 집고 나서 올라가기까지(s)
// SLACK: 머리가 이만큼 처진 채 SLACK_TIME(s)이 지나면 바닥에 닿았다고 보고 집음
export const CRANE = { MOVE: 1.9, DOWN: 2.2, UP: 2.0, ACC: 16, ACC_Y: 18, HEAD_MASS: 1.3, CLOSE_TIME: 1.1, SLACK: 0.12, SLACK_TIME: 0.12 };
// 머리 흔들림. 강성(K)이 작으면 크게, 감쇠(D)가 작으면 오래 흔들림
// CONTACT_K: 내려가서 집는 동안의 수평 강성(파이프가 다 늘어나 유격이 큼). 작으면 봉에 스친 끝팁이 옆으로 튕겨 나감
// YAW_K: 파이프 축(위에서 볼 때) 회전 강성. 작으면 끝팁이 봉을 애매하게 찍을 때 집게가 살짝 돌아감
export const SWAY = { POS_K: 900, POS_D: 9, ROT_K: 700, ROT_D: 9, CONTACT_K: 900, YAW_K: 700, YAW_BIAS: 1.5, YAW_ERR: 0.5 };
// YAW_BIAS: 경품(기계)에 yawBias가 없을 때 하강 시 늘 틀어지는 각도(도, 실기 와이어 버릇 가정값). YAW_ERR: 그 위에 더하는 판마다 무작위 폭(도)

// ── 경품 ────────────────────────────────────────────
// w 가로, h 두께, l 세로 / com: 무게중심 [좌우, 위아래, 앞뒤(+가 앞)]
// grip: 이 경품에 곱하는 집게 힘 배율 / gap: 봉 사이 간격
// gap, com, comJitter([좌우, 위아래, 앞뒤] 흔들림 폭)는 생략하면 prizeSpec이 상자 크기로 채웁니다.
export const GAP_MARGIN = 0.05; // 봉 간격 = 가장 좁은 면 + 0.5cm
export const PRIZES = [
  { id: 'rabbit', name: '달토끼 피규어', w: 1.4, h: 1.0, l: 2.3, mass: 0.34, grip: 1.02, com: [0, -0.04, 0.03], yawBias: 0 },
  { id: 'robot', name: '심해 탐사 로봇', w: 1.55, h: 1.02, l: 2.6, mass: 0.48, grip: 1.7, com: [0.05, -0.06, -0.06], practice: { power: 2, tipWidth: 20 }, yawBias: 4 },
  { id: 'snack', name: '왕 감자칩 상자', w: 1.5, h: 0.85, l: 2.2, mass: 0.24, grip: 0.7, com: [0, 0, 0], practice: { power: 4 }, yawBias: 0 },
  { id: 'figure', name: '구름 기사 피규어', w: 1.6, h: 2.8, l: 2.2, mass: 0.9, grip: 1.0, com: [0, -0.3, 0], yawBias: -3, startPose: { yaw: 85, z: 0.1 } },
  { id: 'bread', name: '메론빵 강아지', w: 1.7, h: 1.2, l: 2.0, mass: 0.3, grip: 1.0, com: [0, 0, 0], yawBias: 6 },
  { id: 'frog', name: '비옷 찹쌀개구리', w: 1.3, h: 1.3, l: 1.9, mass: 0.28, grip: 1.0, com: [0, -0.05, 0], yawBias: 0 },
  { id: 'cat', name: '식빵 낮잠고양이', w: 2.0, h: 0.95, l: 2.4, mass: 0.3, grip: 1.0, com: [0.05, 0, 0], yawBias: -5 },
  { id: 'penguin', name: '요리사 펭귄', w: 1.4, h: 1.1, l: 1.8, mass: 0.6, grip: 1.0, com: [0, -0.2, 0], yawBias: 2 },
  { id: 'dino', name: '딸기옷 아기공룡', w: 1.5, h: 1.1, l: 3.0, mass: 0.45, grip: 1.0, com: [0, 0, 0.1], yawBias: 8 },
  { id: 'ghost', name: '마시멜로 유령', w: 1.2, h: 0.9, l: 2.0, mass: 0.18, grip: 1.0, com: [0, 0, 0], yawBias: 0 },
  { id: 'hamster', name: '우주 햄스터', w: 1.6, h: 1.2, l: 2.1, mass: 0.4, grip: 1.0, com: [0, -0.1, 0], yawBias: -7 },
  { id: 'bear', name: '푸딩 곰', w: 1.8, h: 1.1, l: 2.6, mass: 0.55, grip: 1.0, com: [0, -0.1, 0], yawBias: 3 },
].map(prizeSpec);

export const BAR_R = 0.11;
// 기계 안쪽 앞뒤 깊이의 절반(470mm, 가정값). 기계는 고정, 경품별로 봉 위치만 조절
export const FIELD_DEPTH = 2.35;
// 바깥 봉 위치: 1-2번 봉 표면 사이(높이 차 포함 최단 거리)와 바깥 봉-유리 틈이 같아지는 곳.
// 두 틈 모두 상자 가장 좁은 면보다 좁아야 상자가 빠지지 않음
export function outerLayout(halfSpan) {
  const a = FIELD_DEPTH - halfSpan + BAR_R;
  const run = (a * a - OUTER_RISE * OUTER_RISE) / (2 * a); // 1-2번 봉 중심 수평 거리
  return { outerZ: halfSpan + run, slot: Math.hypot(run, OUTER_RISE) - 2 * BAR_R };
}
// 안쪽 봉 대비 1번(앞)과 4번(뒤) 봉의 높이 차(가정값)
export const OUTER_RISE = 0.5;
export const REAR_OUTER_RISE = 0.3;

// 비어 있는 값을 상자 크기로 채움. gap: 가장 좁은 면 + GAP_MARGIN(실기처럼 세워야만 빠짐), 흔들림 비율은 가정값
export function prizeSpec(p) {
  return {
    gap: Math.round((Math.min(p.w, p.h, p.l) + GAP_MARGIN) * 100) / 100,
    com: [0, -p.h * 0.05, 0],
    comJitter: [p.w * 0.1, 0, p.l * 0.08],
    ...p,
  };
}

// ── 요철(윗면 뒤 가장자리의 뚜껑 날개) ──────────────
// 상자를 새로 놓을 때마다 CHANCE 확률로 생김. 경품에 tabChance가 있으면 그 값을 씀
// h: 튀어나온 높이 / t: 두께 / FRICTION: 집게와 걸리는 정도
export const TAB = { CHANCE: 0.4, h: 0.2, t: 0.03, FRICTION: 0.6 };

// ── 점주 설정 기본값 ────────────────────────────────
// gap은 이전 저장값의 간격 보정량입니다. geometry가 있으면 직접 입력한 mm 치수를 씁니다.
export const DEFAULTS = { power: 3, powerTrim: 0, open: 34, gap: 0, depth: 3, tipWidth: 30, geometry: null };
export const MM_PER_UNIT = 100;
export const tipWidthMm = (value) => TIP_WIDTHS_MM.includes(value) ? value : DEFAULTS.tipWidth;
export const practiceDefaults = (prize) => ({ ...DEFAULTS, ...prize.practice });
export const DIMENSION_LIMITS = { gap: [20, 450], width: [20, 500], height: [20, 300], length: [20, 500] };
const SLOT_MARGIN_MM = 5;

export function practiceGeometryError(geometry) {
  if (!geometry || !Object.entries(DIMENSION_LIMITS).every(([key, [min, max]]) => {
    const value = geometry[key];
    return Number.isInteger(value) && value >= min && value <= max;
  })) return 'range';
  if (geometry.length <= geometry.gap) return 'bridge';
  // 상자 생성 위치가 가운데라 앞뒤 길이가 기계 안에 들어가야 하고, 바깥 틈으로 빠지면 안 됨
  const { slot } = outerLayout(geometry.gap / MM_PER_UNIT / 2 + BAR_R);
  const narrowest = Math.min(geometry.width, geometry.height, geometry.length);
  if (geometry.length / 2 >= FIELD_DEPTH * MM_PER_UNIT || slot <= 0 || slot * MM_PER_UNIT >= narrowest - SLOT_MARGIN_MM) return 'fit';
  return '';
}
