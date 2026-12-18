// Grafo de celdas transitables para validar niveles (S → H), orientar la cámara inicial y
// guiar a los bots del menú / al solver. Es una aproximación: no simula física.

import { GRID } from '../constants';
import { DIR_VEC, getCell, type Cell, type HoleLayout } from './layout';

const SIDES: [number, number, 'N' | 'E' | 'S' | 'W'][] = [
  [0, -1, 'N'],
  [1, 0, 'E'],
  [0, 1, 'S'],
  [-1, 0, 'W'],
];

/** Alturas [a, b] del borde de la celda hacia `side` (orden fijo por eje). */
function edgeHeights(c: Cell, side: 'N' | 'E' | 'S' | 'W'): [number, number] {
  const [nw, ne, se, sw] = c.corners;
  switch (side) {
    case 'N': return [nw, ne];
    case 'S': return [sw, se];
    case 'E': return [ne, se];
    case 'W': return [nw, sw];
  }
}
const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' } as const;

export function isWalkable(c: Cell | undefined): c is Cell {
  return !!c && c.kind === 'solid' && c.surface !== 'wall' && c.surface !== 'water';
}

/** Vecinos alcanzables rodando desde `c` (bajar sí, subir un escalón no). */
export function neighbors(layout: HoleLayout, c: Cell): Cell[] {
  const out: Cell[] = [];
  for (const [dx, dz, side] of SIDES) {
    const n = getCell(layout, c.x + dx, c.z + dz);
    if (!isWalkable(n)) continue;
    const [a0, a1] = edgeHeights(c, side);
    const [b0, b1] = edgeHeights(n, OPP[side]);
    if (b0 <= a0 + 0.05 && b1 <= a1 + 0.05) out.push(n);
  }
  // portales
  if (c.portal === 'P' || c.portal === 'Q') {
    const out2 = layout.cells.filter((x) => x.portal === c.portal!.toLowerCase());
    out.push(...out2);
  }
  // cañones, toboganes y géiseres que lanzan a otro lado
  const here = c.z * layout.w + c.x;
  for (const l of layout.links) if (l.from.includes(here)) out.push(layout.cells[l.to]);
  // salto: alcanza la primera celda transitable en cada dirección (hasta 7 celdas)
  if (c.surface === 'jump') {
    const base = Math.max(...c.corners);
    for (const [dx, dz] of Object.values(DIR_VEC)) {
      for (let k = 2; k <= 7; k++) {
        const n = getCell(layout, c.x + dx * k, c.z + dz * k);
        if (isWalkable(n) && Math.max(...n.corners) <= base + 2 * GRID.levelH + 0.6) {
          out.push(n);
          break;
        }
        if (n && n.surface === 'wall' && Math.max(...n.corners) > base + 2.2) break;
      }
    }
  }
  // boost: también puede saltar huecos de 1-3 celdas en su dirección
  if (c.surface === 'boost' && c.boostDir) {
    const [dx, dz] = DIR_VEC[c.boostDir];
    const base = Math.max(...c.corners);
    for (let k = 2; k <= 4; k++) {
      const n = getCell(layout, c.x + dx * k, c.z + dz * k);
      if (isWalkable(n) && Math.max(...n.corners) <= base + 0.05) {
        out.push(n);
        break;
      }
    }
  }
  return out;
}

const idx = (l: HoleLayout, c: Cell) => c.z * l.w + c.x;

/** BFS desde la celda de salida. Devuelve distancias (en pasos) o -1. */
export function bfsFrom(layout: HoleLayout, start: Cell): Int32Array {
  const dist = new Int32Array(layout.cells.length).fill(-1);
  const q: Cell[] = [start];
  dist[idx(layout, start)] = 0;
  while (q.length) {
    const c = q.shift()!;
    const d = dist[idx(layout, c)];
    for (const n of neighbors(layout, c)) {
      const i = idx(layout, n);
      if (dist[i] < 0) {
        dist[i] = d + 1;
        q.push(n);
      }
    }
  }
  return dist;
}

/** Distancia (pasos) desde cada celda hasta el hoyo, siguiendo el grafo al revés. */
export function distanceToCup(layout: HoleLayout): Int32Array {
  const n = layout.cells.length;
  const rev: number[][] = Array.from({ length: n }, () => []);
  for (const c of layout.cells) {
    if (!isWalkable(c)) continue;
    for (const nb of neighbors(layout, c)) rev[idx(layout, nb)].push(idx(layout, c));
  }
  const dist = new Int32Array(n).fill(-1);
  const cup = getCell(layout, Math.floor(layout.cup.x), Math.floor(layout.cup.z));
  if (!cup) return dist;
  const q = [idx(layout, cup)];
  dist[q[0]] = 0;
  while (q.length) {
    const i = q.shift()!;
    for (const j of rev[i]) {
      if (dist[j] < 0) {
        dist[j] = dist[i] + 1;
        q.push(j);
      }
    }
  }
  return dist;
}

/** Camino más corto (celdas) de S a H, o null si no hay. */
export function shortestPath(layout: HoleLayout): Cell[] | null {
  const s = getCell(layout, Math.floor(layout.start.x), Math.floor(layout.start.z));
  const h = getCell(layout, Math.floor(layout.cup.x), Math.floor(layout.cup.z));
  if (!s || !h) return null;
  const prev = new Int32Array(layout.cells.length).fill(-1);
  const seen = new Uint8Array(layout.cells.length);
  const q: Cell[] = [s];
  seen[idx(layout, s)] = 1;
  while (q.length) {
    const c = q.shift()!;
    if (c === h) break;
    for (const n of neighbors(layout, c)) {
      const i = idx(layout, n);
      if (!seen[i]) {
        seen[i] = 1;
        prev[i] = idx(layout, c);
        q.push(n);
      }
    }
  }
  if (!seen[idx(layout, h)]) return null;
  const path: Cell[] = [];
  let i = idx(layout, h);
  while (i >= 0) {
    path.unshift(layout.cells[i]);
    i = prev[i];
  }
  return path;
}

/** Dirección inicial "lógica" para mirar desde la salida (hacia unas celdas adelante en el camino). */
export function initialAim(layout: HoleLayout): { dx: number; dz: number } {
  const path = shortestPath(layout);
  const target = path && path.length > 1 ? path[Math.min(path.length - 1, 4)] : null;
  const tx = target ? target.x + 0.5 : layout.cup.x;
  const tz = target ? target.z + 0.5 : layout.cup.z;
  const dx = tx - layout.start.x;
  const dz = tz - layout.start.z;
  const len = Math.hypot(dx, dz) || 1;
  return { dx: dx / len, dz: dz / len };
}
