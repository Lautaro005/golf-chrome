import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRID } from '../game/constants';
import type { MeshData, RailSeg } from '../game/levels/geometry';
import type { Cell } from '../game/levels/layout';
import { fbm2 } from './scenery/noise';

/** MeshData → BufferGeometry con normales y color por vértice (mezcla entre c1 y c2 según "shade"). */
export function toGeometry(m: MeshData, c1?: string, c2?: string): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uvs, 2));
  g.setIndex(m.indices);
  if (c1) {
    const a = new THREE.Color(c1);
    const b = new THREE.Color(c2 ?? c1);
    const cols: number[] = [];
    const tmp = new THREE.Color();
    for (const s of m.shade) {
      tmp.copy(a).lerp(b, s);
      cols.push(tmp.r, tmp.g, tmp.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Perfil (corte transversal) de una baranda: [hacia afuera 0..1, altura], de adentro hacia afuera. */
const PROFILES: Record<'plank' | 'log' | 'metal', [number, number][]> = {
  plank: [[0, -0.35], [0, GRID.railH - 0.035], [0.18, GRID.railH], [0.82, GRID.railH], [1, GRID.railH - 0.035], [1, -0.35]],
  metal: [[0, -0.35], [0, GRID.railH - 0.05], [0.28, GRID.railH], [0.72, GRID.railH], [1, GRID.railH - 0.05], [1, -0.35]],
  // dos troncos apilados
  log: [0, 1].flatMap((k) => {
    const r = 0.205;
    const cy = 0.005 + k * 0.21 + (k ? 0 : -0.0);
    return Array.from({ length: 6 }, (_, i): [number, number] => {
      const a = Math.PI * (1 - i / 5);
      return [0.5 + Math.cos(a) * 0.56, cy + Math.sin(a) * r];
    });
  }),
};

/** Barandas que corren en X o en Z (por separado, para orientar la veta de la madera). */
export function railsGeometry(rails: RailSeg[], style: 'plank' | 'log' | 'metal', axis: 'x' | 'z'): THREE.BufferGeometry | null {
  const list = rails.filter((r) => (r.nz !== 0) === (axis === 'x'));
  if (!list.length) return null;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const rows = style === 'log' ? [PROFILES.log.slice(0, 6), PROFILES.log.slice(6)] : [PROFILES[style]];
  const T = GRID.railT;
  const v3 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  for (const r of list) {
    const len = Math.hypot(r.bx - r.ax, r.bz - r.az);
    // se estira un poquito en las puntas para que las esquinas cierren
    const ux = ((r.bx - r.ax) / len) * 0.02;
    const uz = ((r.bz - r.az) / len) * 0.02;
    const at = (o: number, h: number, end: 0 | 1): [number, number, number] =>
      end
        ? [r.bx + ux + r.nx * T * o, r.by + h, r.bz + uz + r.nz * T * o]
        : [r.ax - ux + r.nx * T * o, r.ay + h, r.az - uz + r.nz * T * o];
    for (const prof of rows) {
      const c = prof.reduce((s, p) => [s[0] + p[0] / prof.length, s[1] + p[1] / prof.length], [0, 0]);
      for (let i = 0; i < prof.length - 1; i++) {
        const [o0, h0] = prof[i];
        const [o1, h1] = prof[i + 1];
        const A = at(o0, h0, 0);
        const B = at(o0, h0, 1);
        const C = at(o1, h1, 1);
        const D = at(o1, h1, 0);
        e1.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
        e2.set(D[0] - A[0], D[1] - A[1], D[2] - A[2]);
        v3.crossVectors(e1, e2).normalize();
        // que apunte hacia afuera del perfil
        const outO = (o0 + o1) / 2 - c[0];
        const outH = (h0 + h1) / 2 - c[1];
        const flip = v3.x * r.nx * outO + v3.z * r.nz * outO + v3.y * outH < 0;
        if (flip) v3.negate();
        const quad = flip ? [A, C, B, A, D, C] : [A, B, C, A, C, D];
        for (const p of quad) {
          pos.push(...p);
          if (style === 'log') {
            // tronco redondo: normal radial
            const top = p === A || p === B ? [o0, h0] : [o1, h1];
            const n = e2.set(r.nx * (top[0] - 0.5) * 1.8, (top[1] - prof[0][1]) / 0.205, r.nz * (top[0] - 0.5) * 1.8).normalize();
            nor.push(n.x, n.y, n.z);
          } else nor.push(v3.x, v3.y, v3.z);
          const along = p === A || p === D ? 0 : len;
          uv.push(along, p[1]);
        }
      }
      // tapas en las puntas
      for (const end of [0, 1] as const) {
        const nx = ((end ? 1 : -1) * (r.bx - r.ax)) / len;
        const nz = ((end ? 1 : -1) * (r.bz - r.az)) / len;
        for (let i = 1; i < prof.length - 1; i++) {
          const tri = [at(...prof[0], end), at(...prof[i], end), at(...prof[i + 1], end)];
          e1.set(tri[1][0] - tri[0][0], tri[1][1] - tri[0][1], tri[1][2] - tri[0][2]);
          e2.set(tri[2][0] - tri[0][0], tri[2][1] - tri[0][1], tri[2][2] - tri[0][2]);
          v3.crossVectors(e1, e2);
          if (v3.x * nx + v3.z * nz < 0) tri.reverse();
          for (const p of tri) {
            pos.push(...p);
            nor.push(nx, 0, nz);
            uv.push(0, p[1]);
          }
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * Faldones de la meseta con relieve de roca: se subdividen y se empujan hacia afuera con ruido,
 * cada vez más abajo (arriba queda al ras de la baranda) y se abren al llegar al suelo.
 */
export function rockSkirt(m: MeshData, top: number, ground: number, detail: number, jag = 0.55): THREE.BufferGeometry | null {
  const quads = m.positions.length / 12;
  if (!m.indices.length) return null;
  const P = m.positions;
  const key = (x: number, z: number) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  const normals = new Map<string, [number, number]>();
  const info: { ax: number; az: number; bx: number; bz: number; ta: number; tb: number; nx: number; nz: number }[] = [];
  for (let q = 0; q < quads; q++) {
    const o = q * 12;
    // orden de pushQuad: abajo A, abajo B, arriba B, arriba A
    const [ax, , az, bx, , bz, , tb] = [P[o], P[o + 1], P[o + 2], P[o + 3], P[o + 4], P[o + 5], P[o + 6], P[o + 7]];
    const ta = P[o + 10];
    const nx = -(bz - az);
    const nz = bx - ax;
    info.push({ ax, az, bx, bz, ta, tb, nx, nz });
    for (const k of [key(ax, az), key(bx, bz)]) {
      const s = normals.get(k) ?? [0, 0];
      s[0] += nx;
      s[1] += nz;
      normals.set(k, s);
    }
  }
  const unit = (s: [number, number]): [number, number] => {
    const l = Math.hypot(s[0], s[1]);
    return l < 1e-3 ? [0, 0] : [s[0] / Math.max(1, l), s[1] / Math.max(1, l)];
  };
  const pos: number[] = [];
  const idx: number[] = [];
  const nU = Math.max(1, detail);
  const H = top - ground;
  const nV = Math.max(2, Math.round(H * (0.6 + detail * 0.7)));
  for (const s of info) {
    const na = unit(normals.get(key(s.ax, s.az))!);
    const nb = unit(normals.get(key(s.bx, s.bz))!);
    const base = pos.length / 3;
    for (let j = 0; j <= nV; j++)
      for (let i = 0; i <= nU; i++) {
        const u = i / nU;
        const x = s.ax + (s.bx - s.ax) * u;
        const z = s.az + (s.bz - s.az) * u;
        const yT = s.ta + (s.tb - s.ta) * u;
        const y = yT + (ground - 0.35 - yT) * (j / nV) ** 1.15;
        const depth = yT - y;
        const n: [number, number] = i === 0 ? na : i === nU ? nb : [s.nx, s.nz];
        const k = Math.min(1, depth / 1.1) ** 1.3;
        const rock = fbm2(x * 0.55 + y * 0.31, z * 0.55 + y * 0.83, 3) * 1.25 - 0.18;
        const foot = Math.max(0, 1 - (y - ground) / Math.min(1.8, H * 0.5)) ** 1.6;
        const d = k * (rock * jag * 1.6 + foot * 0.55);
        pos.push(x + n[0] * d, y - k * 0.12 * rock, z + n[1] * d);
        if (i < nU && j < nV) {
          const a = base + j * (nU + 1) + i;
          const b = a + nU + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
  }
  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  raw.setIndex(idx);
  const g = mergeVertices(raw, 1e-3);
  g.computeVertexNormals();
  return g;
}

/** Quad que sigue las alturas de una celda (para calcomanías: boost, salto, portal...). */
export function cellDecalGeometry(cells: Cell[], lift = 0.012, rotateUv?: (c: Cell) => number, inset = 0.06): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const c of cells) {
    const [nw, ne, se, sw] = c.corners;
    const i0 = pos.length / 3;
    const x0 = c.x + inset, x1 = c.x + 1 - inset, z0 = c.z + inset, z1 = c.z + 1 - inset;
    const h = (fx: number, fz: number) => {
      const top = nw + (ne - nw) * fx;
      const bot = sw + (se - sw) * fx;
      return top + (bot - top) * fz + lift;
    };
    pos.push(x0, h(inset, 1 - inset), z1, x1, h(1 - inset, 1 - inset), z1, x1, h(1 - inset, inset), z0, x0, h(inset, inset), z0);
    // uv base: v hacia el norte (-z)
    let uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const turns = rotateUv ? rotateUv(c) : 0;
    for (let t = 0; t < turns; t++) uvs = [uvs[3], uvs[0], uvs[1], uvs[2]];
    for (const [u, v] of uvs) uv.push(u, v);
    idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Cantidad de cuartos de vuelta para orientar una textura que apunta al norte hacia `dir`. */
export function dirTurns(dir: 'N' | 'E' | 'S' | 'W'): number {
  return { N: 0, E: 3, S: 2, W: 1 }[dir];
}

/** Roca irregular: esfera deformada con ruido, base chata apoyada en el piso. */
export function rockGeometry(seed: number, detail: number): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, detail);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const g = mergeVertices(base);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm2(v.x * 1.6 + v.y * 1.1 + seed * 7.3, v.z * 1.6 - v.y * 0.9 + seed * 3.1, 4);
    // facetas grandes: se aplana hacia unas pocas direcciones, como piedra partida
    const facet = Math.max(Math.abs(v.x), Math.abs(v.z), Math.abs(v.y) * 1.1);
    v.multiplyScalar((0.78 + n * 0.5) * (1 / (0.55 + facet * 0.5)) * 0.95);
    if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.3;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Piedra redonda para rodar o colgar: esfera apenas despareja, radio ~1. */
export function boulderGeometry(seed: number, detail: number): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, detail);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const g = mergeVertices(base);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = fbm2(v.x * 2.1 + v.y * 1.7 + seed * 5.1, v.z * 2.1 - v.y * 1.3 + seed * 2.9, 4);
    const chip = Math.max(0, fbm2(v.x * 1.3 - v.y + seed, v.z * 1.3 + v.y * 0.8, 2) - 0.6);
    v.multiplyScalar(0.93 + a * 0.14 - chip * 0.35);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
