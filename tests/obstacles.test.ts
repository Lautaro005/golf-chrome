// Obstáculos con reloj propio (Isla del Volcán): que hagan lo que prometen y que sean iguales
// para todos, porque por la red sólo viaja el tiempo de simulación.
import { beforeAll, describe, expect, it } from 'vitest';
import { COURSES } from '../src/game/levels/courses';
import { getCell, parseHole, type HoleLayout } from '../src/game/levels/layout';
import { BOMB, bombClock, boulderPos, COLUMN, columnK, flumeAt, pendulumPos, pulseK } from '../src/game/levels/obstacles';
import { loadRapier, type Rapier } from '../src/game/sim/rapier';
import { Simulation } from '../src/game/sim/Simulation';

let R: Rapier;
beforeAll(async () => {
  R = await loadRapier();
});

const holes = COURSES.volcan.holes.map((def) => ({ name: def.name, L: parseHole(def) }));

/** Apoya la pelota en (x, y, z) y la deja andar hasta que frena. */
function drop(L: HoleLayout, at: { x: number; y: number; z: number }, seconds = 14) {
  const sim = new Simulation(R, L, { ballCollisions: false });
  sim.addBall('a');
  sim.placeBall('a', at.x, at.y + 0.2, at.z);
  const events: string[] = [];
  const path: { x: number; y: number; z: number }[] = [];
  let landed: { x: number; y: number; z: number } | null = null;
  let flew = false;
  for (let i = 0; i < seconds * 120; i++) {
    for (const e of sim.step()) events.push(e.type);
    const s = sim.snapshot('a')!;
    path.push({ x: s.x, y: s.y, z: s.z });
    if (events.some((e) => e === 'fire' || e === 'geyser' || e === 'flume')) flew = true;
    if (flew && !landed && s.status === 'rest') landed = { x: s.x, y: s.y, z: s.z };
    if (landed) break;
  }
  const time = sim.time;
  sim.dispose();
  return { events, path, landed, time };
}

describe('lanzadores de la Isla del Volcán', () => {
  const cases = holes.flatMap(({ name, L }, i) => [
    ...L.cannons.map((c) => ({ id: `${i + 1}. ${name}: cañón`, L, from: c, to: c.target, event: 'fire' })),
    ...L.geysers.filter((g) => g.target).map((g) => ({ id: `${i + 1}. ${name}: géiser`, L, from: g, to: g.target!, event: 'geyser' })),
    ...L.flumes.map((f) => ({ id: `${i + 1}. ${name}: tobogán`, L, from: f.from, to: f.to, event: 'flume' })),
  ]);
  it('hay de los tres', () => {
    for (const e of ['fire', 'geyser', 'flume']) expect(cases.some((c) => c.event === e), e).toBe(true);
  });
  for (const c of cases)
    it(c.id, () => {
      const r = drop(c.L, c.from);
      expect(r.events).toContain(c.event);
      expect(r.events, 'se cayó del mapa').not.toContain('oob');
      expect(r.landed, 'no frenó').not.toBeNull();
      // queda del otro lado: más cerca de la llegada que de la salida, sobre el piso
      const d = (a: { x: number; z: number }) => Math.hypot(r.landed!.x - a.x, r.landed!.z - a.z);
      expect(d(c.to)).toBeLessThan(9);
      expect(d(c.to)).toBeLessThan(d(c.from));
      expect(getCell(c.L, Math.floor(r.landed!.x), Math.floor(r.landed!.z))?.kind).toBe('solid');
    });
});

describe('relojes', () => {
  const all = <K extends 'pendulums' | 'boulders' | 'columns' | 'bombs'>(k: K) => holes.flatMap(({ L }) => L[k] as HoleLayout[K][number][]);
  it('el péndulo se repite y pasa rozando el piso sin tocarlo', () => {
    for (const p of all('pendulums')) {
      let low = Infinity;
      for (let t = 0; t < p.period; t += 0.05) {
        const a = pendulumPos(p, t);
        const b = pendulumPos(p, t + p.period);
        expect(a.x).toBeCloseTo(b.x, 6);
        low = Math.min(low, a.y - p.r - p.y);
        const off = p.ax === 'x' ? a.x - p.x : a.z - p.z;
        expect(Math.abs(off) + p.r).toBeLessThan(p.span / 2);
      }
      expect(low).toBeGreaterThan(0);
      expect(low).toBeLessThan(0.15);
    }
  });
  it('la roca va de cueva a cueva sin hundirse', () => {
    for (const b of all('boulders'))
      for (let t = 0; t < b.period; t += 0.1) {
        const p = boulderPos(b, 0, t);
        expect(p.k).toBeGreaterThanOrEqual(0);
        expect(p.k).toBeLessThan(1);
        expect(p.y - b.r).toBeGreaterThanOrEqual(Math.min(...b.ys) - 1e-6);
      }
  });
  it('las columnas dejan pasar un rato y tapan otro', () => {
    for (const c of all('columns')) {
      let open = 0;
      let shut = 0;
      for (let t = 0; t < c.period; t += 0.02) {
        const k = columnK(c, t);
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThanOrEqual(1);
        if (k === 0) open += 0.02;
        if (k === 1) shut += 0.02;
      }
      expect(open).toBeGreaterThan(0.6);
      expect(shut).toBeGreaterThan(0.4);
    }
    expect(COLUMN.up).toBeGreaterThan(0.8);
  });
  it('cada bomba avisa con tiempo y cae sobre piso', () => {
    for (const { L } of holes)
      for (const b of L.bombs) {
        expect(b.period).toBeGreaterThan(BOMB.fall);
        b.targets.forEach((t, i) => {
          expect(bombClock(b, i, 3)).toBeCloseTo(bombClock(b, i, 3 + b.period), 6);
          expect(getCell(L, Math.floor(t.x), Math.floor(t.z))?.kind).toBe('solid');
        });
      }
  });
  it('el vapor sopla de a ratos', () => {
    const p = { period: 3, on: 1.2, phase: 0 };
    expect(pulseK(p, 0.6)).toBe(1);
    expect(pulseK(p, 2)).toBe(0);
    expect(pulseK(undefined, 2)).toBe(1);
  });
  it('el tobogán empieza en la boca, termina en la salida y no pega saltos', () => {
    for (const { L } of holes)
      for (const f of L.flumes) {
        const a = flumeAt(f, 0).p;
        const z = flumeAt(f, 1e6);
        expect(z.end).toBe(true);
        expect(Math.hypot(a.x - f.from.x, a.z - f.from.z)).toBeLessThan(0.6);
        expect(Math.hypot(z.p.x - f.to.x, z.p.z - f.to.z)).toBeLessThan(1.2);
        for (let i = 1; i < f.pts.length; i++) {
          const [p, q] = [f.pts[i - 1], f.pts[i]];
          expect(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)).toBeLessThan(f.step * 1.05);
        }
      }
  });
});

describe('determinismo', () => {
  it('la misma partida da exactamente el mismo recorrido', () => {
    const { L } = holes[24];
    const run = () => {
      const sim = new Simulation(R, L, { ballCollisions: true });
      sim.addBall('a');
      for (let i = 0; i < 30; i++) sim.step();
      sim.shoot('a', 0.2, -1, 0.9, []);
      const out: number[] = [];
      for (let i = 0; i < 1200; i++) {
        sim.step();
        if (i % 60 === 0) {
          const s = sim.snapshot('a')!;
          out.push(s.x, s.y, s.z);
        }
      }
      sim.dispose();
      return out;
    };
    expect(run()).toEqual(run());
  });
});
