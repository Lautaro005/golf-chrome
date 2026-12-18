// Escenario "Valle": la cancha está en una pradera de montaña, con flores, robles, jacarandás,
// arbustos y rocas, lomas que suben hacia el fondo y una cordillera en el horizonte.

import { useMemo } from 'react';
import type { HoleLayout } from '../../game/levels/layout';
import { useSurfs } from '../assets';
import { Meadow, Trees, WindClock } from '../plants';
import type { Quality } from '../quality';
import type { SurfaceOptions } from '../surface';
import { Motes } from './common';
import { ModelScatter } from './parts';
import { Ground, meadowPlan, Mountains, Terrain } from './terrain';
import { rng } from './util';

export function ValleScenery({ layout, groundY, seed, q }: { layout: HoleLayout; groundY: number; seed: number; q: Quality }) {
  const surfs = useSurfs(['meadow', 'cliff', 'greyCliff'] as const, q);
  const terrain = useMemo(() => new Terrain(layout, groundY, { flat: 5, full: 60, hills: 13, size: 46, rise: 2.5, bumps: 0.35 }, seed), [layout, groundY, seed]);
  const plan = useMemo(() => {
    const r = rng(seed * 977 + 31);
    const k = q.scatter;
    const jac = terrain.scatter(r, 16 * k, 16, 66, 11, [13, 19]);
    const oak = [...terrain.scatter(r, 12 * k, 9, 22, 8, [5.5, 9]), ...terrain.scatter(r, 34 * k, 20, 70, 8, [8, 14])];
    const fir = terrain.scatter(r, 46 * k, 26, 72, 5, [10, 20]);
    const bush = terrain.scatter(r, 60 * k, 1.6, 34, 2.4, [0.9, 2.4]);
    const rocks = terrain.scatter(r, 16 * k, 1.2, 40, 4, [0.6, 1.9], (p) => (p.y -= 0.12));
    return { jac, oak, fir, bush, rocks };
  }, [terrain, seed, q]);
  const grass = useMemo(
    () => [
      ...meadowPlan(terrain, seed + 5, 2600 * q.meadow, 0.35, 16, [
        [0, 5, 0.35, 0.6], [1, 4, 0.5, 0.95], [5, 4, 0.4, 0.8], [6, 5, 0.25, 0.45], [2, 2, 0.5, 0.9], [8, 2, 0.35, 0.55], [10, 2, 0.35, 0.55],
        [12, 1.6, 0.3, 0.5], [15, 2, 0.4, 0.65], [18, 1.2, 0.35, 0.55], [24, 0.8, 0.35, 0.5], [25, 1, 0.5, 0.8], [28, 1, 0.4, 0.6],
      ]),
      ...meadowPlan(terrain, seed + 9, 1500 * q.meadow, 14, 44, [[1, 4, 0.7, 1.2], [5, 4, 0.7, 1.2], [0, 3, 0.5, 0.9], [15, 1, 0.6, 0.9], [9, 1, 0.5, 0.8]]),
    ],
    [terrain, seed, q],
  );
  const ground = useMemo<SurfaceOptions>(
    () => ({
      surf: surfs.meadow, scale: 4.5, tint: '#6d8a3a', tintMix: 0.6, macro: 0.75,
      over: { surf: surfs.cliff, scale: 5, mode: 'top', tint: '#7a6a4c', tintMix: 0.6, slope: [0.3, 0.5], patch: [0.62, 0.74], patchScale: 0.09 },
    }),
    [surfs],
  );
  const mountains = useMemo<SurfaceOptions>(
    () => ({
      surf: surfs.meadow, scale: 34, tint: '#465c30', tintMix: 0.8, macro: 0.8,
      over: { surf: surfs.greyCliff, scale: 46, mode: 'tri', tint: '#7b7a78', tintMix: 0.7, bump: 1.5, slope: [0.26, 0.42] },
      snow: { up: [0.5, 0.78], from: groundY + 48, to: groundY + 78 },
    }),
    [surfs, groundY],
  );
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  const motesH = useMemo<[number, number]>(() => [-0.5, 4], []);
  return (
    <group>
      <WindClock />
      <Ground terrain={terrain} look={ground} q={q} radius={300} />
      <Mountains terrain={terrain} look={mountains} q={q} height={135} from={150} to={430} seed={seed % 5} />
      <Trees plant="jac" items={plan.jac} q={q} />
      <Trees plant="oak" items={plan.oak} q={q} />
      <Trees plant="fir" items={plan.fir} q={q} color="#e4eed8" />
      <Trees plant="bush" items={plan.bush} q={q} color="#cfe6a8" gain={0.95} fade={[1.2, 3]} wind={0.04} />
      <ModelScatter name="boulderA" items={plan.rocks.filter((_, i) => i % 2 === 0)} shadows={q.shadowMap > 0} tint="#c9c4ba" desat={0.6} />
      <ModelScatter name="boulderB" items={plan.rocks.filter((_, i) => i % 2 === 1)} shadows={q.shadowMap > 0} tint="#c9c4ba" desat={0.6} />
      <Meadow items={grass} q={q} far={[30, 62]} />
      {q.scatter >= 1 && <Motes center={center} spread={Math.max(layout.w, layout.d) * 0.7 + 8} height={motesH} count={50} color="#fff4cf" size={0.05} seed={seed} />}
    </group>
  );
}
