// Obstáculos con reloj propio (géiseres, péndulos, rocas, cañones, toboganes…). Todo sale del
// tiempo de simulación: el host los simula y cada cliente los dibuja igual sin mandar nada por red.

import { PHYS } from '../constants';

export interface P3 { x: number; y: number; z: number }

/** Géiser: cada `period` s escupe. Con `target` te lanza hasta ahí; sin él, te levanta y te corre. */
export interface GeyserDef extends P3 { r: number; period: number; phase: number; target?: P3; flight: number }
/** Roca (o tronco) colgada de un pórtico que cruza el paso. `ax` = eje en el que se balancea. */
export interface PendulumDef extends P3 { ax: 'x' | 'z'; span: number; length: number; r: number; period: number; phase: number }
/** Rocas que ruedan de una cueva a otra sin parar. `ys` = altura del piso a lo largo del camino. */
export interface BoulderDef { ax: number; az: number; bx: number; bz: number; ys: number[]; r: number; period: number; count: number; phase: number }
export interface CannonDef extends P3 { target: P3; flight: number }
/** Tobogán: `pts` son puntos a distancia constante (`step`) desde la boca hasta la salida. */
export interface FlumeDef { from: P3; to: P3; pts: P3[]; step: number; speed: number }
/** Columna de basalto que sube y baja (una por celda). */
export interface ColumnDef extends P3 { period: number; phase: number }
export interface TurntableDef extends P3 { r: number; speed: number }
/** Bombas de lava: caen por turno sobre los blancos. */
export interface BombsDef { targets: P3[]; period: number; phase: number; r: number }

const mod = (a: number, n: number) => ((a % n) + n) % n;
const smooth = (k: number) => k * k * (3 - 2 * k);

// ---------------------------------------------------------------- géiser
export const GEYSER = { on: 0.55, warn: 1.1, lift: 6.8, push: 2.2 };
/** Segundos desde que empezó la última erupción (0…period). */
export const geyserClock = (g: GeyserDef, t: number) => mod(t + g.phase, g.period);
export const geyserOn = (g: GeyserDef, t: number) => geyserClock(g, t) < GEYSER.on;

// ---------------------------------------------------------------- tiro parabólico
/** Velocidad para ir de `a` a `b` en `T` s (compensa el freno del aire). */
export function ballistic(a: P3, b: P3, T: number): P3 {
  const k = PHYS.airDamping;
  const f = k > 0 ? (1 - Math.exp(-k * T)) / k : T;
  return { x: (b.x - a.x) / f, z: (b.z - a.z) / f, y: (b.y - a.y + (PHYS.gravity / Math.max(k, 1e-6)) * (T - f)) / f };
}

// ---------------------------------------------------------------- péndulo
export function pendulumAngle(p: PendulumDef, t: number): number {
  const max = Math.asin(Math.min(0.95, Math.max(0.1, (p.span / 2 - p.r - 0.12) / p.length)));
  return max * Math.sin((2 * Math.PI * t) / p.period + p.phase);
}
/** Centro de la roca. */
export function pendulumPos(p: PendulumDef, t: number): P3 {
  const a = pendulumAngle(p, t);
  const off = Math.sin(a) * p.length;
  const y = p.y + p.r + 0.06 + (1 - Math.cos(a)) * p.length;
  return p.ax === 'x' ? { x: p.x + off, y, z: p.z } : { x: p.x, y, z: p.z + off };
}

// ---------------------------------------------------------------- rocas que ruedan
/** Avance 0…1 de la roca `i`. */
export const boulderK = (b: BoulderDef, i: number, t: number) => mod((t + b.phase) / b.period + i / b.count, 1);
export function boulderPos(b: BoulderDef, i: number, t: number): P3 & { k: number } {
  const k = boulderK(b, i, t);
  const s = k * (b.ys.length - 1);
  const j = Math.min(b.ys.length - 2, Math.floor(s));
  const y = b.ys[j] + (b.ys[j + 1] - b.ys[j]) * (s - j);
  return { x: b.ax + (b.bx - b.ax) * k, y: y + b.r, z: b.az + (b.bz - b.az) * k, k };
}

// ---------------------------------------------------------------- cañón
export const CANNON = { capture: 0.8, fuse: 1.05, muzzle: 1.25, height: 1.15 };
/** Boca del cañón: de ahí sale la pelota. */
export function cannonMuzzle(c: CannonDef): P3 {
  const d = Math.hypot(c.target.x - c.x, c.target.z - c.z) || 1;
  return { x: c.x + ((c.target.x - c.x) / d) * CANNON.muzzle, y: c.y + CANNON.height, z: c.z + ((c.target.z - c.z) / d) * CANNON.muzzle };
}
export const cannonVelocity = (c: CannonDef) => ballistic(cannonMuzzle(c), { ...c.target, y: c.target.y + PHYS.ballRadius }, c.flight);

// ---------------------------------------------------------------- tobogán
/** Curva suave (Catmull-Rom centrípeta) por los puntos, remuestreada a pasos iguales. */
export function flumeCurve(pts: P3[], step = 0.25): P3[] {
  const dense: P3[] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p0 = pts[i - 1] ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y, z: 2 * p1.z - p2.z };
    const p3 = pts[i + 2] ?? { x: 2 * p2.x - p1.x, y: p2.y, z: 2 * p2.z - p1.z };
    const d = (a: P3, b: P3) => Math.max(1e-4, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)));
    const d1 = d(p0, p1);
    const d2 = d(p1, p2);
    const d3 = d(p2, p3);
    const tan = (a: number, b: number, c: number, e: number, t0: number, t1: number) => ((b - a) / t0 - (c - a) / (t0 + t1) + (c - b) / t1) * e;
    for (let k = 0; k < 24; k++) {
      const u = k / 24;
      const at = (ax: 'x' | 'y' | 'z') => {
        const m1 = tan(p0[ax], p1[ax], p2[ax], d2, d1, d2);
        const m2 = tan(p1[ax], p2[ax], p3[ax], d2, d2, d3);
        const u2 = u * u;
        const u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * p1[ax] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[ax] + (u3 - u2) * m2;
      };
      dense.push({ x: at('x'), y: at('y'), z: at('z') });
    }
  }
  dense.push(pts[n - 1]);
  const out: P3[] = [dense[0]];
  let left = step;
  for (let i = 1; i < dense.length; i++) {
    let a = dense[i - 1];
    const b = dense[i];
    let len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    while (len >= left) {
      const k = left / len;
      a = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      out.push(a);
      len -= left;
      left = step;
    }
    left -= len;
  }
  return out;
}
/** Punto y dirección a `s` unidades de la boca. */
export function flumeAt(f: FlumeDef, s: number): { p: P3; d: P3; end: boolean } {
  const last = f.pts.length - 1;
  const u = Math.min(last, Math.max(0, s / f.step));
  const i = Math.min(last - 1, Math.floor(u));
  const a = f.pts[i];
  const b = f.pts[i + 1];
  const k = u - i;
  return {
    p: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k },
    d: { x: (b.x - a.x) / f.step, y: (b.y - a.y) / f.step, z: (b.z - a.z) / f.step },
    end: u >= last,
  };
}

// ---------------------------------------------------------------- columnas
export const COLUMN = { up: 1.05, r: 0.56, move: 0.45, hold: 0.42 };
/** 0 = escondida, 1 = arriba del todo. */
export function columnK(c: ColumnDef, t: number): number {
  const u = mod(t + c.phase, c.period);
  const down = c.period * COLUMN.hold;
  if (u < COLUMN.move) return smooth(u / COLUMN.move);
  if (u < down) return 1;
  if (u < down + COLUMN.move) return 1 - smooth((u - down) / COLUMN.move);
  return 0;
}

// ---------------------------------------------------------------- bombas
export const BOMB = { fall: 1.7, power: 7.5, lift: 4.2 };
/** Segundos desde el último impacto en el blanco `i` (0…period). */
export const bombClock = (b: BombsDef, i: number, t: number) => mod(t + b.phase - (i * b.period) / b.targets.length, b.period);

// ---------------------------------------------------------------- fuerza intermitente
export interface Pulse { period: number; on: number; phase: number }
/** 0…1: cuánto sopla (entra y sale suave). */
export function pulseK(p: Pulse | undefined, t: number): number {
  if (!p) return 1;
  const u = mod(t + p.phase, p.period);
  if (u > p.on) return 0;
  return smooth(Math.min(1, u / 0.18, (p.on - u) / 0.18));
}
