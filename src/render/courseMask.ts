// Mapa horneado de la cancha (8 texeles por celda), para todas las calidades:
//   R = sombra ambiental: rincones contra paredes, barandas, escalones, hongos y postes
//   G = distancia (0–1 unidad) al borde que da al vacío
//   B = distancia (0–1 unidad) a otra superficie (borde del agua, del búnker, del hielo)

import * as THREE from 'three';
import { GRID } from '../game/constants';
import { getCell, type Cell, type HoleLayout } from '../game/levels/layout';

export interface CourseMask {
  texture: THREE.DataTexture;
  /** (x0, z0, 1/ancho, 1/fondo) para pasar de mundo a UV. */
  rect: THREE.Vector4;
}

const RES = 8;
const SOFT = new Set(['cup', 'tee', 'boost', 'jump', 'portal', 'force']);
/** Las celdas especiales se dibujan como el pasto que las rodea. */
const family = (c: Cell) => (SOFT.has(c.surface) ? 'grass' : c.surface);

/** Altura del piso de una celda en (fx, fz) ∈ [0,1]². */
const height = (c: Cell, fx: number, fz: number) => {
  const [nw, ne, se, sw] = c.corners;
  const a = nw + (ne - nw) * fx;
  const b = sw + (se - sw) * fx;
  return a + (b - a) * fz;
};

export function buildCourseMask(layout: HoleLayout): CourseMask {
  const W = layout.w * RES;
  const D = layout.d * RES;
  const data = new Uint8Array(W * D * 4).fill(255);
  const round = [...layout.bumpers.map((b) => ({ x: b.x, z: b.z, r: b.r })), ...layout.posts.map((p) => ({ x: p.x, z: p.z, r: p.r }))];
  for (const c of layout.cells) {
    if (c.kind !== 'solid') continue;
    const around: { c: Cell | null; dx: number; dz: number }[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dz) around.push({ c: getCell(layout, c.x + dx, c.z + dz) ?? null, dx, dz });
    const near = round.filter((p) => Math.hypot(p.x - c.x - 0.5, p.z - c.z - 0.5) < p.r + 1.4);
    const me = family(c);
    for (let j = 0; j < RES; j++)
      for (let i = 0; i < RES; i++) {
        const fx = (i + 0.5) / RES;
        const fz = (j + 0.5) / RES;
        const y = height(c, fx, fz);
        let ao = 1;
        let edge = 1;
        let other = 1;
        for (const n of around) {
          // punto más cercano de la celda vecina
          const qx = n.dx === 0 ? 0 : n.dx > 0 ? 1 - fx : fx;
          const qz = n.dz === 0 ? 0 : n.dz > 0 ? 1 - fz : fz;
          const d = Math.hypot(qx, qz);
          const solid = n.c && n.c.kind === 'solid';
          const open = n.c?.kind === 'drop'; // '_': sin baranda
          if (!solid) edge = Math.min(edge, d);
          if (!solid || family(n.c!) !== me) other = Math.min(other, d);
          if (c.surface === 'wall') continue;
          let h = 0;
          if (solid) {
            const nfx = n.dx === 0 ? fx : n.dx > 0 ? 0 : 1;
            const nfz = n.dz === 0 ? fz : n.dz > 0 ? 0 : 1;
            h = height(n.c!, nfx, nfz) - y;
          } else if (!open) h = c.surface === 'water' ? GRID.waterDepth : GRID.railH;
          if (h > 0.06) ao *= 1 - Math.min(0.62, 0.3 + h * 0.35) * Math.exp(-d / (0.1 + Math.min(0.5, h * 0.28)));
        }
        for (const p of near) {
          const d = Math.max(0, Math.hypot(p.x - c.x - fx, p.z - c.z - fz) - p.r);
          ao *= 1 - 0.6 * Math.exp(-d / 0.2);
        }
        const k = ((c.z * RES + j) * W + c.x * RES + i) * 4;
        data[k] = Math.round(255 * ao);
        data[k + 1] = Math.round(255 * Math.min(1, edge));
        data[k + 2] = Math.round(255 * Math.min(1, other));
      }
  }
  const texture = new THREE.DataTexture(data, W, D, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, rect: new THREE.Vector4(0, 0, 1 / layout.w, 1 / layout.d) };
}
