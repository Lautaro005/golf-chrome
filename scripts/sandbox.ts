import { loadRapier } from '../src/game/sim/rapier';
import { parseHole } from '../src/game/levels/layout';
import { Simulation } from '../src/game/sim/Simulation';

const R = await loadRapier();
function run(name: string, def: any, dx: number, dz: number, p: number, maxSteps = 3000) {
  const layout = parseHole(def);
  if (layout.warnings.length) console.log('WARN', layout.warnings);
  const sim = new Simulation(R, layout, { ballCollisions: true });
  sim.addBall('a');
  const evs: string[] = [];
  sim.shoot('a', dx, dz, p);
  let maxVy = 0, steps = 0;
  while (steps < maxSteps) {
    const e = sim.step(); steps++;
    for (const x of e) if (x.type !== 'bounce') evs.push(x.type + '@' + (steps / 120).toFixed(2));
    const s = sim.snapshot('a')!;
    if (s.status === 'moving') maxVy = Math.max(maxVy, Math.abs(s.vy));
    if (s.status === 'rest' && steps > 10) break;
    if (s.status === 'holed') break;
  }
  const s = sim.snapshot('a')!;
  console.log(name.padEnd(10), `end=(${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)}) status=${s.status} maxVy=${maxVy.toFixed(3)} t=${(steps/120).toFixed(2)}`, evs.join(' '));
  sim.dispose();
}
const field = Array.from({ length: 30 }, (_, z) => (z === 2 ? '..S' + '.'.repeat(27) : z === 27 ? '.'.repeat(27) + 'H..' : '.'.repeat(30)));
run('diag', { name: '', par: 3, tiles: field }, 1, 0.9, 0.9);
run('wall', { name: '', par: 3, tiles: ['#######', '#S...H#', '#######'] }, 1, 0, 1);
run('rail', { name: '', par: 3, tiles: ['S....', '....H'] }, 0, -1, 0.8);
run('drop_', { name: '', par: 3, tiles: ['____', 'S..H', '____'] }, 0, -1, 0.5);
run('water', { name: '', par: 3, tiles: ['S..~~~..H'] }, 1, 0, 0.6);
run('ramp', { name: '', par: 3, tiles: ['S..........H'], heights: ['000----22222'] }, 1, 0, 0.7);
run('rampweak', { name: '', par: 3, tiles: ['S..........H'], heights: ['000----22222'] }, 1, 0, 0.45);
run('boost', { name: '', par: 3, tiles: ['S.>>.........................H'] }, 1, 0, 0.3);
run('jump', { name: '', par: 3, tiles: ['S..J______..........H'] }, 1, 0, 0.6);
run('portal', { name: '', par: 3, tiles: ['S..P', '    ', 'p.......H'] }, 1, 0, 0.6);
run('hole', { name: '', par: 3, tiles: ['S.......H...'] }, 1, 0, 0.62);
run('bumper', { name: '', par: 3, tiles: ['S...*....H'] }, 1, 0, 0.5);
run('sand', { name: '', par: 3, tiles: ['S..::::::::::::......H'] }, 1, 0, 0.8);
run('ice', { name: '', par: 3, tiles: ['S..=================================H'] }, 1, 0, 0.5);
