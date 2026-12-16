// Escenario "Cumbres Nevadas": la cancha es una meseta de roca sobre un valle nevado, rodeada
// de pinos escarchados y rocas, con picos nevados (low-poly) en el horizonte y nieve que cae.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { HoleLayout } from '../../game/levels/layout';
import { useTex } from '../assets';
import { Ground } from './common';
import { ModelScatter, TreeGrove, WindClock, type Placement } from './parts';
import { FreeSpace, rng } from './util';

const FADE: [number, number] = [3, 8];

export function CumbresScenery({ layout, groundY, seed, high }: { layout: HoleLayout; groundY: number; seed: number; high: boolean }) {
  const q = high ? 1 : 0.55;
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  const size = Math.max(layout.w, layout.d);
  const plan = useMemo(() => {
    const r = rng(seed * 733 + 41);
    const free = new FreeSpace(layout, 70);
    const at = (pts: [number, number][], s: [number, number], extra?: (p: Placement) => void): Placement[] =>
      pts.map(([x, z]) => {
        const p: Placement = { x, y: groundY, z, s: s[0] + r() * (s[1] - s[0]), rot: r() * Math.PI * 2, tint: 0.85 + r() * 0.2 };
        extra?.(p);
        return p;
      });
    const frosted = at(free.scatter(r, Math.round(70 * q), 7, 60, 4), [1.2, 2]);
    const green = at(free.scatter(r, Math.round(26 * q), 9, 55, 5), [1.3, 2]);
    const boulders = at(free.scatter(r, Math.round(20 * q), 0.6, 40, 3.5), [1, 2.4], (p) => (p.y -= 0.15));
    const pebbles = at(free.scatter(r, Math.round(22 * q), 0.3, 16, 1.6), [0.35, 0.75]);
    const logs = at(free.scatter(r, Math.round(5 * q), 2, 28, 6), [0.9, 1.3], (p) => (p.y += 0.05));
    return { frosted, green, boulders, pebbles, logs };
  }, [layout, groundY, seed, q]);
  // lomas de nieve suaves que crecen lejos de la meseta
  const relief = useMemo(() => {
    const cx = center[0];
    const cz = center[2];
    const flat = size * 0.7 + 10;
    return (x: number, z: number) => {
      const d = Math.hypot(x - cx, z - cz);
      const k = THREE.MathUtils.smoothstep(d, flat, flat + 60);
      const roll = Math.sin(x * 0.035 + Math.sin(z * 0.025) * 2) * 3 + Math.sin(z * 0.05 + x * 0.015) * 2 + Math.sin((x - z) * 0.012) * 5;
      return (roll + 4) * k + Math.sin(x * 0.27) * Math.sin(z * 0.31) * 0.06;
    };
  }, [center, size]);
  return (
    <group>
      <WindClock />
      <Ground tex="aerialSand" scale={16} y={groundY} center={[center[0], center[2]]} radius={340} segments={140} color="#f4f8ff" relief={relief} roughness={0.9} />
      <Peaks center={center} groundY={groundY} size={size} seed={seed} />
      <TreeGrove kind="pine" items={plan.frosted} bark="pineBark" leafColor="#eef6f2" shadows={high} fade={FADE} />
      <TreeGrove kind="pine" items={plan.green} bark="pineBark" leafColor="#a8cdb6" shadows={high} fade={FADE} />
      <ModelScatter name="boulderA" items={plan.boulders.filter((_, i) => i % 2 === 0)} shadows={high} tint="#c9d2de" desat={0.8} />
      <ModelScatter name="boulderB" items={[...plan.boulders.filter((_, i) => i % 2 === 1), ...plan.pebbles]} shadows={high} tint="#c9d2de" desat={0.8} />
      <ModelScatter name="deadTreeTrunk" items={plan.logs} shadows={high} tint="#d9d4cc" />
      <Snowfall center={center} spread={size * 0.75 + 14} count={Math.round(900 * q)} seed={seed} />
    </group>
  );
}

/** Picos nevados low-poly en el horizonte: roca abajo, nieve arriba (colores por vértice). */
function Peaks({ center, groundY, size, seed }: { center: [number, number, number]; groundY: number; size: number; seed: number }) {
  const rock = useTex('rockFace', 1);
  const built = useMemo(() => {
    const r = rng(seed * 97 + 5);
    const geos: THREE.BufferGeometry[] = [];
    const n = 13;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.35;
      const dist = size * 0.7 + 150 + r() * 90;
      const H = 55 + r() * 70;
      const R = 55 + r() * 45;
      const g = new THREE.ConeGeometry(R, H, 11, 7).toNonIndexed();
      const pos = g.getAttribute('position');
      const colors = new Float32Array(pos.count * 3);
      const snow = new THREE.Color('#f7fbff');
      const stone = new THREE.Color('#7d8796');
      const c = new THREE.Color();
      const line = 0.42 + r() * 0.15;
      for (let v = 0; v < pos.count; v++) {
        const x = pos.getX(v);
        const y = pos.getY(v);
        const z = pos.getZ(v);
        const h = (y + H / 2) / H; // 0 base → 1 cumbre
        // relieve: crestas irregulares (determinístico por posición para que las caras compartan vértices)
        const n1 = Math.sin(x * 0.11 + z * 0.07 + i) * Math.cos(z * 0.09 - x * 0.05);
        const k = h < 0.98 ? 1 : 0.2;
        pos.setXYZ(v, x * (1 + n1 * 0.18 * k), y + n1 * H * 0.06 * (1 - h), z * (1 + n1 * 0.18 * k));
        const t = THREE.MathUtils.smoothstep(h + n1 * 0.08, line, line + 0.08);
        c.copy(stone).lerp(snow, t);
        colors.set([c.r, c.g, c.b], v * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.computeVertexNormals();
      g.translate(center[0] + Math.cos(ang) * dist, groundY + H / 2 - 6, center[2] + Math.sin(ang) * dist);
      geos.push(g);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, map: rock.map });
    rock.map.repeat.set(6, 6);
    return { geos, mat };
  }, [center, groundY, size, seed, rock]);
  return (
    <group>
      {built.geos.map((g, i) => (
        <mesh key={i} geometry={g} material={built.mat} />
      ))}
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
    const m = new THREE.PointsMaterial({ map: flake(), size: 0.16, transparent: true, depthWrite: false, opacity: 0.9, sizeAttenuation: true });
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
