import { describe, expect, it, beforeAll } from 'vitest';
import { loadRapier, type Rapier } from '../src/game/sim/rapier';
import { parseHole } from '../src/game/levels/layout';
import { Simulation, type SimEvent } from '../src/game/sim/Simulation';
import type { HoleDef } from '../src/game/levels/types';

let R: Rapier;
beforeAll(async () => {
  R = await loadRapier();
});

function shot(def: Partial<HoleDef> & { tiles: string[] }, dx: number, dz: number, p: number, maxSteps = 4000) {
  const layout = parseHole({ name: 't', par: 3, ...def });
  expect(layout.warnings).toEqual([]);
  const sim = new Simulation(R, layout, { ballCollisions: true });
  sim.addBall('a');
  for (let i = 0; i < 4; i++) sim.step();
  const events: SimEvent[] = [];
  expect(sim.shoot('a', dx, dz, p, events)).toBe(true);
  let maxLateral = 0;
  const z0 = sim.snapshot('a')!.z;
  for (let i = 0; i < maxSteps; i++) {
    events.push(...sim.step());
    const s = sim.snapshot('a')!;
    if (dz === 0) maxLateral = Math.max(maxLateral, Math.abs(s.z - z0));
    if ((s.status === 'rest' && i > 2) || s.status === 'holed') break;
  }
  const end = sim.snapshot('a')!;
  sim.dispose();
  return { end, events: events.map((e) => e.type), maxLateral, layout };
}

describe('Simulation', () => {
  it('una pelota en piso plano frena y queda en reposo', () => {
    const { end } = shot({ tiles: ['S' + '.'.repeat(40) + 'H'] }, 1, 0, 0.6);
    expect(end.status).toBe('rest');
    expect(end.x).toBeGreaterThan(3);
    expect(end.y).toBeCloseTo(0.2, 2);
  });

  it('la potencia máxima recorre una distancia razonable', () => {
    const { end } = shot({ tiles: ['S' + '.'.repeat(60) + 'H'] }, 1, 0, 1);
    expect(end.x).toBeGreaterThan(15);
    expect(end.x).toBeLessThan(35);
  });

  it('sube una rampa sin desviarse de costado', () => {
    const r = shot({ tiles: ['S' + '.'.repeat(20) + 'H'], heights: ['000----' + '2'.repeat(15)] }, 1, 0, 0.7);
    expect(r.end.y).toBeCloseTo(1.2, 2);
    expect(r.maxLateral).toBeLessThan(0.01);
  });

  it('cae al agua: OOB y reaparece donde tiró', () => {
    const r = shot({ tiles: ['S..~~~..H'] }, 1, 0, 0.6);
    expect(r.events).toContain('oob');
    expect(r.events).toContain('respawn');
    expect(r.end.x).toBeCloseTo(0.5, 1);
  });

  it('borde sin baranda (_): cae al vacío', () => {
    const r = shot({ tiles: ['____', 'S..H', '____'] }, 0, -1, 0.5);
    expect(r.events).toContain('oob');
  });

  it('las barandas frenan la caída al vacío', () => {
    const r = shot({ tiles: ['S....', '....H'] }, 0, -1, 0.9);
    expect(r.events).not.toContain('oob');
  });

  it('emboca con velocidad moderada', () => {
    const r = shot({ tiles: ['S.......H...'] }, 1, 0, 0.62);
    expect(r.end.status).toBe('holed');
    expect(r.events).toContain('holed');
  });

  it('pasa de largo si va demasiado rápido', () => {
    const r = shot({ tiles: ['S...H' + '.'.repeat(40)] }, 1, 0, 1);
    expect(r.end.status).toBe('rest');
  });

  it('boost, salto, portal y bumper disparan eventos', () => {
    expect(shot({ tiles: ['S.>>' + '.'.repeat(30) + 'H'] }, 1, 0, 0.3).events).toContain('boost');
    const j = shot({ tiles: ['S..J______..........H'] }, 1, 0, 0.6);
    expect(j.events).toContain('jump');
    expect(j.events).not.toContain('oob');
    const p = shot({ tiles: ['S..P', '    ', 'p.......H'] }, 1, 0, 0.6);
    expect(p.events).toContain('portal');
    expect(p.end.z).toBeCloseTo(2.5, 1);
    expect(shot({ tiles: ['S...*....H'] }, 1, 0, 0.5).events).toContain('bumper');
  });

  it('la arena frena mucho más que el pasto y el hielo mucho menos', () => {
    const grass = shot({ tiles: ['S' + '.'.repeat(50) + 'H'] }, 1, 0, 0.5).end.x;
    const sand = shot({ tiles: ['S' + ':'.repeat(50) + 'H'] }, 1, 0, 0.5).end.x;
    const ice = shot({ tiles: ['S' + '='.repeat(60) + 'H'] }, 1, 0, 0.5, 6000).end.x;
    expect(sand).toBeLessThan(grass * 0.6);
    expect(ice).toBeGreaterThan(grass * 1.8);
  });

  it('molinete y deslizador empujan la pelota sin atravesar paredes', () => {
    const layout = parseHole({
      name: 't', par: 3,
      tiles: ['#########', '#S..X..H#', '#########'],
      entities: [{ type: 'spinner', at: 'X', length: 1.6, speed: 3 }],
    });
    const sim = new Simulation(R, layout, { ballCollisions: true });
    sim.addBall('a');
    sim.shoot('a', 1, 0, 0.45);
    for (let i = 0; i < 1500; i++) sim.step();
    const s = sim.snapshot('a')!;
    expect(s.z).toBeGreaterThan(1);
    expect(s.z).toBeLessThan(2);
    sim.dispose();
  });

  it('dos pelotas chocan entre sí (si hay colisiones)', () => {
    const layout = parseHole({ name: 't', par: 3, tiles: ['S' + '.'.repeat(30) + 'H'] });
    const sim = new Simulation(R, layout, { ballCollisions: true });
    sim.addBall('a');
    sim.addBall('b');
    sim.shoot('a', 1, 0, 0.3);
    for (let i = 0; i < 600; i++) sim.step();
    // b se aleja de la salida → deja de ser fantasma
    sim.placeBall('b', 10.5, 0.2, 0.5);
    for (let i = 0; i < 10; i++) sim.step();
    sim.placeBall('a', 4.5, 0.2, 0.5);
    for (let i = 0; i < 60; i++) sim.step();
    sim.shoot('a', 1, 0, 0.75);
    for (let i = 0; i < 1500; i++) sim.step();
    const b = sim.snapshot('b')!;
    expect(b.x).toBeGreaterThan(11);
    sim.dispose();
  });
});
