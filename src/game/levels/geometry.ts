// Geometría del hoyo (arrays planos). La usan la física (trimesh/convex hulls) y el render
// (BufferGeometry). Mantenerla sin dependencias externas para poder testearla en Node.

import { GRID } from '../constants';
import { getCell, type Cell, type HoleLayout, type Surface } from './layout';

export interface MeshData {
  positions: number[];
  indices: number[];
  uvs: number[];
  /** Atributo por vértice: tono 0..1 (para variar el color, ej. franjas de pasto). */
  shade: number[];
}

export interface RailSeg {
  /** Extremos sobre el borde de la celda (x, z) y altura del piso en cada extremo. */
  ax: number; az: number; ay: number;
  bx: number; bz: number; by: number;
  /** Normal hacia afuera (en XZ). */
  nx: number; nz: number;
}

export interface HoleGeometry {
  /** Caras superiores por superficie (render). */
  tops: Partial<Record<Surface, MeshData>>;
  /** Caras verticales entre celdas de distinta altura (física + render). */
  cliffs: MeshData;
  /** Caras verticales cuyo lado alto es una pared '#'. */
  wallSides: MeshData;
  /** Faldón hasta el fondo de la isla (solo render). */
  skirts: MeshData;
  /** Tapa inferior de la isla (solo render). */
  bottom: MeshData;
  rails: RailSeg[];
  /** Postes en las puntas de las barandas (solo render): x, y, z. */
  railPosts: [number, number, number][];
  bottomY: number;
}

const emptyMesh = (): MeshData => ({ positions: [], indices: [], uvs: [], shade: [] });

function pushQuad(
  m: MeshData,
  p: [number, number, number][],
  uv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]],
  shade = 0,
) {
  // p en orden antihorario visto desde el lado de la normal.
  const base = m.positions.length / 3;
  for (let i = 0; i < 4; i++) {
    m.positions.push(p[i][0], p[i][1], p[i][2]);
    m.uvs.push(uv[i][0], uv[i][1]);
    m.shade.push(shade);
  }
  m.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function pushTri(m: MeshData, p: [number, number, number][], shade = 0) {
  const base = m.positions.length / 3;
  for (let i = 0; i < 3; i++) {
    m.positions.push(p[i][0], p[i][1], p[i][2]);
    m.uvs.push(i === 1 ? 1 : 0, i === 2 ? 1 : 0);
    m.shade.push(shade);
  }
  m.indices.push(base, base + 1, base + 2);
}

/** Alturas de los dos extremos del borde `side` de una celda, en orden (a → b) antihorario visto desde afuera. */
type Side = 'N' | 'E' | 'S' | 'W';
function edgeOf(c: Cell, side: Side): { a: [number, number, number]; b: [number, number, number]; nx: number; nz: number } {
  const [nw, ne, se, sw] = c.corners;
  const x = c.x;
  const z = c.z;
  switch (side) {
    case 'N': return { a: [x + 1, ne, z], b: [x, nw, z], nx: 0, nz: -1 };
    case 'E': return { a: [x + 1, se, z + 1], b: [x + 1, ne, z], nx: 1, nz: 0 };
    case 'S': return { a: [x, sw, z + 1], b: [x + 1, se, z + 1], nx: 0, nz: 1 };
    case 'W': return { a: [x, nw, z], b: [x, sw, z + 1], nx: -1, nz: 0 };
  }
}

const NEIGH: Record<Side, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const OPP: Record<Side, Side> = { N: 'S', S: 'N', E: 'W', W: 'E' };

/** Cara vertical entre la arista alta (top a→b) y la baja (bottom a→b), mirando hacia afuera. */
function pushWallFace(
  m: MeshData,
  topA: [number, number, number],
  topB: [number, number, number],
  botAy: number,
  botBy: number,
) {
  const dA = topA[1] - botAy;
  const dB = topB[1] - botBy;
  const len = Math.hypot(topB[0] - topA[0], topB[2] - topA[2]);
  if (dA <= 1e-4 && dB <= 1e-4) return;
  if (dA > 1e-4 && dB > 1e-4) {
    pushQuad(
      m,
      [
        [topA[0], botAy, topA[2]],
        [topB[0], botBy, topB[2]],
        [topB[0], topB[1], topB[2]],
        [topA[0], topA[1], topA[2]],
      ],
      [[0, 0], [len, 0], [len, dB], [0, dA]],
    );
    return;
  }
  if (dA > 1e-4) {
    // solo el extremo A está por encima: triángulo
    pushTri(m, [[topA[0], botAy, topA[2]], [topB[0], topB[1], topB[2]], [topA[0], topA[1], topA[2]]]);
  } else {
    pushTri(m, [[topA[0], botAy, topA[2]], [topB[0], botBy, topB[2]], [topB[0], topB[1], topB[2]]]);
  }
}

export function buildGeometry(layout: HoleLayout): HoleGeometry {
  const geo: HoleGeometry = {
    tops: {},
    cliffs: emptyMesh(),
    wallSides: emptyMesh(),
    skirts: emptyMesh(),
    bottom: emptyMesh(),
    rails: [],
    railPosts: [],
    bottomY: layout.minY - 1.6,
  };
  const bottomY = geo.bottomY;

  for (const c of layout.cells) {
    if (c.kind !== 'solid') continue;
    const [nw, ne, se, sw] = c.corners;
    const quad: [number, number, number][] = [
      [c.x, sw, c.z + 1],
      [c.x + 1, se, c.z + 1],
      [c.x + 1, ne, c.z],
      [c.x, nw, c.z],
    ];
    // franjas de "pasto cortado" cada 2 columnas + leve ruido determinista
    const stripe = (Math.floor(c.x / 2) + Math.floor(c.z / 2)) % 2;
    const noise = ((c.x * 73856093) ^ (c.z * 19349663)) % 100 / 100;
    const shade = stripe * 0.6 + Math.abs(noise) * 0.4;
    const top = (geo.tops[c.surface] ??= emptyMesh());
    pushQuad(top, quad, [[0, 0], [1, 0], [1, 1], [0, 1]], shade);
    // tapa inferior de la isla
    pushQuad(geo.bottom, [
      [c.x, bottomY, c.z],
      [c.x + 1, bottomY, c.z],
      [c.x + 1, bottomY, c.z + 1],
      [c.x, bottomY, c.z + 1],
    ]);
  }

  // Caras verticales: recorremos cada celda y sus 4 lados.
  for (const c of layout.cells) {
    if (c.kind !== 'solid') continue;
    for (const side of ['N', 'E', 'S', 'W'] as Side[]) {
      const [dx, dz] = NEIGH[side];
      const n = getCell(layout, c.x + dx, c.z + dz);
      const e = edgeOf(c, side);
      if (!n || n.kind !== 'solid') {
        // borde con el vacío: faldón hasta el fondo
        pushWallFace(c.surface === 'wall' ? geo.wallSides : geo.skirts, e.a, e.b, bottomY, bottomY);
        if (c.surface === 'wall') {
          // los laterales de una pared sobre el vacío también son colisionables
          pushWallFace(geo.cliffs, e.a, e.b, Math.min(e.a[1], e.b[1]) - GRID.wallH - 0.3, Math.min(e.a[1], e.b[1]) - GRID.wallH - 0.3);
        }
        if ((!n || n.kind === 'void') && c.surface !== 'wall' && c.surface !== 'water') {
          geo.rails.push({ ax: e.a[0], az: e.a[2], ay: e.a[1], bx: e.b[0], bz: e.b[2], by: e.b[1], nx: e.nx, nz: e.nz });
        }
        continue;
      }
      // vecino sólido: alturas del lado compartido vistas desde el vecino
      const ne_ = edgeOf(n, OPP[side]);
      // ne_.a coincide con e.b y ne_.b con e.a (recorridos opuestos)
      const botAy = ne_.b[1];
      const botBy = ne_.a[1];
      const target = c.surface === 'wall' ? geo.wallSides : geo.cliffs;
      pushWallFace(target, e.a, e.b, botAy, botBy);
      if (c.surface === 'wall') pushWallFace(geo.cliffs, e.a, e.b, botAy, botBy);
    }
  }

  // Barandas: unir segmentos colineales con pendiente constante.
  geo.rails = mergeRails(geo.rails);
  for (const r of geo.rails) {
    geo.railPosts.push([r.ax + r.nx * GRID.railT * 0.5, r.ay, r.az + r.nz * GRID.railT * 0.5]);
    geo.railPosts.push([r.bx + r.nx * GRID.railT * 0.5, r.by, r.bz + r.nz * GRID.railT * 0.5]);
  }
  return geo;
}

function mergeRails(rails: RailSeg[]): RailSeg[] {
  // Agrupar por línea (normal + coordenada constante) y ordenar.
  const groups = new Map<string, RailSeg[]>();
  for (const r of rails) {
    const horizontal = r.nz !== 0; // bordes N/S corren en X
    const key = `${r.nx},${r.nz},${horizontal ? r.az : r.ax}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(r);
  }
  const out: RailSeg[] = [];
  for (const list of groups.values()) {
    const horizontal = list[0].nz !== 0;
    // normalizar cada segmento para que vaya de menor a mayor coordenada
    const norm = list.map((r) => {
      const ka = horizontal ? r.ax : r.az;
      const kb = horizontal ? r.bx : r.bz;
      return ka <= kb
        ? { k0: ka, k1: kb, y0: r.ay, y1: r.by, r }
        : { k0: kb, k1: ka, y0: r.by, y1: r.ay, r };
    });
    norm.sort((p, q) => p.k0 - q.k0);
    let cur = { ...norm[0] };
    const flush = () => {
      const r = cur.r;
      const fixed = horizontal ? r.az : r.ax;
      out.push(
        horizontal
          ? { ax: cur.k0, az: fixed, ay: cur.y0, bx: cur.k1, bz: fixed, by: cur.y1, nx: r.nx, nz: r.nz }
          : { ax: fixed, az: cur.k0, ay: cur.y0, bx: fixed, bz: cur.k1, by: cur.y1, nx: r.nx, nz: r.nz },
      );
    };
    for (let i = 1; i < norm.length; i++) {
      const s = norm[i];
      const contiguous = Math.abs(s.k0 - cur.k1) < 1e-6 && Math.abs(s.y0 - cur.y1) < 1e-6;
      const slopeCur = (cur.y1 - cur.y0) / (cur.k1 - cur.k0);
      const slopeS = (s.y1 - s.y0) / (s.k1 - s.k0);
      if (contiguous && Math.abs(slopeCur - slopeS) < 1e-6) {
        cur.k1 = s.k1;
        cur.y1 = s.y1;
      } else {
        flush();
        cur = { ...s };
      }
    }
    flush();
  }
  return out;
}

/** 8 puntos del prisma de una baranda (para convexHull y render). */
export function railPrism(r: RailSeg): number[] {
  const t = GRID.railT;
  const h = GRID.railH;
  const ox = r.nx * t;
  const oz = r.nz * t;
  const pts: number[] = [];
  for (const [x, y, z] of [
    [r.ax, r.ay, r.az],
    [r.bx, r.by, r.bz],
  ] as [number, number, number][]) {
    pts.push(x, y - 0.35, z, x, y + h, z, x + ox, y - 0.35, z + oz, x + ox, y + h, z + oz);
  }
  return pts;
}
