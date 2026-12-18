// Terreno: suelo con dos texturas mezcladas, plano al lado de la cancha y con lomas a lo lejos,
// y cordones de montañas en el horizonte. `Terrain.height` dice a qué altura apoyar las cosas.

import { useMemo } from 'react';
import * as THREE from 'three';
import type { HoleLayout } from '../../game/levels/layout';
import type { Quality } from '../quality';
import { surfaceMaterial, type SurfaceOptions } from '../surface';
import type { Plant } from '../plants';
import { fbm2, noise2 } from './noise';
import { FreeSpace, rng } from './util';

const smooth = THREE.MathUtils.smoothstep;

export interface Relief {
  /** Hasta qué distancia de la cancha el suelo es plano, y dónde llega a su altura completa. */
  flat: number;
  full: number;
  /** Alto de las lomas y tamaño (unidades). */
  hills: number;
  size: number;
  /** Cuánto sube el terreno en promedio lejos de la cancha. */
  rise?: number;
  /** Ondulación fina cerca. */
  bumps?: number;
  /** Forma de dunas (crestas) en vez de lomas redondas. */
  dunes?: boolean;
}

export class Terrain {
  readonly free: FreeSpace;
  readonly cx: number;
  readonly cz: number;
  readonly size: number;
  constructor(readonly layout: HoleLayout, readonly groundY: number, readonly relief: Relief, readonly seed: number) {
    this.free = new FreeSpace(layout, 72);
    this.cx = layout.w / 2;
    this.cz = layout.d / 2;
    this.size = Math.max(layout.w, layout.d);
  }
  /** Distancia a la cancha (fuera de la grilla, a su rectángulo). */
  dist(x: number, z: number): number {
    const d = this.free.dist(x, z);
    if (d < 1e8) return d;
    return Math.hypot(Math.max(0, -x, x - this.layout.w), Math.max(0, -z, z - this.layout.d));
  }
  height(x: number, z: number): number {
    const r = this.relief;
    const k = smooth(this.dist(x, z), r.flat, r.full);
    const o = this.seed * 17.3;
    let h = 0;
    if (k > 0) {
      const n = fbm2(x / r.size + o, z / r.size - o);
      h = r.dunes
        ? (1 - Math.abs(2 * fbm2(x / r.size + o, z / (r.size * 1.9) - o, 3) - 1)) ** 2.2 * r.hills * 1.3 + (n - 0.5) * r.hills * 0.5
        : (n - 0.32) * r.hills * 1.6;
      h = (h + (r.rise ?? 0)) * k;
    }
    return this.groundY + h + (noise2(x * 0.45 + o, z * 0.45) - 0.5) * (r.bumps ?? 0.12);
  }
  /** Reparte plantas/rocas apoyadas en el suelo. */
  scatter(r: () => number, count: number, min: number, max: number, sep: number, h: [number, number], extra?: (p: Plant) => void): Plant[] {
    return this.free.scatter(r, Math.round(count), min, max, sep).map(([x, z]) => {
      const p: Plant = { x, y: this.height(x, z), z, h: h[0] + r() * (h[1] - h[0]), rot: r() * Math.PI * 2, tint: 0.82 + r() * 0.34 };
      extra?.(p);
      return p;
    });
  }
}

/** Malla del suelo: celdas chicas cerca de la cancha y grandes en el horizonte. */
export function Ground({ terrain, look, q, radius = 330 }: { terrain: Terrain; look: SurfaceOptions; q: Quality; radius?: number }) {
  const geometry = useMemo(() => {
    const n = { low: 72, medium: 110, high: 160, ultra: 220 }[q.id];
    const near = terrain.size * 0.5 + 34;
    const warp = (t: number) => Math.sign(t) * (Math.abs(t) * near + Math.abs(t) ** 3.2 * (radius - near));
    const pos = new Float32Array((n + 1) * (n + 1) * 3);
    const idx: number[] = [];
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = terrain.cx + warp((i / n) * 2 - 1);
        const z = terrain.cz + warp((j / n) * 2 - 1);
        const k = j * (n + 1) + i;
        pos.set([x, terrain.height(x, z), z], k * 3);
        if (i < n && j < n) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [terrain, q.id, radius]);
  const material = useMemo(() => surfaceMaterial(look, q), [look, q]);
  return <mesh geometry={geometry} material={material} receiveShadow={q.shadowMap > 0} />;
}

/** Cordones de montañas alrededor: crestas con erosión, cada vez más altas hacia atrás. */
export function Mountains({ terrain, look, q, height = 70, from = 130, to = 420, seed = 1, sharp = 1 }: {
  terrain: Terrain; look: SurfaceOptions; q: Quality; height?: number; from?: number; to?: number; seed?: number; sharp?: number;
}) {
  const geometry = useMemo(() => {
    const A = { low: 120, medium: 200, high: 320, ultra: 480 }[q.id];
    const R = { low: 14, medium: 22, high: 34, ultra: 48 }[q.id];
    const r0 = from + terrain.size * 0.5;
    const r1 = to + terrain.size * 0.5;
    const o = seed * 31.7;
    const pos = new Float32Array((A + 1) * (R + 1) * 3);
    const idx: number[] = [];
    for (let j = 0; j <= R; j++) {
      const t = j / R;
      const rad = r0 + (r1 - r0) * t ** 1.25;
      for (let i = 0; i <= A; i++) {
        const a = ((i % A) / A) * Math.PI * 2;
        const x = Math.cos(a) * rad;
        const z = Math.sin(a) * rad;
        // crestas: ruido "ridged" con las octavas finas más fuertes en lo alto
        let h = 0;
        let amp = 0.55;
        let fx = x / 95 + o;
        let fz = z / 95 - o;
        let prev = 1;
        for (let k = 0; k < 5; k++) {
          const n = (1 - Math.abs(noise2(fx, fz) * 2 - 1)) ** (1.4 * sharp + 0.4);
          h += n * amp * prev;
          prev = 0.35 + n * 0.65;
          amp *= 0.5;
          const nx = fx * 1.66 - fz * 1.2 + 3.1;
          fz = fx * 1.2 + fz * 1.66 - 5.7;
          fx = nx;
        }
        // unas zonas del horizonte más altas que otras
        const mass = 0.45 + 0.9 * smooth(fbm2(Math.cos(a) * 1.7 + o, Math.sin(a) * 1.7, 2), 0.25, 0.75);
        const env = smooth(t, 0, 0.5) * (1 - 0.25 * smooth(t, 0.75, 1));
        const k = j * (A + 1) + i;
        pos.set([terrain.cx + x, terrain.groundY - 4 + h * mass * env * height, terrain.cz + z], k * 3);
        if (i < A && j < R) idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [terrain, q.id, height, from, to, seed, sharp]);
  const material = useMemo(() => surfaceMaterial({ ...look, side: THREE.DoubleSide }, q), [look, q]);
  return <mesh geometry={geometry} material={material} />;
}

/** Reparto de las matas: `weights` = [casillero del atlas, peso, alto mínimo, alto máximo]. */
export function meadowPlan(terrain: Terrain, seed: number, count: number, min: number, max: number, weights: [number, number, number, number][]): Plant[] {
  const r = rng(seed);
  const total = weights.reduce((s, w) => s + w[1], 0);
  const out: Plant[] = [];
  const { layout } = terrain;
  for (let t = 0; t < count * 8 && out.length < count; t++) {
    const x = -max + r() * (layout.w + max * 2);
    const z = -max + r() * (layout.d + max * 2);
    const d = terrain.dist(x, z);
    if (d < min || d > max) continue;
    // en manchones, como crece de verdad
    if (fbm2(x * 0.13 + seed, z * 0.13, 2) < 0.28 + r() * 0.4) continue;
    let k = r() * total;
    const w = weights.find((e) => (k -= e[1]) <= 0) ?? weights[0];
    out.push({ x, y: terrain.height(x, z), z, h: w[2] + r() * (w[3] - w[2]), rot: r() * Math.PI * 2, tint: 0.75 + r() * 0.4, cell: w[0] });
  }
  return out;
}
