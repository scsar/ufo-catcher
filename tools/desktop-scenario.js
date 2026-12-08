async function verifyDesktop(phase) {
  const game = window.__g;
  const $ = id => document.getElementById(id);
  const expected = { gap: 190, width: 160, height: 90, length: 260 };
  const checks = [];
  function check(condition, label) {
    if (!condition) throw new Error(label);
    checks.push(label);
  }
  const near = (a, b) => Math.abs(a - b) < 0.01;
  const input = key => $('s-' + key);
  const dialog = $('cfg');
  const form = $('cfg-form');
  const apply = () => form.querySelector('button[type=submit]').click();
  const cancel = () => form.querySelector('[data-x]').click();
  const verifyTips = label => check(game.tipError.length === 2 && game.tipError.every(error => error < 0.001), label);
  function verifyTipWidth(width, label) {
    check(game.sim.arms.every(({ tip }) => near((tip.halfExtents().z + tip.roundRadius()) * 200, width)) &&
      game.layout.tipWidthsMm.every(value => near(value, width)), label);
  }
  function open() {
    const button = $('practice');
    check(button.getBoundingClientRect().bottom <= innerHeight, 'practice settings are visible on the desktop controls');
    button.click();
    check(dialog.open && !$('help').open, 'practice settings open directly');
  }
  function fill(values) {
    for (const [key, value] of Object.entries(values)) {
      input(key).value = value;
      input(key).dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  function customLayout() {
    const [first, second] = game.sim.bars;
    const gap = Math.abs(first.translation().z - second.translation().z) - first.radius() - second.radius();
    const { x, y, z } = game.sim.boxCol.halfExtents();
    const radius = game.sim.boxCol.roundRadius();
    const hitbox = [x, y, z].map(half => 200 * (half + radius));
    const target = [expected.width, expected.height, expected.length];
    check(near(gap * 100, expected.gap) && near(game.layout.gap * 100, expected.gap), 'bar inside gap matches the input in physics and rendering');
    check(hitbox.every((value, i) => near(value, target[i])) && game.layout.box.every((value, i) => near(value * 100, target[i])), 'three box dimensions match collider and rendered mesh');
    const outer = game.sim.outerBars.map(bar => bar.translation().z);
    check(outer[0] > first.translation().z && outer[1] < second.translation().z, 'outer rails sit outside the front and rear support rails');
  }

  if (phase === 'settings') {
    verifyTips('Blender tip contact markers match both resting arm colliders');
    verifyTipWidth(30, 'fresh settings use matching 30 mm collision and model widths');
    const originalBody = game.sim.box.handle;
    const originalTorque = game.sim.gripTorque();
    open();
    check(input('gap').valueAsNumber === 105 && input('width').valueAsNumber === 140, 'fresh practice shows the default layout and prize dimensions');
    fill({ gap: '', width: 160 });
    apply();
    check(dialog.open && game.sim.box.handle === originalBody, 'missing required dimension cannot apply');
    fill({ gap: 180, length: 170 });
    apply();
    check(dialog.open && $('cfg-error').textContent && game.sim.box.handle === originalBody, 'box too short to bridge the bars cannot apply');
    fill({ ...expected, powerTrim: 15, 'tip-width': 20 });
    cancel();
    check(!dialog.open && game.sim.set.geometry === null && near(game.sim.gripTorque(), originalTorque), 'cancel preserves active geometry and strength');
    verifyTipWidth(30, 'cancel preserves existing tip width');
    open();
    fill(expected);
    apply();
    check(!dialog.open && game.sim.box.handle !== originalBody, 'valid dimensions rebuild the physical box');
    customLayout();
    const base = game.sim.gripTorque();
    open();
    fill({ powerTrim: 15, 'tip-width': 20 });
    apply();
    customLayout();
    verifyTipWidth(20, 'both tips and their collision shapes switch to 20 mm');
    verifyTips('changing tip width preserves the contact marker positions');
    check(near(game.sim.gripTorque(), base * 1.15), 'strength-only change applies a 15% closing torque adjustment');
    open();
    $('dflt').click();
    check(input('gap').valueAsNumber === 105 && input('powerTrim').valueAsNumber === 0 && input('tip-width').value === '30', 'reset fills the default geometry, trim, and 30 mm tip');
    cancel();
    check(game.sim.set.powerTrim === 15 && game.sim.set.geometry.gap === expected.gap, 'canceling reset preserves saved practice settings');
    return JSON.stringify({ checks, geometry: expected, baseTorque: base, adjustedTorque: game.sim.gripTorque() });
  }

  if (phase === 'legacy-seed') {
    localStorage.setItem('hashiwatashi-1', JSON.stringify({ prize: 1, wallet: 2100, set: { gap: 0.10, power: 5, tipWidth: 30 } }));
    return JSON.stringify({ checks });
  }
  // The next prize is random, so keep switching until the expected one comes up.
  function nextPrize(id) {
    do {
      $('staff').click();
      $('r2').click();
    } while (game.sim.prize.id !== id);
  }
  function checkPreset(id, gap, width, power, tipWidth) {
    open();
    const { prize } = game.sim;
    check(prize.id === id && $('cfg-prize').textContent === prize.name, `settings name ${id}`);
    check(input('gap').valueAsNumber === gap && input('width').valueAsNumber === width && input('power').valueAsNumber === power && input('tip-width').value === String(tipWidth), `${id} inputs show the expected preset`);
    check(near(game.layout.gap * 100, gap) && near(game.layout.box[0] * 100, width) && game.sim.set.power === power, `${id} uses the expected geometry and power`);
    verifyTipWidth(tipWidth, `${id} uses the expected rendered and collision tip widths`);
  }
  if (phase === 'profiles' || phase === 'profile-reload') {
    if (dialog.open) cancel();
    nextPrize('robot');
    if (phase === 'profiles') {
      checkPreset('robot', 107, 155, 2, 20);
      fill({ gap: 205, width: 175, power: 5, 'tip-width': 30 });
      apply();
    }
    checkPreset('robot', 205, 175, 5, 30);
    $('dflt').click();
    check(input('gap').valueAsNumber === 107 && input('width').valueAsNumber === 155 && input('power').valueAsNumber === 2 && input('tip-width').value === '20', 'reset loads only the current prize recommendation');
    cancel();
    nextPrize('snack');
    checkPreset('snack', 90, 150, 4, 30);
    check(!Object.hasOwn(game.S.prizeSettings, 'snack'), 'visiting a recommendation does not save an override');
    cancel();
    nextPrize('figure');
    checkPreset('figure', 165, 160, 3, 30);
    cancel();
    nextPrize('rabbit');
    checkPreset('rabbit', 190, 160, 3, 20);
    check(input('powerTrim').valueAsNumber === 15 && input('height').valueAsNumber === 90 && input('length').valueAsNumber === 260, 'rabbit restores its own full settings');
    cancel();
    return JSON.stringify({ checks });
  }
  if (phase === 'migration') {
    checkPreset('robot', 175, 155, 5, 30);
    check(game.S.wallet === 2100 && Object.keys(game.S.prizeSettings).join(',') === 'robot', 'legacy settings migrate to the active prize and preserve the wallet');
    const saved = JSON.parse(localStorage.getItem('hashiwatashi-1'));
    check(!Object.hasOwn(saved, 'set') && saved.prizeSettings.robot.power === 5, 'migration persists in the per-prize storage format');
    cancel();
    nextPrize('snack');
    checkPreset('snack', 90, 150, 4, 30);
    cancel();
    return JSON.stringify({ checks });
  }

  customLayout();
  if (phase === 'reload') verifyTipWidth(20, '20 mm model and collision widths survive reload');
  check(game.sim.set.powerTrim === 15, 'strength adjustment survives reload');
  open();
  check(Object.entries(expected).every(([key, value]) => input(key).valueAsNumber === value) && input('powerTrim').valueAsNumber === 15, 'practice inputs survive reload');
  if (phase === 'reload') check(input('tip-width').value === '20', 'practice menu restores the selected 20 mm tip');
  if (phase === 'reload') return JSON.stringify({ checks });

  cancel();
  const key = (type, code, repeat = false) => window.dispatchEvent(new KeyboardEvent(type, { code, repeat, bubbles: true, cancelable: true }));
  const pressed = number => $('b' + number).classList.contains('dn');
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function waitFor(predicate, label) {
    const end = performance.now() + 7000;
    while (!predicate() && performance.now() < end) await sleep(25);
    check(predicate(), label);
  }
  if (phase === 'outside') {
    open();
    fill({ width: 100 });
    apply();
    $('c500').click();
    const wins = game.S.won.length;
    const credits = game.S.credits;
    const { box } = game.sim;
    // Outer spaces no longer let a box through; start it below the bars to exercise the staff flow.
    box.setTranslation({ x: 0, y: -1, z: 2.0 }, true);
    box.setRotation({ x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }, true);
    await waitFor(() => game.sim.outside && game.sim.state === 'idle', 'outside fall pauses the queued round');
    check($('c100').disabled && $('led').textContent.includes('직원 호출'), 'coin entry pauses and the display directs the player to staff');
    check(game.S.won.length === wins && game.S.credits === credits, 'outside drop awards nothing and keeps queued credits');
    $('staff').click();
    $('r0').click();
    check(!game.sim.outside && !$('c100').disabled && game.sim.state === 'ready', 'staff replacement restores play without charging a new coin');
    return JSON.stringify({ checks });
  }
  const initial = { credits: game.S.credits, spent: game.S.spent, plays: game.S.plays };
  $('c100').click();
  check(game.sim.state === 'ready', '100 yen enables step 1 with custom settings');
  key('keydown', 'Digit2');
  check(!pressed(2) && game.sim.state === 'ready' && game.S.credits === initial.credits + 1, 'out-of-order input leaves controls and credit unchanged');
  key('keyup', 'Digit2');
  key('keydown', 'Digit1');
  key('keydown', 'Digit1', true);
  check(pressed(1) && game.sim.hold && game.sim.state === 'moveX' && game.S.credits === initial.credits, 'accepted keyboard input consumes one credit');
  check($('practice').disabled, 'practice settings cannot reset the box during a shot');
  key('keyup', 'ArrowRight');
  check(pressed(1) && game.sim.hold, 'unrelated key release preserves held movement');
  window.dispatchEvent(new Event('blur'));
  check(!pressed(1) && !game.sim.hold, 'focus loss releases feedback and movement');
  key('keyup', 'Digit1');
  await waitFor(() => game.sim.state === 'waitZ', 'step 2 becomes available');
  const pointer = (type, pointerId) => $('b2').dispatchEvent(new PointerEvent(type, { pointerId, button: 0, bubbles: true, cancelable: true }));
  pointer('pointerdown', 11);
  check(pressed(2) && game.sim.hold, 'pointer input starts depth movement');
  pointer('pointercancel', 12);
  check(pressed(2) && game.sim.hold, 'unrelated pointer cancellation preserves held movement');
  pointer('pointercancel', 11);
  check(!pressed(2) && !game.sim.hold, 'matching pointer cancellation releases feedback and movement');
  await waitFor(() => game.sim.state === 'descend' && game.sim.t > 0.17, 'the claw starts descending');
  verifyTips('Blender tip contact markers match both open arm colliders');
  key('keydown', 'Digit3');
  check(pressed(3) && game.sim.state === 'close', 'step 3 stops descent and closes the claw');
  await waitFor(() => game.sim.state === 'close' && near(game.sim.armMax, game.sim.gripTorque()), 'the closing motor receives the adjusted torque');
  verifyTips('Blender tip contact markers track both closing arms');
  key('keyup', 'Digit3');
  check(!pressed(3), 'keyup clears the accepted button feedback');
  await waitFor(() => game.sim.state === 'drop', 'claw reaches the drop position');
  await waitFor(() => game.sim.state === 'idle', 'claw returns for the next round');
  check(game.S.spent === initial.spent + 100 && game.S.plays === initial.plays + 1, 'round records one play and 100 yen');
  check(document.querySelector('canvas').width > 0 && !document.querySelector('.big.dn'), '3D canvas and control reset remain visible');
  return JSON.stringify({ checks, finalState: game.sim.state, won: game.sim.won, viewport: [innerWidth, innerHeight] });
}
