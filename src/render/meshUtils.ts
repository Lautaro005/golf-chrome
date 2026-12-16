import * as THREE from 'three';
import type { MeshData, RailSeg } from '../game/levels/geometry';
import { railPrism } from '../game/levels/geometry';
import type { Cell } from '../game/levels/layout';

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

/** Todas las barandas en una sola geometría (caras planas). */
export function railsGeometry(rails: RailSeg[], uScale = 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const faces = [
    [1, 3, 7, 5], // arriba
    [0, 1, 5, 4], // interior
    [2, 6, 7, 3], // exterior
    [0, 4, 6, 2], // abajo
    [0, 2, 3, 1], // punta A
    [4, 5, 7, 6], // punta B
  ];
  for (const r of rails) {
    const p = railPrism(r);
    const v = (i: number) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    const len = Math.hypot(r.bx - r.ax, r.bz - r.az);
    for (const f of faces) {
      const [a, b, c, d] = f.map(v);
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      const L = len * uScale;
      uv.push(0, 0, L, 0, L, 1, 0, 0, L, 1, 0, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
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
