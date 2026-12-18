// Escenario "Bosque": la cancha es una meseta de roca con musgo en medio de un bosque de pinos y
// árboles de hojas, con helechos, troncos caídos, tocones, haces de sol y luciérnagas.

import { useMemo } from 'react';
import type { HoleLayout } from '../../game/levels/layout';
import { useSurfs } from '../assets';
import { Meadow, Trees, WindClock } from '../plants';
import type { Quality } from '../quality';
import type { SurfaceOptions } from '../surface';
import { LightShafts, Motes } from './common';
import { ModelScatter } from './parts';
import { Ground, meadowPlan, Terrain } from './terrain';
import { rng } from './util';

const FADE: [number, number] = [4, 10];

export function BosqueScenery({ layout, groundY, seed, q }: { layout: HoleLayout; groundY: number; seed: number; q: Quality }) {
  const surfs = useSurfs(['forestFloor', 'meadow'] as const, q);
  const terrain = useMemo(() => new Terrain(layout, groundY, { flat: 3, full: 45, hills: 9, size: 34, rise: 1.5, bumps: 0.4 }, seed), [layout, groundY, seed]);
  const shadows = q.shadowMap > 0;
  const plan = useMemo(() => {
    const r = rng(seed * 977 + 31);
    const k = q.scatter;
    return {
      fir: [...terrain.scatter(r, 20 * k, 6, 14, 5, [11, 17]), ...terrain.scatter(r, 90 * k, 13, 66, 4.6, [15, 27])],
      fir2: terrain.scatter(r, 70 * k, 9, 64, 4.8, [12, 24]),
      oak: terrain.scatter(r, 34 * k, 7, 52, 6, [8, 15]),
      bush: terrain.scatter(r, 70 * k, 1.4, 26, 1.8, [0.9, 2.4]),
      ferns: terrain.scatter(r, 110 * k, 0.6, 20, 1.2, [1.1, 2]),
      rocks: terrain.scatter(r, 13 * k, 1.4, 24, 5, [0.25, 0.5]),
      stumps: terrain.scatter(r, 9 * k, 2, 20, 4, [0.9, 1.4]),
      logs: terrain.scatter(r, 8 * k, 3, 24, 5, [1, 1.6], (p) => (p.y += 0.1)),
      // haces de luz cerca de la cancha
      shafts: terrain.free.scatter(r, 7, 1, 12, 7).map(([x, z]) => ({ x, y: groundY, z, w: 2.5 + r() * 3.5, h: 22 + r() * 10, rot: r() * Math.PI })),
    };
  }, [terrain, groundY, seed, q]);
  const grass = useMemo(
    () => meadowPlan(terrain, seed + 3, 1500 * q.meadow, 0.5, 22, [[0, 4, 0.3, 0.6], [1, 3, 0.5, 0.9], [5, 3, 0.4, 0.8], [6, 4, 0.2, 0.4], [21, 2, 0.4, 0.7], [25, 2, 0.5, 0.9], [27, 1, 0.5, 0.8], [18, 0.6, 0.3, 0.5]]),
    [terrain, seed, q],
  );
  const ground = useMemo<SurfaceOptions>(
    () => ({
      surf: surfs.forestFloor, scale: 3.4, tint: '#6b5636', tintMix: 0.5, macro: 0.7,
      over: { surf: surfs.meadow, scale: 3.6, mode: 'top', tint: '#52662c', tintMix: 0.7, patch: [0.48, 0.62], patchScale: 0.14 },
    }),
    [surfs],
  );
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  const motesH = useMemo<[number, number]>(() => [-2, 5], []);
  return (
    <group>
      <WindClock />
      <Ground terrain={terrain} look={ground} q={q} radius={170} />
      <Trees plant="fir" items={plan.fir} q={q} fade={FADE} color="#dfe8d2" />
      <Trees plant="fir2" items={plan.fir2} q={q} fade={FADE} color="#dfe8d2" />
      <Trees plant="oak" items={plan.oak} q={q} fade={FADE} />
      <Trees plant="bush" items={plan.bush} q={q} fade={[1.2, 3]} wind={0.04} color="#bcd69a" gain={0.9} />
      <ModelScatter name="fern" items={plan.ferns} shadows={false} sway={[0.05, 1]} />
      <ModelScatter name="mossRocks" items={plan.rocks} shadows={shadows} />
      <ModelScatter name="stump" items={plan.stumps} shadows={shadows} />
      <ModelScatter name="deadTreeTrunk" items={plan.logs} shadows={shadows} />
      <Meadow items={grass} q={q} color="#c9d6b0" far={[24, 46]} />
      <LightShafts spots={plan.shafts} color="#ffe9b8" opacity={0.07} />
      <Motes center={center} spread={Math.max(layout.w, layout.d) * 0.7 + 6} height={motesH} count={Math.round(90 * Math.min(1, q.scatter))} color="#d8ff8a" size={0.11} blink seed={seed} />
    </group>
  );
}
