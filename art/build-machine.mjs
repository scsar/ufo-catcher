import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ARM, BAR_R, BRIDGE, FIELD, init, Sim } from '../src/sim.js';
import { MM_PER_UNIT } from '../src/tuning.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const blender = process.argv[2] ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
mkdirSync(new URL('../src/assets/', import.meta.url), { recursive: true });
await init();
const sim = new Sim();
const bridge = sim.bridgeLayout();
const tipWidth = sim.tipWidth / MM_PER_UNIT;
sim.w.free();
const result = spawnSync(blender, [
  '--background', '--factory-startup', '--python-exit-code', '1', '--python', 'art/catcher.py',
  '--', JSON.stringify({ arm: ARM, field: FIELD, barRadius: BAR_R, bridge, sleeveEnd: BRIDGE.sleeveEnd, tipWidth }),
], { cwd: root, stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
