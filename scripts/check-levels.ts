// Chequeo rápido de todos los hoyos: avisos del parser, tamaño, conexión salida→hoyo y
// largo del camino. Uso: npx tsx scripts/check-levels.ts [mapa] [nºhoyo]

import { COURSES } from '../src/game/levels/courses';
import { parseHole } from '../src/game/levels/layout';
import { shortestPath } from '../src/game/levels/pathfind';

const [courseArg, holeArg] = process.argv.slice(2);
let bad = 0;
for (const course of Object.values(COURSES)) {
  if (courseArg && course.id !== courseArg) continue;
  console.log(`\n== ${course.name} (${course.holes.length} hoyos)`);
  course.holes.forEach((def, i) => {
    if (holeArg && Number(holeArg) !== i + 1) return;
    const L = parseHole(def);
    const path = shortestPath(L);
    const ok = !!path && !L.warnings.length;
    if (!ok) bad++;
    const feats = [
      L.spinners.length && `${L.spinners.length} molino`,
      L.sliders.length && `${L.sliders.length} bloque`,
      L.bumpers.length && `${L.bumpers.length} hongo`,
      L.portals.length && `${L.portals.length} portal`,
      L.forces.length && `${L.forces.length} fuerza`,
      L.geysers.length && `${L.geysers.length} géiser`,
      L.pendulums.length && `${L.pendulums.length} péndulo`,
      L.boulders.length && `${L.boulders.length} roca`,
      L.cannons.length && `${L.cannons.length} cañón`,
      L.flumes.length && `${L.flumes.length} tobogán`,
      L.columns.length && `${L.columns.length} columna`,
      L.turntables.length && `${L.turntables.length} disco`,
      L.bombs.length && `${L.bombs.reduce((n, b) => n + b.targets.length, 0)} bomba`,
      L.cells.some((c) => c.surface === 'jump') && 'salto',
      L.cells.some((c) => c.surface === 'boost') && 'flechas',
      L.cells.some((c) => c.surface === 'water') && 'agua',
      L.cells.some((c) => c.surface === 'ice') && 'hielo',
      L.cells.some((c) => c.surface === 'sand') && 'arena',
      L.cells.some((c) => c.kind === 'drop') && 'vacío',
      L.maxY - L.minY > 0.6 && 'desnivel',
    ].filter(Boolean);
    console.log(
      `${ok ? 'OK ' : 'ERR'} ${String(i + 1).padStart(2)} ${def.name.padEnd(22)} par ${def.par} ${L.w}x${L.d} camino ${path ? path.length : '—'} ${feats.join(', ')}`,
    );
    for (const w of L.warnings) console.log('      ⚠ ' + w);
    if (!path) console.log('      ✗ no hay camino de S a H');
  });
}
if (bad) {
  console.log(`\n${bad} hoyo(s) con problemas`);
  process.exit(1);
}
