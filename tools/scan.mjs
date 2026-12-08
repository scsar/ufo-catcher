// 난이도 점검: 같은 깊이를 계속 노릴 때 몇 판 만에 뽑히는지(최대 40판)
// 사용법: npm run scan            (경품별 추천 힘)
//         npm run scan -- 1,3,5   (원하는 단계)
// 출력 예: -0.6:4 = 중심에서 6cm 안쪽을 노리면 4판. -(0.05) = 40판 안에 실패, 괄호는 마지막 상자 위치
const { init, Sim, PRIZES, ARM, FIELD } = await import('../src/sim.js');
const { practiceDefaults } = await import('../src/tuning.js');
await init();
const run = (s, f) => {
  let n = 0;
  while (!f() && n++ < 2400) s.step();
};
for (const pi of PRIZES.keys())
  for (const power of (process.argv[2]?.split(',') ?? [practiceDefaults(PRIZES[pi]).power])) {
    const r = [];
    for (const z of [-0.65, -0.6, -0.55, -0.5, -0.45, -0.4, -0.3]) {
      const s = new Sim(PRIZES[pi], { power: +power, tab: false, com: PRIZES[pi].com });
      for (let i = 0; i < 60; i++) s.step();
      let n = 0;
      while (!s.won && !s.outside && n < 40) {
        n++;
        const x = s.box.translation().x + ((n % 3) - 1) * 0.06;
        s.car = { x, y: FIELD.top, z };
        s.vel = { x: 0, y: 0, z: 0 };
        const o = { x: 0, y: 0, z: 0 },
          q = { x: 0, y: 0, z: 0, w: 1 };
        for (const [b, px, py] of [[s.head, x, FIELD.top], ...s.arms.map((a) => [a.b, x + a.s * ARM.px, FIELD.top + ARM.py])]) {
          b.setTranslation({ x: px, y: py, z }, true);
          b.setRotation(q, true);
          b.setLinvel(o, true);
          b.setAngvel(o, true);
        }
        s.armTarget = 0;
        s.go('open');
        run(s, () => s.state === 'return' || s.won);
        for (let i = 0; i < 100; i++) s.step();
      }
      r.push(z + ':' + (s.won ? n : '-(' + s.box.translation().z.toFixed(2) + ')'));
      s.w.free();
    }
    console.log(PRIZES[pi].id, power, r.join('  '));
  }
