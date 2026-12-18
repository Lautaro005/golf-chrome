// Parser: HoleDef (ASCII) → HoleLayout (celdas con alturas por esquina + entidades).
// No depende de three.js ni de Rapier: lo usan la física (host), el render y los tests.

import { GRID, PHYS } from '../constants';
import {
  flumeCurve, type BombsDef, type BoulderDef, type CannonDef, type ColumnDef, type FlumeDef, type GeyserDef, type P3, type PendulumDef, type Pulse, type TurntableDef,
} from './obstacles';
import type { Dir, EntityDef, HoleDef } from './types';

export type CellKind = 'void' | 'drop' | 'solid';
export type Surface =
  | 'grass' | 'tee' | 'cup' | 'sand' | 'ice' | 'water' | 'wall'
  | 'boost' | 'jump' | 'portal' | 'force';

export interface Cell {
  x: number;
  z: number;
  ch: string;
  kind: CellKind;
  surface: Surface;
  /** Alturas (y) en las esquinas: [nw, ne, se, sw]. nw = (x, z), ne = (x+1, z), se = (x+1, z+1), sw = (x, z+1). */
  corners: [number, number, number, number];
  boostDir?: Dir;
  portal?: 'P' | 'p' | 'Q' | 'q';
  marker?: string;
  /** Índice de zona de fuerza (entities.force) si aplica. */
  force?: number;
}

export interface Vec3 { x: number; y: number; z: number }

export interface SpinnerDef { x: number; z: number; y: number; length: number; speed: number; arms: number; phase: number }
export interface SliderDef { ax: number; az: number; bx: number; bz: number; y: number; size: [number, number, number]; period: number; phase: number }
export interface RoundDef { x: number; z: number; y: number; r: number }
export interface PortalLink { from: { x: number; z: number; y: number }; to: { x: number; z: number; y: number }; exit?: Dir; key: 'P' | 'Q' }
export interface ForceZone { dir: Dir; strength: number; pulse?: Pulse }
/** Atajo del grafo: de estas celdas se llega volando o deslizando a `to`. */
export interface Link { from: number[]; to: number }

export interface HoleLayout {
  def: HoleDef;
  w: number;
  d: number;
  cells: Cell[];
  start: Vec3;
  cup: Vec3;
  bumpers: RoundDef[];
  posts: RoundDef[];
  portals: PortalLink[];
  spinners: SpinnerDef[];
  sliders: SliderDef[];
  forces: ForceZone[];
  geysers: GeyserDef[];
  pendulums: PendulumDef[];
  boulders: BoulderDef[];
  /** Cuevas de las rocas (macizas). */
  caves: RoundDef[];
  cannons: CannonDef[];
  flumes: FlumeDef[];
  columns: ColumnDef[];
  turntables: TurntableDef[];
  bombs: BombsDef[];
  links: Link[];
  minY: number;
  maxY: number;
  warnings: string[];
}

export const DIR_VEC: Record<Dir, [number, number]> = {
  N: [0, -1],
  E: [1, 0],
  S: [0, 1],
  W: [-1, 0],
};

const BOOST_CHARS: Record<string, Dir> = { '^': 'N', '>': 'E', v: 'S', '<': 'W' };
const RESERVED_UPPER = new Set(['H', 'J', 'P', 'Q', 'S']);

export function isMarkerChar(ch: string): boolean {
  return ch.length === 1 && ch >= 'A' && ch <= 'Z' && !RESERVED_UPPER.has(ch);
}

function levelValue(ch: string | undefined): number | null {
  if (ch === undefined) return null;
  if (ch >= '0' && ch <= '9') return (ch.charCodeAt(0) - 48) * GRID.levelH;
  if (ch >= 'a' && ch <= 'f') return (ch.charCodeAt(0) - 87) * GRID.levelH;
  return null;
}

export function cellIndex(layout: { w: number }, x: number, z: number): number {
  return z * layout.w + x;
}

export function getCell(layout: HoleLayout, x: number, z: number): Cell | undefined {
  if (x < 0 || z < 0 || x >= layout.w || z >= layout.d) return undefined;
  return layout.cells[z * layout.w + x];
}

/** Altura del piso (bilineal) en (x, z), o null si no hay piso sólido. */
export function groundY(layout: HoleLayout, x: number, z: number): number | null {
  const cx = Math.floor(x);
  const cz = Math.floor(z);
  const c = getCell(layout, cx, cz);
  if (!c || c.kind !== 'solid') return null;
  const fx = x - cx;
  const fz = z - cz;
  const [nw, ne, se, sw] = c.corners;
  const top = nw + (ne - nw) * fx;
  const bot = sw + (se - sw) * fx;
  return top + (bot - top) * fz;
}

export function surfaceAt(layout: HoleLayout, x: number, z: number): Cell | undefined {
  const c = getCell(layout, Math.floor(x), Math.floor(z));
  return c && c.kind === 'solid' ? c : undefined;
}

function centroidOf(cells: Cell[]): { x: number; z: number } {
  let sx = 0;
  let sz = 0;
  for (const c of cells) {
    sx += c.x + 0.5;
    sz += c.z + 0.5;
  }
  return { x: sx / cells.length, z: sz / cells.length };
}

export function parseHole(def: HoleDef): HoleLayout {
  const warnings: string[] = [];
  const d = def.tiles.length;
  const w = Math.max(...def.tiles.map((r) => r.length));
  const heights = def.heights ?? [];
  if (def.heights && def.heights.length !== d) warnings.push(`heights tiene ${def.heights.length} filas y tiles ${d}`);

  const hch = (x: number, z: number): string | undefined => {
    const row = heights[z];
    if (row === undefined) return '0';
    const ch = row[x];
    return ch === undefined || ch === ' ' || ch === '.' ? '0' : ch;
  };

  // Nivel base "plano" de una celda (para rampas, toma los vecinos de los extremos).
  const flatLevel = (x: number, z: number): number | null => levelValue(hch(x, z));

  const cells: Cell[] = [];
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const ch = def.tiles[z][x] ?? ' ';
      let kind: CellKind = 'solid';
      let surface: Surface = 'grass';
      const cell: Cell = { x, z, ch, kind, surface, corners: [0, 0, 0, 0] };
      switch (ch) {
        case ' ': kind = 'void'; break;
        case '_': kind = 'drop'; break;
        case 'S': surface = 'tee'; break;
        case 'H': surface = 'cup'; break;
        case ':': surface = 'sand'; break;
        case '=': surface = 'ice'; break;
        case '~': surface = 'water'; break;
        case '#': surface = 'wall'; break;
        case 'J': surface = 'jump'; break;
        case 'P': case 'p': case 'Q': case 'q':
          surface = 'portal';
          cell.portal = ch;
          break;
        case '.': case '*': case 'o': break;
        default:
          if (BOOST_CHARS[ch]) {
            surface = 'boost';
            cell.boostDir = BOOST_CHARS[ch];
          } else if (isMarkerChar(ch)) {
            cell.marker = ch;
          } else {
            warnings.push(`carácter desconocido '${ch}' en (${x},${z}); se usa piso`);
          }
      }
      cell.kind = kind;
      cell.surface = surface;
      cells.push(cell);
    }
  }

  // Un obstáculo (molino, bloque, hongo, poste) en medio del hielo o de la arena toma esa
  // superficie: si no, queda un cuadrado de pasto debajo.
  const obstacle = (c: Cell) => !!c.marker || c.ch === '*' || c.ch === 'o';
  for (const c of cells) {
    if (!obstacle(c)) continue;
    const around = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dz]) => cells[(c.z + dz) * w + (c.x + dx)])
      .filter((n) => n && n.x - c.x <= 1 && c.x - n.x <= 1 && n.kind === 'solid' && !obstacle(n));
    const s0 = around[0]?.surface;
    if ((s0 === 'ice' || s0 === 'sand') && around.length >= 3 && around.every((n) => n.surface === s0)) c.surface = s0;
  }

  // --- alturas por esquina ---
  for (const c of cells) {
    if (c.kind !== 'solid') continue;
    const hc = hch(c.x, c.z);
    let nw: number, ne: number, se: number, sw: number;
    if (hc === '-') {
      let x0 = c.x;
      let x1 = c.x;
      while (hch(x0 - 1, c.z) === '-') x0--;
      while (hch(x1 + 1, c.z) === '-') x1++;
      let hl = flatLevel(x0 - 1, c.z);
      let hr = flatLevel(x1 + 1, c.z);
      if (hl === null && hr === null) { hl = 0; hr = 0; warnings.push(`rampa '-' sin extremos en (${c.x},${c.z})`); }
      if (hl === null) hl = hr!;
      if (hr === null) hr = hl;
      const L = x1 - x0 + 1;
      const west = hl + ((hr - hl) * (c.x - x0)) / L;
      const east = hl + ((hr - hl) * (c.x - x0 + 1)) / L;
      nw = sw = west;
      ne = se = east;
    } else if (hc === '|') {
      let z0 = c.z;
      let z1 = c.z;
      while (hch(c.x, z0 - 1) === '|') z0--;
      while (hch(c.x, z1 + 1) === '|') z1++;
      let hn = flatLevel(c.x, z0 - 1);
      let hs = flatLevel(c.x, z1 + 1);
      if (hn === null && hs === null) { hn = 0; hs = 0; warnings.push(`rampa '|' sin extremos en (${c.x},${c.z})`); }
      if (hn === null) hn = hs!;
      if (hs === null) hs = hn;
      const L = z1 - z0 + 1;
      const north = hn + ((hs - hn) * (c.z - z0)) / L;
      const south = hn + ((hs - hn) * (c.z - z0 + 1)) / L;
      nw = ne = north;
      sw = se = south;
    } else {
      const v = levelValue(hc);
      if (v === null) warnings.push(`altura desconocida '${hc}' en (${c.x},${c.z})`);
      nw = ne = se = sw = v ?? 0;
    }
    c.corners = [nw, ne, se, sw];
  }

  // --- mods de terreno (cuencos / lomas) sobre el piso "jugable" ---
  const markerCells = (m: string) => cells.filter((c) => c.marker === m || c.ch === m);
  for (const mod of def.mods ?? []) {
    const mc = markerCells(mod.at);
    if (!mc.length) { warnings.push(`mod sin marcador '${mod.at}'`); continue; }
    const ctr = centroidOf(mc);
    const sign = mod.type === 'bowl' ? -1 : 1;
    const off = (vx: number, vz: number) => {
      const dd = Math.hypot(vx - ctr.x, vz - ctr.z) / mod.radius;
      if (dd >= 1) return 0;
      const k = 1 - dd * dd;
      return sign * mod.depth * k * k;
    };
    for (const c of cells) {
      if (c.kind !== 'solid' || c.surface === 'wall' || c.surface === 'water') continue;
      const vs: [number, number][] = [[c.x, c.z], [c.x + 1, c.z], [c.x + 1, c.z + 1], [c.x, c.z + 1]];
      c.corners = c.corners.map((h, i) => h + off(vs[i][0], vs[i][1])) as Cell['corners'];
    }
  }

  // --- paredes y agua: desplazan las esquinas ---
  for (const c of cells) {
    if (c.kind !== 'solid') continue;
    if (c.surface === 'wall') c.corners = c.corners.map((h) => h + GRID.wallH) as Cell['corners'];
    if (c.surface === 'water') c.corners = c.corners.map((h) => h - GRID.waterDepth) as Cell['corners'];
  }

  const layout: HoleLayout = {
    def, w, d, cells,
    start: { x: 0, y: 0, z: 0 },
    cup: { x: 0, y: 0, z: 0 },
    bumpers: [], posts: [], portals: [], spinners: [], sliders: [], forces: [],
    geysers: [], pendulums: [], boulders: [], caves: [], cannons: [], flumes: [], columns: [], turntables: [], bombs: [], links: [],
    minY: Infinity, maxY: -Infinity,
    warnings,
  };

  for (const c of cells) {
    if (c.kind !== 'solid') continue;
    for (const h of c.corners) {
      layout.minY = Math.min(layout.minY, h);
      layout.maxY = Math.max(layout.maxY, h);
    }
  }
  if (!isFinite(layout.minY)) { layout.minY = 0; layout.maxY = 0; }

  const gy = (x: number, z: number) => groundY(layout, x, z) ?? 0;

  // tee y hoyo
  const tees = cells.filter((c) => c.ch === 'S');
  const cups = cells.filter((c) => c.ch === 'H');
  if (!tees.length) warnings.push('falta la salida S');
  if (cups.length !== 1) warnings.push(`debe haber exactamente un hoyo H (hay ${cups.length})`);
  if (tees.length) {
    const t = centroidOf(tees);
    layout.start = { x: t.x, z: t.z, y: gy(t.x, t.z) };
  }
  if (cups.length) {
    const h = centroidOf(cups);
    layout.cup = { x: h.x, z: h.z, y: gy(h.x, h.z) };
  }

  // ítems de un carácter
  for (const c of cells) {
    const cx = c.x + 0.5;
    const cz = c.z + 0.5;
    if (c.ch === '*') layout.bumpers.push({ x: cx, z: cz, y: gy(cx, cz), r: 0.32 });
    if (c.ch === 'o') layout.posts.push({ x: cx, z: cz, y: gy(cx, cz), r: 0.22 });
  }

  // portales
  for (const key of ['P', 'Q'] as const) {
    const ins = cells.filter((c) => c.portal === key);
    const outs = cells.filter((c) => c.portal === key.toLowerCase());
    if (!ins.length && !outs.length) continue;
    if (!ins.length || !outs.length) { warnings.push(`portal ${key} incompleto`); continue; }
    const out = centroidOf(outs);
    for (const i of ins) {
      const ix = i.x + 0.5;
      const iz = i.z + 0.5;
      layout.portals.push({
        key,
        from: { x: ix, z: iz, y: gy(ix, iz) },
        to: { x: out.x, z: out.z, y: gy(out.x, out.z) },
        exit: def.portalExit?.[key],
      });
    }
  }

  // entidades
  const spot = (m: string, what: string): (P3 & { cells: number[] }) | null => {
    const mc = markerCells(m);
    if (!mc.length) {
      warnings.push(`${what} sin marcador '${m}'`);
      return null;
    }
    const p = centroidOf(mc);
    return { x: p.x, z: p.z, y: gy(p.x, p.z), cells: mc.map((c) => c.z * w + c.x) };
  };
  const at = ({ x, y, z }: P3): P3 => ({ x, y, z });
  const link = (from: { cells: number[] }, to: P3) => layout.links.push({ from: from.cells, to: Math.floor(to.z) * w + Math.floor(to.x) });
  (def.entities ?? []).forEach((e: EntityDef) => {
    if (e.type === 'spinner') {
      const mc = markerCells(e.at);
      if (!mc.length) { warnings.push(`spinner sin marcador '${e.at}'`); return; }
      const p = centroidOf(mc);
      layout.spinners.push({ x: p.x, z: p.z, y: gy(p.x, p.z), length: e.length, speed: e.speed, arms: e.arms ?? 1, phase: e.phase ?? 0 });
    } else if (e.type === 'slider') {
      const a = markerCells(e.from);
      const b = markerCells(e.to);
      if (!a.length || !b.length) { warnings.push(`slider sin marcadores '${e.from}'/'${e.to}'`); return; }
      const pa = centroidOf(a);
      const pb = centroidOf(b);
      layout.sliders.push({ ax: pa.x, az: pa.z, bx: pb.x, bz: pb.z, y: Math.min(gy(pa.x, pa.z), gy(pb.x, pb.z)), size: e.size, period: e.period, phase: e.phase ?? 0 });
    } else if (e.type === 'force') {
      const mc = markerCells(e.cells);
      if (!mc.length) { warnings.push(`force sin marcador '${e.cells}'`); return; }
      const idx = layout.forces.length;
      layout.forces.push({ dir: e.dir, strength: e.strength, pulse: e.pulse && { phase: 0, ...e.pulse } });
      for (const c of mc) {
        c.force = idx;
        if (c.surface === 'grass' && !e.pulse) c.surface = 'force';
      }
    } else if (e.type === 'bumper') {
      const mc = markerCells(e.at);
      if (!mc.length) { warnings.push(`bumper sin marcador '${e.at}'`); return; }
      const p = centroidOf(mc);
      layout.bumpers.push({ x: p.x, z: p.z, y: gy(p.x, p.z), r: e.radius ?? 0.6 });
    } else if (e.type === 'geyser') {
      const p = spot(e.at, 'geyser');
      const to = e.to ? spot(e.to, 'geyser') : undefined;
      if (!p || to === null) return;
      layout.geysers.push({ ...at(p), r: e.radius ?? 0.85, period: e.period, phase: e.phase ?? 0, target: to && at(to), flight: e.flight ?? 1.5 });
      if (to) link(p, to);
    } else if (e.type === 'pendulum') {
      const p = spot(e.at, 'pendulum');
      if (p) layout.pendulums.push({ ...at(p), ax: e.axis, span: e.span, length: e.length ?? 3.6, r: e.radius ?? 0.55, period: e.period, phase: e.phase ?? 0 });
    } else if (e.type === 'boulder') {
      const a = spot(e.from, 'boulder');
      const b = spot(e.to, 'boulder');
      if (!a || !b) return;
      const r = e.radius ?? 0.62;
      const n = Math.max(4, Math.round(Math.hypot(b.x - a.x, b.z - a.z) * 2));
      const ys = Array.from({ length: n + 1 }, (_, i) => gy(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n));
      layout.boulders.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, ys, r, period: e.period, count: e.count ?? 1, phase: e.phase ?? 0 });
      layout.caves.push({ ...at(a), r: r + 0.3 }, { ...at(b), r: r + 0.3 });
    } else if (e.type === 'cannon') {
      const p = spot(e.at, 'cannon');
      const to = spot(e.to, 'cannon');
      if (!p || !to) return;
      layout.cannons.push({ ...at(p), target: at(to), flight: e.flight ?? 1.7 });
      link(p, to);
    } else if (e.type === 'flume') {
      const p = spot(e.at, 'flume');
      const to = spot(e.to, 'flume');
      if (!p || !to) return;
      const via = e.via.map(([x, z, l]) => ({ x, y: l * GRID.levelH, z }));
      const pts = flumeCurve([at(p), ...via, at(to)]);
      if (pts.some((c) => c.x < -6 || c.z < -6 || c.x > w + 6 || c.z > d + 6)) warnings.push('un tobogán se va lejos del mapa (revisar `via`)');
      layout.flumes.push({ from: at(p), to: at(to), pts, step: 0.25, speed: e.speed ?? 11 });
      link(p, to);
    } else if (e.type === 'columns') {
      const mc = markerCells(e.cells);
      if (!mc.length) { warnings.push(`columns sin marcador '${e.cells}'`); return; }
      for (const c of mc) {
        const x = c.x + 0.5;
        const z = c.z + 0.5;
        const far = Math.abs(c.x - mc[0].x) + Math.abs(c.z - mc[0].z);
        layout.columns.push({ x, z, y: gy(x, z), period: e.period, phase: (e.phase ?? 0) - far * (e.wave ?? 0) });
      }
    } else if (e.type === 'turntable') {
      const p = spot(e.at, 'turntable');
      if (p) layout.turntables.push({ ...at(p), r: e.radius, speed: e.speed });
    } else if (e.type === 'bombs') {
      const targets = e.at.map((m) => spot(m, 'bombs')).filter((p) => !!p).map(at);
      if (targets.length) layout.bombs.push({ targets, period: e.period, phase: e.phase ?? 0, r: e.radius ?? 1.7 });
    }
  });

  return layout;
}

/** Posición del obstáculo deslizante en el tiempo t (s). */
export function sliderPos(s: SliderDef, t: number): { x: number; z: number } {
  const k = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / s.period + s.phase);
  return { x: s.ax + (s.bx - s.ax) * k, z: s.az + (s.bz - s.az) * k };
}

/** Ángulo del molinete en el tiempo t (s). */
export function spinnerAngle(s: SpinnerDef, t: number): number {
  return s.phase + s.speed * t;
}

export const SPINNER_DIMS = { thickness: 0.26, height: 0.42, lift: 0.06, hubRadius: 0.32 };
export const BALL_START_Y = PHYS.ballRadius;
