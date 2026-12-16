// Escenario "Desierto": la cancha es una meseta de arenisca roja sobre un mar de dunas, con
// saguaros, árboles carcaj, rocas, troncos secos, plantas rodadoras, mesetas lejanas y polvo.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { HoleLayout } from '../../game/levels/layout';
import { useTex } from '../assets';
import { Ground, Motes } from './common';
import { barrelCactusGeometry, cactusTexture } from './flora';
import { ModelScatter, Saguaros, WindClock, type Placement } from './parts';
import { cameraFade, FreeSpace, rng, worldUv } from './util';

export function DesiertoScenery({ layout, groundY, seed, high }: { layout: HoleLayout; groundY: number; seed: number; high: boolean }) {
  const q = high ? 1 : 0.55;
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  const size = Math.max(layout.w, layout.d);
  const plan = useMemo(() => {
    const r = rng(seed * 613 + 17);
    const free = new FreeSpace(layout, 70);
    const at = (pts: [number, number][], s: [number, number], extra?: (p: Placement) => void): Placement[] =>
      pts.map(([x, z]) => {
        const p: Placement = { x, y: groundY, z, s: s[0] + r() * (s[1] - s[0]), rot: r() * Math.PI * 2, tint: 0.85 + r() * 0.25 };
        extra?.(p);
        return p;
      });
    const saguaros = at(free.scatter(r, Math.round(34 * q), 3, 55, 5), [0.9, 1.6]);
    const quiver = at(free.scatter(r, Math.round(12 * q), 3, 45, 6), [2.4, 3.4]);
    const boulders = at(free.scatter(r, Math.round(22 * q), 0.5, 40, 3.5), [1, 2.6], (p) => (p.y -= 0.1));
    const pebbles = at(free.scatter(r, Math.round(26 * q), 0.3, 18, 1.5), [0.35, 0.8]);
    const barrels = at(free.scatter(r, Math.round(24 * q), 0.5, 26, 2), [0.35, 0.6]);
    const logs = at(free.scatter(r, Math.round(6 * q), 2, 30, 6), [0.9, 1.3], (p) => (p.y += 0.1));
    return { saguaros, quiver, boulders, pebbles, barrels, logs };
  }, [layout, groundY, seed, q]);
  // dunas: suaves cerca de la meseta y más altas lejos
  const relief = useMemo(() => {
    const cx = center[0];
    const cz = center[2];
    const flat = size * 0.75 + 8;
    return (x: number, z: number) => {
      const d = Math.hypot(x - cx, z - cz);
      const k = THREE.MathUtils.smoothstep(d, flat, flat + 45);
      const dune = Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2) * 2.2 + Math.sin(z * 0.08 + x * 0.02) * 1.1 + Math.sin((x + z) * 0.017) * 3;
      return dune * k + Math.sin(x * 0.3) * Math.sin(z * 0.27) * 0.08;
    };
  }, [center, size]);
  const motesH = useMemo<[number, number]>(() => [-3, 5], []);
  return (
    <group>
      <WindClock />
      <Ground tex="aerialSand" scale={6} y={groundY} center={[center[0], center[2]]} radius={320} segments={140} color="#f3d2a6" relief={relief} />
      <Mesas center={center} groundY={groundY} size={size} seed={seed} />
      <Saguaros items={plan.saguaros} shadows={high} />
      <ModelScatter name="quiverTree" items={plan.quiver} shadows={high} fade={[2, 6]} />
      <ModelScatter name="boulderA" items={plan.boulders.filter((_, i) => i % 2 === 0)} shadows={high} tint="#e9c3a0" />
      <ModelScatter name="boulderB" items={[...plan.boulders.filter((_, i) => i % 2 === 1), ...plan.pebbles]} shadows={high} tint="#e9c3a0" />
      <ModelScatter name="deadTreeTrunk" items={plan.logs} shadows={high} tint="#e8dccb" />
      <BarrelCacti items={plan.barrels} shadows={high} />
      <Tumbleweeds center={center} groundY={groundY} size={size} count={high ? 4 : 2} seed={seed} />
      <Motes center={center} spread={size * 0.8 + 10} height={motesH} count={Math.round(70 * q)} color="#ffd9a0" size={0.09} speed={2.2} seed={seed + 3} />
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
      M.compose(new THREE.Vector3(p.x, p.y - 0.1, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rot, 0)), new THREE.Vector3(p.s, p.s * 1.1, p.s));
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

/** Mesetas y farallones de arenisca en el horizonte. */
function Mesas({ center, groundY, size, seed }: { center: [number, number, number]; groundY: number; size: number; seed: number }) {
  const t = useTex('redSandstone', 1);
  const geometry = useMemo(() => {
    const r = rng(seed * 41 + 9);
    const parts: THREE.BufferGeometry[] = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4;
      const d = size * 0.8 + 75 + r() * 90;
      const rad = 10 + r() * 22;
      const h = 14 + r() * 30;
      const sides = 9;
      // dos niveles (base ancha + torre) para que se lea como meseta erosionada
      for (const [rr, hh, y0] of [[rad, h * 0.62, 0], [rad * (0.55 + r() * 0.2), h * 0.38, h * 0.62]] as const) {
        const g = new THREE.CylinderGeometry(rr * 0.92, rr, hh, sides, 4);
        const pos = g.getAttribute('position');
        const jitter = Array.from({ length: sides + 1 }, () => 0.8 + r() * 0.45);
        for (let k = 0; k < pos.count; k++) {
          const x = pos.getX(k);
          const z = pos.getZ(k);
          const ang = Math.atan2(z, x);
          const idx = Math.round(((ang + Math.PI) / (Math.PI * 2)) * sides) % sides;
          pos.setX(k, x * jitter[idx]);
          pos.setZ(k, z * jitter[idx]);
        }
        g.translate(center[0] + Math.cos(a) * d, groundY + y0 + hh / 2 - 1, center[2] + Math.sin(a) * d);
        const ng = g.toNonIndexed();
        ng.computeVertexNormals();
        parts.push(ng);
      }
    }
    const merged = new THREE.BufferGeometry();
    const total = parts.reduce((s, g) => s + g.getAttribute('position').count, 0);
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    let off = 0;
    for (const g of parts) {
      pos.set(g.getAttribute('position').array as Float32Array, off * 3);
      nor.set(g.getAttribute('normal').array as Float32Array, off * 3);
      off += g.getAttribute('position').count;
    }
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    worldUv(merged, 9);
    return merged;
  }, [center, groundY, size, seed]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, color: '#f0b48e', roughness: 1, flatShading: true }), [t]);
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
