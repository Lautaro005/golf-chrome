// Mide cuánto rueda la pelota en pasto plano según la potencia (para la tabla powerFor
// de scripts/solve-holes.ts y render/MenuBackdrop.tsx). Uso: npx tsx scripts/measure-power.ts
import { loadRapier } from '../src/game/sim/rapier';
import { parseHole } from '../src/game/levels/layout';
import { Simulation } from '../src/game/sim/Simulation';

const R = await loadRapier();
const row = 'S' + '.'.repeat(60) + 'H';
const def = { name: '', par: 3, tiles: ['.'.repeat(62), row, '.'.repeat(62)] };
for (const p of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.75, 0.9, 1]) {
  const L = parseHole(def);
  const sim = new Simulation(R, L, { ballCollisions: false });
  sim.addBall('a');
  const s0 = sim.snapshot('a')!;
  sim.shoot('a', 1, 0, p);
  for (let i = 0; i < 120 * 25; i++) {
    sim.step();
    if (sim.status('a') === 'rest') break;
  }
  const s = sim.snapshot('a')!;
  console.log(p.toFixed(2), (s.x - s0.x).toFixed(2));
  sim.dispose();
}
