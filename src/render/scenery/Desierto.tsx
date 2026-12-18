// Escenario "Desierto": la cancha es una meseta de arenisca roja entre dunas, con saguaros,
// árboles carcaj, matas secas, rocas, plantas rodadoras, polvo y mesetas a lo lejos.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HoleLayout } from '../../game/levels/layout';
import { useSurfs, type Surf } from '../assets';
import { Meadow, Trees, WindClock } from '../plants';
import type { Quality } from '../quality';
import { surfaceMaterial, type SurfaceOptions } from '../surface';
import { Motes } from './common';
import { barrelCactusGeometry, cactusTexture } from './flora';
import { fbm2 } from './noise';
import { ModelScatter, Saguaros, type Placement } from './parts';
import { Ground, meadowPlan, Terrain } from './terrain';
import { cameraFade, rng } from './util';

export function DesiertoScenery({ layout, groundY, seed, q }: { layout: HoleLayout; groundY: number; seed: number; q: Quality }) {
  const surfs = useSurfs(['dunes', 'redCliff', 'bunkerSand'] as const, q);
  const size = Math.max(layout.w, layout.d);
  const shadows = q.shadowMap > 0;
  const terrain = useMemo(() => new Terrain(layout, groundY, { flat: 6, full: 58, hills: 11, size: 40, rise: 0.5, bumps: 0.25, dunes: true }, seed), [layout, groundY, seed]);
  const plan = useMemo(() => {
    const r = rng(seed * 613 + 17);
    const k = q.scatter;
    return {
      saguaros: terrain.scatter(r, 34 * k, 4, 60, 6, [0.9, 1.8]),
      quiver: terrain.scatter(r, 12 * k, 5, 48, 7, [2.4, 3.6]),
      boulders: terrain.scatter(r, 26 * k, 1.2, 44, 3.5, [1, 3], (p) => (p.y -= 0.15)),
      pebbles: terrain.scatter(r, 44 * k, 0.5, 22, 1.2, [0.25, 0.7]),
      barrels: terrain.scatter(r, 26 * k, 1, 28, 2, [0.35, 0.65]),
      logs: terrain.scatter(r, 6 * k, 3, 30, 6, [0.9, 1.3], (p) => (p.y += 0.1)),
      bush: terrain.scatter(r, 70 * k, 1.4, 46, 2.4, [0.5, 1.5]),
    };
  }, [terrain, seed, q]);
  const scrub = useMemo(
    () => meadowPlan(terrain, seed + 7, 700 * q.meadow, 0.5, 36, [[29, 3, 0.4, 0.8], [30, 3, 0.4, 0.8], [31, 3, 0.4, 0.8], [1, 1.4, 0.4, 0.7], [4, 1.4, 0.4, 0.8]]),
    [terrain, seed, q],
  );
  const ground = useMemo<SurfaceOptions>(
    () => ({
      surf: surfs.dunes, scale: 9, tint: '#c99f68', tintMix: 0.85, macro: 0.3, bump: 1.2,
      over: { surf: surfs.redCliff, scale: 6, mode: 'top', tint: '#a8734a', tintMix: 0.7, bump: 0.7, patch: [0.6, 0.72], patchScale: 0.07 },
    }),
    [surfs],
  );
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  const motesH = useMemo<[number, number]>(() => [-3, 5], []);
  return (
    <group>
      <WindClock />
      <Ground terrain={terrain} look={ground} q={q} radius={360} />
      <Mesas center={center} groundY={groundY} size={size} seed={seed} surf={surfs.redCliff} q={q} />
      <Saguaros items={plan.saguaros} shadows={shadows} />
      <ModelScatter name="quiverTree" items={plan.quiver} shadows={shadows} fade={[2, 6]} />
      <ModelScatter name="boulderA" items={plan.boulders.filter((_, i) => i % 2 === 0)} shadows={shadows} tint="#d9a67e" />
      <ModelScatter name="boulderB" items={[...plan.boulders.filter((_, i) => i % 2 === 1), ...plan.pebbles]} shadows={shadows} tint="#d9a67e" />
      <ModelScatter name="deadTreeTrunk" items={plan.logs} shadows={shadows} tint="#e8dccb" />
      <Trees plant="bush2" items={plan.bush} q={q} color="#fff0cf" gain={1.2} fade={[1.2, 3]} wind={0.03} />
      <BarrelCacti items={plan.barrels} shadows={shadows} />
      <Meadow items={scrub} q={q} color="#e6cf9a" far={[30, 60]} wind={0.08} />
      <Tumbleweeds center={center} groundY={groundY} size={size} count={q.scatter >= 1 ? 4 : 2} seed={seed} />
      <Motes center={center} spread={size * 0.8 + 10} height={motesH} count={Math.round(70 * Math.min(1, q.scatter))} color="#ffd9a0" size={0.06} speed={2.2} seed={seed + 3} />
    </group>
  );
}

function BarrelCacti({ items, shadows }: { items: Placement[]; shadows: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const built = useMemo(() => {
    const g = barrelCactusGeometry();
    const m = cameraFade(new THREE.MeshStandardMaterial({ map: cactusTexture(), roughness: 0.75 }), 1, 2.5);
    const mesh = new THREE.InstancedMesh(g, m, Math.max(1, items.length));
    const M = new THREE.Matrix4();
    items.forEach((p, i) => {
      M.compose(new THREE.Vector3(p.x, p.y - 0.1, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rot, 0)), new THREE.Vector3(p.h, p.h * 1.1, p.h));
      mesh.setMatrixAt(i, M);
    });
    mesh.count = items.length;
    mesh.castShadow = shadows;
    mesh.frustumCulled = false;
    return mesh;
  }, [items, shadows]);
  if (!items.length) return null;
  return <primitive ref={ref} object={built} />;
}

/** Mesetas de arenisca en el horizonte: paredes con estratos, talud al pie y techo plano. */
function Mesas({ center, groundY, size, seed, surf, q }: { center: [number, number, number]; groundY: number; size: number; seed: number; surf: Surf; q: Quality }) {
  const geometry = useMemo(() => {
    const r = rng(seed * 41 + 9);
    const pos: number[] = [];
    const idx: number[] = [];
    const sides = { low: 28, medium: 44, high: 72, ultra: 110 }[q.id];
    const rings = { low: 9, medium: 14, high: 24, ultra: 34 }[q.id];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4;
      const d = size * 0.8 + 95 + r() * 130;
      const rad = 14 + r() * 30;
      const h = 20 + r() * 34;
      const cx = center[0] + Math.cos(a) * d;
      const cz = center[2] + Math.sin(a) * d;
      const stretch = 0.7 + r() * 0.8;
      const base = pos.length / 3;
      for (let j = 0; j <= rings; j++) {
        const t = j / rings;
        // perfil: talud abierto abajo, pared casi vertical con escalones, techo
        const wall = t < 0.3 ? 1.75 - (t / 0.3) ** 0.6 * 0.72 : t < 0.92 ? 1.03 - (t - 0.3) * 0.16 : (1 - t) / 0.08 * 0.93;
        const y = t < 0.92 ? (t / 0.92) ** 1.25 * h : h + (t - 0.92) * 6;
        for (let k = 0; k <= sides; k++) {
          const b = ((k % sides) / sides) * Math.PI * 2;
          const c = Math.cos(b);
          const s = Math.sin(b);
          const gully = fbm2(c * 2.6 + i * 9.1, s * 2.6 + i * 3.7, 3);
          const strata = (fbm2(i * 5.3, y * 0.42, 2) - 0.5) * 0.14 * Math.min(1, t * 4);
          const rr = rad * wall * (0.62 + gully * 0.76 + (t > 0.92 ? 0 : strata));
          pos.push(cx + c * rr * stretch, groundY - 2 + y, cz + s * rr);
          if (j < rings && k < sides) {
            const o = base + j * (sides + 1) + k;
            idx.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2);
          }
        }
      }
    }
    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    raw.setIndex(idx);
    const g = mergeVertices(raw, 1e-3);
    g.computeVertexNormals();
    return g;
  }, [center, groundY, size, seed, q.id]);
  const material = useMemo(() => surfaceMaterial({ surf, scale: 22, mode: 'tri', tint: '#b06a43', tintMix: 0.5, macro: 0.4, bump: 1.4, side: THREE.DoubleSide }, q), [surf, q]);
  return <mesh geometry={geometry} material={material} />;
}

/** Plantas rodadoras: bolas de ramitas que cruzan el desierto rebotando. */
function Tumbleweeds({ center, groundY, size, count, seed }: { center: [number, number, number]; groundY: number; size: number; count: number; seed: number }) {
  const built = useMemo(() => {
    const r = rng(seed * 7 + 1);
    const pts: number[] = [];
    for (let i = 0; i < 260; i++) {
      const a = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(0.25 + r() * 0.35);
      const b = a.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.5));
      pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const m = new THREE.LineBasicMaterial({ color: '#9b7a4c' });
    const items = Array.from({ length: count }, () => ({
      lane: (r() < 0.5 ? -1 : 1) * (size * 0.5 + 6 + r() * 22),
      speed: 2.2 + r() * 1.8,
      off: r() * 200,
      s: 0.9 + r() * 0.8,
    }));
    return { g, m, items };
  }, [count, size, seed]);
  const refs = useRef<(THREE.LineSegments | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const span = size + 140;
    built.items.forEach((it, i) => {
      const o = refs.current[i];
      if (!o) return;
      const x = (((t * it.speed + it.off) % span) + span) % span - span / 2;
      const bounce = Math.abs(Math.sin(t * it.speed * 0.9 + it.off)) * 0.7;
      o.position.set(center[0] + x, groundY + 0.5 * it.s + bounce, center[2] + it.lane + Math.sin(t * 0.3 + it.off) * 3);
      o.rotation.z = -(t * it.speed) / (0.5 * it.s);
      o.rotation.y = it.off;
    });
  });
  return (
    <group>
      {built.items.map((it, i) => (
        <lineSegments key={i} ref={(o) => { refs.current[i] = o; }} geometry={built.g} material={built.m} scale={it.s} />
      ))}
    </group>
  );
}
