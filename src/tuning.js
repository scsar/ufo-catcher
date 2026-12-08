// 물리·집게 튜닝 값 모음. 저장하면 npm run dev 화면이 자동으로 새로고침됩니다.
// 단위: 길이 1 = 10cm, 질량 kg, 시간 s  (힘 10 = 1N, 토크 100 = 1N·m)

// ── 집게 힘 ─────────────────────────────────────────
// 점주 설정 1~5단계의 닫는 토크. 0번 칸은 안 씀.
// 10~14 사이에서 난이도가 크게 바뀝니다(0.5만 바꿔도 체감됨).
// 금속 끝팁(TIP 0.3)으로 바꾸며 고무(0.6) 때 마찰력을 유지하려고 2배
export const POWER = [0, 20, 22.4, 23.6, 25.2, 28];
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
export const FRICTION = { ARM: 0.12, TIP: 0.3, BAR: 0.35, SILICONE: 1.0, BOX: 0.4 };

// ── 크레인 ──────────────────────────────────────────
// MOVE: 좌우·앞뒤, DOWN: 하강, UP: 상승 속도 / ACC: 수평, ACC_Y: 수직 가속도
// HEAD_MASS: 머리 무게(상자를 누르는 힘) / CLOSE_TIME: 집고 나서 올라가기까지(s)
// SLACK: 머리가 이만큼 처진 채 SLACK_TIME(s)이 지나면 바닥에 닿았다고 보고 집음
export const CRANE = { MOVE: 1.9, DOWN: 2.2, UP: 2.0, ACC: 16, ACC_Y: 18, HEAD_MASS: 1.3, CLOSE_TIME: 1.1, SLACK: 0.12, SLACK_TIME: 0.12 };
// 머리 흔들림. 강성(K)이 작으면 크게, 감쇠(D)가 작으면 오래 흔들림
// CONTACT_K: 내려가서 집는 동안의 수평 강성(파이프가 다 늘어나 유격이 큼). 작으면 봉에 스친 끝팁이 옆으로 튕겨 나감
// YAW_K: 파이프 축(위에서 볼 때) 회전 강성. 작으면 끝팁이 봉을 애매하게 찍을 때 집게가 살짝 돌아감
export const SWAY = { POS_K: 900, POS_D: 9, ROT_K: 700, ROT_D: 9, CONTACT_K: 900, YAW_K: 700, YAW_ERR: 2 };
// YAW_ERR: 하강 시작 때 머리가 틀어지는 무작위 각도 최대값(도). 실기 와이어 비틀림 가정값

// ── 경품 ────────────────────────────────────────────
// w 가로, h 두께, l 세로 / com: 무게중심 [좌우, 위아래, 앞뒤(+가 앞)]
// grip: 이 경품에 곱하는 집게 힘 배율 / gap: 봉 사이 간격
// gap, com, comJitter([좌우, 위아래, 앞뒤] 흔들림 폭)는 생략하면 prizeSpec이 상자 크기로 채웁니다.
// outerGap: 1-2번, 3-4번 봉 사이 간격. 생략하면 안쪽 봉 바깥 공간을 1-2번 간격과 바깥 봉-유리 거리로 반씩 나눔
// (기계는 고정, 봉 위치만 조절. 두 공간 모두 상자 가장 좁은 면보다 좁아야 상자가 빠지지 않음)
export const GAP_MARGIN = 0.05; // 봉 간격 = 가장 좁은 면 + 0.5cm
export const PRIZES = [
  { id: 'rabbit', name: '달토끼 피규어', w: 1.4, h: 1.0, l: 2.3, mass: 0.34, grip: 1.02, com: [0, -0.04, 0.03] },
  { id: 'robot', name: '심해 탐사 로봇', w: 1.55, h: 1.02, l: 2.6, mass: 0.48, grip: 1.7, com: [0.05, -0.06, -0.06], practice: { power: 2, tipWidth: 20 } },
  { id: 'snack', name: '왕 감자칩 상자', w: 1.5, h: 0.85, l: 2.2, mass: 0.24, grip: 0.7, com: [0, 0, 0], practice: { power: 4 } },
  { id: 'figure', name: '대형 피규어', w: 1.6, h: 2.8, l: 2.2, mass: 0.9, grip: 1.0, com: [0, -0.3, 0] },
].map(prizeSpec);

// 바깥 봉 간격: 상자가 통째로는 못 빠지고 모서리만 끼이는 폭(가정값)
export const outerGap = (p, space) => p.outerGap ?? space / 2;
// 바깥(1·4번) 봉이 안쪽(2·3번) 봉보다 높은 정도(5cm, 가정값)
export const OUTER_RISE = 0.5;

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
export const DIMENSION_LIMITS = { gap: [20, 450], width: [20, 500], height: [20, 220], length: [20, 500] };

export function practiceGeometryError(geometry) {
  if (!geometry || !Object.entries(DIMENSION_LIMITS).every(([key, [min, max]]) => {
    const value = geometry[key];
    return Number.isInteger(value) && value >= min && value <= max;
  })) return 'range';
  if (geometry.length <= geometry.gap) return 'bridge';
  return '';
}
