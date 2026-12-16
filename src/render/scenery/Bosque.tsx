// Escenario "Bosque": la cancha es una meseta de roca con musgo en medio de un bosque de
// pinos y árboles de hojas, con helechos, troncos caídos, tocones, haces de sol y luciérnagas.

import { useMemo } from 'react';
import * as THREE from 'three';
import type { HoleLayout } from '../../game/levels/layout';
import { useTex } from '../assets';
import { Ground, LightShafts, Motes } from './common';
import { bushTemplate, windSway } from './flora';
import { ModelScatter, TreeGrove, WindClock, type Placement } from './parts';
import { cameraFade, FreeSpace, rng } from './util';

const FADE_FAR: [number, number] = [3, 8];

export function BosqueScenery({ layout, groundY, seed, high }: { layout: HoleLayout; groundY: number; seed: number; high: boolean }) {
  const q = high ? 1 : 0.55;
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  const plan = useMemo(() => {
    const r = rng(seed * 977 + 31);
    const free = new FreeSpace(layout, 64);
    const at = (pts: [number, number][], s: [number, number], extra?: (p: Placement) => void): Placement[] =>
      pts.map(([x, z]) => {
        const p: Placement = { x, y: groundY, z, s: s[0] + r() * (s[1] - s[0]), rot: r() * Math.PI * 2, tint: 0.8 + r() * 0.3 };
        extra?.(p);
        return p;
      });
    // pinos altos alrededor (la copa queda a la altura de la cancha y más arriba)
    const pinesNear = at(free.scatter(r, Math.round(22 * q), 4.5, 12, 3.6), [1.3, 1.9]);
    const pinesFar = at(free.scatter(r, Math.round(95 * q), 12, 62, 4.2), [1.5, 2.4]);
    const leafy = at(free.scatter(r, Math.round(40 * q), 5, 50, 4.5), [1.5, 2.3]);
    // al pie de la meseta
    const bushes = at(free.scatter(r, Math.round(60 * q), 0.6, 18, 1.6), [0.8, 1.7]);
    const ferns = at(free.scatter(r, Math.round(70 * q), 0.4, 16, 1.2), [1.1, 1.9]);
    const rocks = at(free.scatter(r, Math.round(10 * q), 1, 22, 6), [0.22, 0.42]);
    const stumps = at(free.scatter(r, Math.round(8 * q), 2, 20, 4), [0.9, 1.4]);
    const logs = at(free.scatter(r, Math.round(7 * q), 3, 24, 5), [1, 1.5], (p) => (p.y += 0.12));
    // haces de luz cerca de la cancha
    const shafts = free.scatter(r, 6, 1, 10, 7).map(([x, z]) => ({ x, y: groundY, z, w: 2.5 + r() * 3, h: 22 + r() * 10, rot: r() * Math.PI }));
    return { pinesNear, pinesFar, leafy, bushes, ferns, rocks, stumps, logs, shafts };
  }, [layout, groundY, seed, q]);
  const pines = useMemo(() => [...plan.pinesNear, ...plan.pinesFar], [plan]);
  const motesH = useMemo<[number, number]>(() => [-2, 6], []);
  return (
    <group>
      <WindClock />
      <Ground tex="forestLeaves" scale={3.2} y={groundY} center={[center[0], center[2]]} color="#b9b49a" />
      <TreeGrove kind="pine" items={pines} bark="pineBark" leafColor="#d7f0c8" shadows={high} fade={FADE_FAR} />
      <TreeGrove kind="leafy" items={plan.leafy} bark="barkBrown" leafColor="#8fd06a" shadows={high} fade={FADE_FAR} />
      <Bushes items={plan.bushes} color="#7cc35a" />
      <ModelScatter name="fern" items={plan.ferns} shadows={false} sway={[0.05, 1]} />
      <ModelScatter name="mossRocks" items={plan.rocks} shadows={high} />
      <ModelScatter name="stump" items={plan.stumps} shadows={high} />
      <ModelScatter name="deadTreeTrunk" items={plan.logs} shadows={high} />
      <LightShafts spots={plan.shafts} color="#fff1c4" opacity={0.11} />
      <Motes center={center} spread={Math.max(layout.w, layout.d) * 0.7 + 6} height={motesH} count={Math.round(90 * q)} color="#d8ff8a" size={0.16} blink seed={seed} />
    </group>
  );
}

/** Matas de hojas reales (la misma tarjeta de hojas que los árboles), instanciadas. */
export function Bushes({ items, color }: { items: Placement[]; color: string }) {
  const leaf = useTex('leavesCard', 1);
  const built = useMemo(() => {
    const geos = [1, 2, 3].map((s) => bushTemplate(s));
    const mat = cameraFade(
      windSway(new THREE.MeshStandardMaterial({ map: leaf.map, color, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }), 0.04, 1.2),
      1, 2.5,
    );
    return { geos, mat };
  }, [leaf, color]);
  const groups = useMemo(() => {
    const out: Placement[][] = [[], [], []];
    items.forEach((p, i) => out[i % 3].push(p));
    return out;
  }, [items]);
  return (
    <group>
      {built.geos.map((g, i) => (
        <BushMesh key={i} geometry={g} material={built.mat} items={groups[i]} />
      ))}
    </group>
  );
}

function BushMesh({ geometry, material, items }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Placement[] }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
    const M = new THREE.Matrix4();
    const C = new THREE.Color();
    items.forEach((p, i) => {
      M.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rot, 0)), new THREE.Vector3(p.s, p.s * 0.85, p.s));
      m.setMatrixAt(i, M);
      const t = p.tint ?? 1;
      m.setColorAt(i, C.setRGB(t, t, t));
    });
    m.count = items.length;
    m.frustumCulled = false;
    return m;
  }, [geometry, material, items]);
  if (!items.length) return null;
  return <primitive object={mesh} />;
}
