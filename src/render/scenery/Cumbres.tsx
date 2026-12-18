// Escenario "Cumbres Nevadas": la cancha es una meseta de roca en un valle nevado, con pinos
// cargados de nieve y rocas, una cordillera alrededor y nieve que cae.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { HoleLayout } from '../../game/levels/layout';
import { useSurfs } from '../assets';
import { Trees, WindClock } from '../plants';
import type { Quality } from '../quality';
import type { SurfaceOptions } from '../surface';
import { ModelScatter } from './parts';
import { Ground, Mountains, Terrain } from './terrain';
import { rng } from './util';

const FADE: [number, number] = [4, 10];

export function CumbresScenery({ layout, groundY, seed, q }: { layout: HoleLayout; groundY: number; seed: number; q: Quality }) {
  const surfs = useSurfs(['snow', 'greyCliff'] as const, q);
  const size = Math.max(layout.w, layout.d);
  const shadows = q.shadowMap > 0;
  const terrain = useMemo(() => new Terrain(layout, groundY, { flat: 4, full: 62, hills: 15, size: 44, rise: 3, bumps: 0.35 }, seed), [layout, groundY, seed]);
  const plan = useMemo(() => {
    const r = rng(seed * 733 + 41);
    const k = q.scatter;
    return {
      fir: [...terrain.scatter(r, 22 * k, 7, 18, 5, [9, 15]), ...terrain.scatter(r, 80 * k, 16, 70, 5, [12, 24])],
      fir2: terrain.scatter(r, 60 * k, 9, 68, 5, [10, 21]),
      boulders: terrain.scatter(r, 22 * k, 1.2, 44, 3.5, [1, 2.8], (p) => (p.y -= 0.2)),
      pebbles: terrain.scatter(r, 30 * k, 0.5, 20, 1.6, [0.3, 0.75]),
      logs: terrain.scatter(r, 5 * k, 3, 28, 6, [0.9, 1.3]),
    };
  }, [terrain, seed, q]);
  const ground = useMemo<SurfaceOptions>(
    () => ({
      surf: surfs.snow, scale: 6, tint: '#e6ebf2', tintMix: 1, macro: 0.1, bump: 1.1,
      over: { surf: surfs.greyCliff, scale: 7, mode: 'tri', tint: '#757b83', tintMix: 0.7, slope: [0.34, 0.5] },
    }),
    [surfs],
  );
  const mountains = useMemo<SurfaceOptions>(
    () => ({ surf: surfs.greyCliff, scale: 52, mode: 'tri', tint: '#6f747c', tintMix: 0.75, macro: 0.5, bump: 1.8, snow: { up: [0.4, 0.66] } }),
    [surfs],
  );
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  return (
    <group>
      <WindClock />
      <Ground terrain={terrain} look={ground} q={q} radius={320} />
      <Mountains terrain={terrain} look={mountains} q={q} height={190} from={130} to={440} seed={(seed % 5) + 2} sharp={1.25} />
      <Trees plant="fir" items={plan.fir} q={q} fade={FADE} snow={0.95} color="#d8ecd0" gain={1.5} />
      <Trees plant="fir2" items={plan.fir2} q={q} fade={FADE} snow={0.75} color="#d8ecd0" gain={1.5} />
      <ModelScatter name="boulderA" items={plan.boulders.filter((_, i) => i % 2 === 0)} shadows={shadows} tint="#aab0b8" desat={0.85} snow />
      <ModelScatter name="boulderB" items={[...plan.boulders.filter((_, i) => i % 2 === 1), ...plan.pebbles]} shadows={shadows} tint="#aab0b8" desat={0.85} snow />
      <ModelScatter name="deadTreeTrunk" items={plan.logs} shadows={shadows} tint="#cfc8be" snow />
      <Snowfall center={center} spread={size * 0.75 + 14} count={Math.round(900 * Math.min(1.4, q.scatter))} seed={seed} />
    </group>
  );
}

let flakeTex: THREE.CanvasTexture | null = null;
function flake(): THREE.CanvasTexture {
  if (flakeTex) return flakeTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  flakeTex = new THREE.CanvasTexture(c);
  return flakeTex;
}

/** Copos que caen despacio, con vaivén, en una caja alrededor de la cancha (se reciclan arriba). */
function Snowfall({ center, spread, count, seed }: { center: [number, number, number]; spread: number; count: number; seed: number }) {
  const ref = useRef<THREE.Points>(null);
  const TOP = 16;
  const BOTTOM = -8;
  const data = useMemo(() => {
    const r = rng(seed * 31 + 7);
    const pos = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = center[0] + (r() - 0.5) * spread * 2;
      pos[i * 3 + 1] = center[1] + BOTTOM + r() * (TOP - BOTTOM);
      pos[i * 3 + 2] = center[2] + (r() - 0.5) * spread * 2;
      speed[i] = 0.6 + r() * 0.8;
      phase[i] = r() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ map: flake(), size: 0.1, transparent: true, depthWrite: false, opacity: 0.9, sizeAttenuation: true });
    return { g, m, speed, phase };
  }, [center, spread, count, seed]);
  useFrame(({ clock }, dt) => {
    const p = ref.current;
    if (!p) return;
    const a = data.g.getAttribute('position') as THREE.BufferAttribute;
    const arr = a.array as Float32Array;
    const t = clock.elapsedTime;
    const d = Math.min(dt, 0.05);
    for (let i = 0; i < count; i++) {
      const s = data.speed[i];
      arr[i * 3 + 1] -= s * d;
      arr[i * 3] += Math.sin(t * 0.7 + data.phase[i]) * 0.25 * d;
      arr[i * 3 + 2] += Math.cos(t * 0.5 + data.phase[i]) * 0.18 * d;
      if (arr[i * 3 + 1] < center[1] + BOTTOM) arr[i * 3 + 1] = center[1] + TOP;
    }
    a.needsUpdate = true;
  });
  return <points ref={ref} geometry={data.g} material={data.m} frustumCulled={false} />;
}
