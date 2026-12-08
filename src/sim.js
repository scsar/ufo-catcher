// 단위: 길이 1 = 10cm, 질량 kg, 시간 s. 중력 98.1 = 9.81 m/s^2
import RAPIER from '@dimforge/rapier3d-compat';
import {
  POWER, FADE, MIN_GRIP, OPEN_TORQUE, ARM_SPEED, ARM, FRICTION, CRANE, SWAY, PRIZES, DEFAULTS,
  MAX_POWER_TRIM, MM_PER_UNIT, practiceDefaults, practiceGeometryError, tipWidthMm, TAB, outerLayout, OUTER_RISE, REAR_OUTER_RISE, BAR_R, FIELD_DEPTH,
} from './tuning.js';
export { ARM, PRIZES, DEFAULTS };
export const DT = 1 / 240;
// home/max x: 벌린 집게(최대 40°)가 옆 유리에 닿지 않게 벽에서 2.1 띄움
export const FIELD = { x: 4.2, z: FIELD_DEPTH, home: { x: -2.1, z: 1.3 }, max: { x: 2.1, z: -1.3 }, top: 5.75 };
// top: 오므린 집게 끝팁이 바깥 봉에 세워진 가장 긴 상자(dino 300mm) 위로 지나가는 높이
export { BAR_R };
export const BRIDGE = { sleeveEnd: 2.3 };
const CHUTE_ENTRY_Y = -BAR_R;
const TIP_R = 0.03; // 끝팁 두께의 절반 = 모서리 둥글기
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const init = () => RAPIER.init();

export class Sim {
  constructor(prize = PRIZES[0], settings = {}) {
    this.set = { ...practiceDefaults(prize), ...settings };
    this.tipWidth = tipWidthMm(this.set.tipWidth);
    this.events = [];
    this.state = 'idle';
    this.t = 0;
    this.car = { x: FIELD.home.x, y: FIELD.top, z: FIELD.home.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.armTarget = 0;
    this.armMax = OPEN_TORQUE;
    this.hold = false;
    this.lag = 0;
    this.won = false;
    this.lastV = 0;
    const w = (this.w = new RAPIER.World({ x: 0, y: -98.1, z: 0 }));
    w.timestep = DT;
    w.integrationParameters.lengthUnit = 1;
    w.integrationParameters.numSolverIterations = 8;
    const fix = (hx, hy, hz, x, y, z, rx = 0) =>
      w.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz)
          .setTranslation(x, y, z)
          .setRotation({ x: Math.sin(rx / 2), y: 0, z: 0, w: Math.cos(rx / 2) })
          .setFriction(0.15),
      );
    fix(0.1, 6, 4, -FIELD.x - 0.1, 0, 0);
    fix(0.1, 6, 4, FIELD.x + 0.1, 0, 0);
    fix(5, 6, 0.1, 0, 0, -FIELD.z - 0.1);
    fix(5, 6, 0.1, 0, 0, FIELD.z + 0.1);
    fix(5, 0.1, 4.2, 0, -3.5, 0, 0.22); // 앞으로 기운 낙하 바닥
    this.buildHead();
    this.setPrize(prize);
  }
  buildHead() {
    const w = this.w,
      p = this.car;
    this.head = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setCanSleep(false));
    w.createCollider(RAPIER.ColliderDesc.cylinder(0.24, 0.55).setMass(CRANE.HEAD_MASS).setFriction(0.3), this.head);
    this.arms = [1, -1].map((s) => {
      const b = w.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(p.x + s * ARM.px, p.y + ARM.py, p.z)
          .setGravityScale(0)
          .setCanSleep(false)
          .setCcdEnabled(true),
      );
      let tip;
      for (let i = 0; i < 3; i++) {
        const [ax, ay] = ARM.pts[i],
          [bx, by] = ARM.pts[i + 1],
          L = Math.hypot(bx - ax, by - ay);
        const a = Math.atan2(s * -(bx - ax), by - ay); // y축을 선분 방향으로
        const isTip = i === 2;
        // 끝팁은 모서리가 둥글어 둥근 봉을 스치면 옆으로 튕겨 나감
        const section = w.createCollider(
          (isTip
            ? RAPIER.ColliderDesc.roundCuboid(TIP_R / 10, L / 2 - TIP_R, this.tipWidth / (2 * MM_PER_UNIT) - TIP_R, TIP_R)
            : RAPIER.ColliderDesc.cuboid(ARM.hw, L / 2, ARM.dz[i]))
            .setTranslation((s * (ax + bx)) / 2, (ay + by) / 2, 0)
            .setRotation({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) })
            .setMass(0.05)
            .setFriction(isTip ? FRICTION.TIP : FRICTION.ARM)
            .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
          b,
        );
        if (isTip) tip = section;
      }
      const j = w.createImpulseJoint(
        RAPIER.JointData.revolute({ x: s * ARM.px, y: ARM.py, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }),
        this.head,
        b,
        true,
      );
      j.setContactsEnabled(false);
      const closedLimit = (-5 * Math.PI) / 180;
      const openLimit = Math.PI / 4;
      j.setLimits(s === 1 ? closedLimit : -openLimit, s === 1 ? openLimit : -closedLimit);
      return { s, b, tip };
    });
  }
  barGap() {
    const { geometry, gap } = this.set;
    return practiceGeometryError(geometry) ? this.prize.gap + gap : geometry.gap / MM_PER_UNIT;
  }
  setPrize(p) {
    const tipWidth = tipWidthMm(this.set.tipWidth);
    if (tipWidth !== this.tipWidth) {
      this.tipWidth = tipWidth;
      for (const { tip } of this.arms) tip.setHalfExtents({ ...tip.halfExtents(), z: tipWidth / (2 * MM_PER_UNIT) - TIP_R });
    }
    const custom = this.set.geometry;
    if (!practiceGeometryError(custom)) {
      p = { ...p, w: custom.width / MM_PER_UNIT, h: custom.height / MM_PER_UNIT, l: custom.length / MM_PER_UNIT };
    }
    this.prize = p;
    if (this.box) this.w.removeRigidBody(this.box);
    this.box = this.w.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(0.4).setLinearDamping(0.05),
    );
    const m = p.mass,
      I = { x: (m * (p.h ** 2 + p.l ** 2)) / 12, y: (m * (p.w ** 2 + p.l ** 2)) / 12, z: (m * (p.w ** 2 + p.h ** 2)) / 12 };
    const r = 0.02;
    // 상자마다 내용물 위치가 달라 무게중심이 흔들림. settings.com은 검증용 강제값
    const jit = p.comJitter ?? [0, 0, 0],
      half = [p.w / 2 - r, p.h / 2 - r, p.l / 2 - r];
    this.com = Array.isArray(this.set.com)
      ? this.set.com
      : p.com.map((c, i) => clamp(c + (Math.random() * 2 - 1) * jit[i], -half[i], half[i]));
    this.boxCol = this.w.createCollider(
      RAPIER.ColliderDesc.roundCuboid(p.w / 2 - r, p.h / 2 - r, p.l / 2 - r, r)
        .setMassProperties(m, { x: this.com[0], y: this.com[1], z: this.com[2] }, I, { x: 0, y: 0, z: 0, w: 1 })
        .setFriction(FRICTION.BOX)
        .setRestitution(0.05),
      this.box,
    );
    // settings.tab(true/false)은 검증용 강제값
    this.hasTab = typeof this.set.tab === 'boolean' ? this.set.tab : Math.random() < (p.tabChance ?? TAB.CHANCE);
    if (this.hasTab) {
      this.w.createCollider(
        RAPIER.ColliderDesc.cuboid(p.w / 2 - r, TAB.h / 2, TAB.t / 2)
          .setTranslation(0, p.h / 2 + TAB.h / 2, -p.l / 2 + TAB.t / 2)
          .setDensity(0)
          .setFriction(TAB.FRICTION),
        this.box,
      );
    }
    this.setBars();
    this.place();
  }
  setBars() {
    this.bridgeColliders?.forEach((collider) => this.w.removeCollider(collider, true));
    const rail = (x, y, z, halfLength, radius, friction) => this.w.createCollider(
      RAPIER.ColliderDesc.cylinder(halfLength, radius)
        .setTranslation(x, y, z)
        .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 })
        .setFriction(friction),
    );
    const { halfSpan, outerZ, outerY, rearOuterY } = this.bridgeLayout();
    const endHalf = (FIELD.x - BRIDGE.sleeveEnd) / 2;
    this.bars = [halfSpan, -halfSpan].map((z) => rail(0, 0, z, BRIDGE.sleeveEnd, BAR_R, FRICTION.SILICONE));
    this.bridgeColliders = [...this.bars];
    for (const z of [halfSpan, -halfSpan]) {
      for (const side of [-1, 1]) {
        this.bridgeColliders.push(rail(side * (BRIDGE.sleeveEnd + endHalf), 0, z, endHalf, BAR_R, FRICTION.BAR));
      }
    }
    // 1번(창가), 4번(장식장) 쇠봉
    this.outerBars = [
      rail(0, outerY, outerZ, FIELD.x, BAR_R, FRICTION.BAR),
      rail(0, rearOuterY, -outerZ, FIELD.x, BAR_R, FRICTION.BAR),
    ];
    this.bridgeColliders.push(...this.outerBars);
  }
  bridgeLayout() {
    const halfSpan = this.barGap() / 2 + BAR_R;
    return { halfSpan, outerZ: outerLayout(halfSpan).outerZ, outerY: OUTER_RISE, rearOuterY: REAR_OUTER_RISE };
  }
  // assist: 직원이 뒤쪽을 봉 사이로 떨어뜨리기 직전까지 앞으로 당겨 놓음
  place(assist = false) {
    const p = this.prize;
    const startPose = this.set.gap === 0 && practiceGeometryError(this.set.geometry) ? p.startPose : undefined;
    const yaw = assist ? 0.12 : ((startPose?.yaw ?? 0) * Math.PI) / 180;
    const z = assist ? (p.l - this.barGap()) / 2 - 0.12 : (startPose?.z ?? 0);
    this.box.setTranslation({ x: 0, y: BAR_R + p.h / 2 + 0.03, z }, true);
    this.box.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.box.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.box.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.won = false;
    this.outside = false;
    this.chuteEntryZ = null;
    this.lastV = 0;
  }
  go(s) {
    this.state = s;
    this.t = 0;
    this.lag = 0;
    this.events.push({ type: 'state', s });
  }
  start() {
    if (this.state === 'idle' && !this.won && !this.outside) {
      this.go('ready');
      return true;
    }
    return false;
  }
  press(n) {
    if (n === 1 && this.state === 'ready') {
      this.hold = true;
      this.go('moveX');
    } else if (n === 2 && this.state === 'waitZ') {
      this.hold = true;
      this.go('moveZ');
    } else if (n === 3 && this.state === 'descend' && this.t > 0.15) this.go('close');
    else return false;
    return true;
  }
  release(n) {
    if ((n === 1 && this.state === 'moveX') || (n === 2 && this.state === 'moveZ')) this.hold = false;
  }
  // 설정 '하강 깊이': 벌린 집게 끝이 내려가는 최저 높이
  floorY() {
    // 1.54 = 기본 벌림에서 끝팁이 머리 아래 1.66, 깊이 0단계 끝팁 높이는 봉 중심 - 0.12
    return 1.54 - this.set.depth * 0.1 + BAR_R;
  }
  gripTorque() {
    const trim = this.set.powerTrim;
    const ratio = Number.isFinite(trim) && Math.abs(trim) <= MAX_POWER_TRIM ? 1 + trim / 100 : 1;
    return POWER[this.set.power] * this.prize.grip * ratio;
  }
  step() {
    this.t += DT;
    const c = this.car,
      v = this.vel,
      want = { x: 0, y: 0, z: 0 },
      S = CRANE.MOVE;
    const open = (this.set.open * Math.PI) / 180,
      hp = this.head.translation();
    switch (this.state) {
      case 'moveX':
        if (this.hold && c.x < FIELD.max.x) want.x = S;
        else this.go('waitZ');
        break;
      case 'moveZ':
        if (this.hold && c.z > FIELD.max.z) want.z = -S;
        else this.go('open');
        break;
      case 'open':
        this.armTarget = open;
        this.armMax = OPEN_TORQUE;
        if (this.t > 0.9) {
          this.yaw0 = (((this.prize.yawBias ?? SWAY.YAW_BIAS) + (Math.random() * 2 - 1) * SWAY.YAW_ERR) * Math.PI) / 180;
          this.go('descend');
        }
        break;
      case 'descend':
        want.y = -CRANE.DOWN;
        this.lag = hp.y - c.y > CRANE.SLACK ? this.lag + DT : 0; // 벨트가 느슨해지면 바닥에 닿은 것
        if (c.y <= this.floorY() || this.lag > CRANE.SLACK_TIME) this.go('close');
        break;
      case 'close':
        this.armTarget = -0.02;
        this.armMax = this.gripTorque();
        this.grabY = c.y;
        if (this.t > CRANE.CLOSE_TIME) this.go('lift');
        break;
      case 'lift':
        want.y = CRANE.UP;
        this.armMax = this.gripTorque() * Math.max(MIN_GRIP, 1 - FADE * (c.y - this.grabY));
        if (c.y >= FIELD.top) this.go('release');
        break;
      case 'release': // 다리 건너기는 출구가 봉 바로 아래라 꼭대기에서 바로 놓음
        this.armTarget = open;
        this.armMax = OPEN_TORQUE;
        if (this.t > 0.8) {
          this.yaw0 = 0;
          this.go('return');
        }
        break;
      case 'return': {
        if (this.t < 0.35) break;
        const dx = FIELD.home.x - c.x,
          dz = FIELD.home.z - c.z;
        want.x = clamp(dx * 5, -S, S);
        want.z = clamp(dz * 5, -S, S);
        if (Math.hypot(dx, dz) < 0.03) this.go('drop');
        break;
      }
      case 'drop':
        this.armTarget = open;
        this.armMax = OPEN_TORQUE;
        if (this.t > 1) this.go('reset');
        break;
      case 'reset':
        this.armTarget = 0;
        if (this.t > 0.8) this.go('idle');
        break;
    }
    for (const k of ['x', 'y', 'z']) {
      const acc = (k === 'y' ? CRANE.ACC_Y : CRANE.ACC) * DT; // 모터 가감속
      v[k] += clamp(want[k] - v[k], -acc, acc);
      c[k] += v[k] * DT;
    }
    c.y = Math.min(c.y, FIELD.top);
    if (c.y === FIELD.top && v.y > 0) v.y = 0;
    this.driveHead();
    this.driveArms();
    const previous = this.box.translation();
    this.w.step();
    this.watch(previous);
  }
  driveHead() {
    const h = this.head,
      p = h.translation(),
      l = h.linvel(),
      q = h.rotation(),
      a = h.angvel(),
      c = this.car,
      M = CRANE.HEAD_MASS + 0.3; // 머리 + 양팔
    // 매달린 지점(머리 위 0.5)에 힘을 걸어 자연스러운 흔들림을 만든다. 벨트는 당기기만 가능
    const k = this.state === 'descend' || this.state === 'close' ? SWAY.CONTACT_K : SWAY.POS_K;
    const fx = M * (k * (c.x - p.x) + SWAY.POS_D * (this.vel.x - l.x)),
      fz = M * (k * (c.z - p.z) + SWAY.POS_D * (this.vel.z - l.z));
    const fy = clamp(CRANE.HEAD_MASS * 98.1 + M * (6000 * (c.y - p.y) + 110 * (this.vel.y - l.y)), 0, 900);
    h.applyImpulseAtPoint({ x: fx * DT, y: fy * DT, z: fz * DT }, { x: p.x, y: p.y + 0.12, z: p.z }, true);
    const K = SWAY.ROT_K,
      D = SWAY.ROT_D;
    h.applyTorqueImpulse(
      {
        x: (-K * 2 * q.x * q.w - D * a.x) * DT,
        y: (-SWAY.YAW_K * (2 * q.y * q.w - Math.sin(this.yaw0 ?? 0)) - D * 1.5 * a.y) * DT,
        z: (-K * 2 * q.z * q.w - D * a.z) * DT,
      },
      true,
    );
  }
  armAngle(i) {
    const a = this.head.rotation(),
      b = this.arms[i].b.rotation();
    const z = a.w * b.z - a.z * b.w - a.x * b.y + a.y * b.x,
      w = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z;
    return this.arms[i].s * 2 * Math.atan2(z * Math.sign(w || 1), Math.abs(w));
  }
  driveArms() {
    const q = this.head.rotation();
    const ax = { x: 2 * (q.x * q.z + q.w * q.y), y: 2 * (q.y * q.z - q.w * q.x), z: 1 - 2 * (q.x * q.x + q.y * q.y) };
    this.arms.forEach((m, i) => {
      const av = m.b.angvel(),
        hv = this.head.angvel();
      const om = m.s * ((av.x - hv.x) * ax.x + (av.y - hv.y) * ax.y + (av.z - hv.z) * ax.z);
      const vd = clamp(8 * (this.armTarget - this.armAngle(i)), -ARM_SPEED, ARM_SPEED);
      const T = m.s * clamp(22 * (vd - om), -this.armMax, this.armMax) * DT;
      m.b.applyTorqueImpulse({ x: ax.x * T, y: ax.y * T, z: ax.z * T }, true);
      this.head.applyTorqueImpulse({ x: -ax.x * T, y: -ax.y * T, z: -ax.z * T }, true);
    });
  }
  watch(previous) {
    const l = this.box.linvel(),
      a = this.box.angvel(),
      v = Math.hypot(l.x, l.y, l.z) + 0.6 * Math.hypot(a.x, a.y, a.z);
    if (this.lastV - v > 0.7) this.events.push({ type: 'hit', v: this.lastV - v });
    this.lastV = v;
    if (this.won || this.outside) return;
    const position = this.box.translation();
    // Track entry before the sloped floor can slide the box sideways.
    if (position.y >= CHUTE_ENTRY_Y) this.chuteEntryZ = null;
    else if (previous.y >= CHUTE_ENTRY_Y) {
      const fraction = (previous.y - CHUTE_ENTRY_Y) / (previous.y - position.y);
      this.chuteEntryZ = previous.z + (position.z - previous.z) * fraction;
    }
    if (position.y >= -2.2) return;
    this.won = this.chuteEntryZ !== null && Math.abs(this.chuteEntryZ) < this.barGap() / 2;
    this.outside = !this.won;
    if (this.state === 'ready') this.go('idle');
    this.events.push({ type: this.won ? 'win' : 'outside' });
  }
}
