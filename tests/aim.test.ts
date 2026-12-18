import { afterEach, describe, expect, it } from 'vitest';
import { cancelAim, startKeyAim, stepKeyAim, stepTurn, view } from '../src/render/viewState';

const hold = (s: number) => {
  for (let t = 0; t < s; t += 1 / 60) stepKeyAim(1 / 60);
};

afterEach(() => {
  view.keys.clear();
  cancelAim();
  Object.assign(view.turn, { yaw: 0, pitch: 0, dir: 0, held: 0 });
});

describe('Tiro con Espacio: la potencia la manejan W y S', () => {
  it('sin W ni S la potencia no se mueve sola', () => {
    startKeyAim();
    hold(3);
    expect(view.aim.power).toBe(0);
    view.aim.power = 0.5;
    hold(3);
    expect(view.aim.power).toBe(0.5);
  });

  it('W sube, S baja y se queda donde la dejaste', () => {
    startKeyAim();
    view.keys.add('KeyW');
    hold(0.6);
    const up = view.aim.power;
    expect(up).toBeGreaterThan(0.2);
    expect(up).toBeLessThan(0.7);
    view.keys.delete('KeyW');
    hold(1);
    expect(view.aim.power).toBe(up);
    view.keys.add('KeyS');
    hold(0.3);
    expect(view.aim.power).toBeLessThan(up);
  });

  it('llega a 100 % en menos de 2 s, no se pasa y no baja de 0', () => {
    startKeyAim();
    view.keys.add('KeyW');
    hold(2);
    expect(view.aim.power).toBe(1);
    view.keys.clear();
    view.keys.add('KeyS');
    hold(3);
    expect(view.aim.power).toBe(0);
  });

  it('un toque corto ajusta fino y el joystick empuja igual que las teclas', () => {
    startKeyAim();
    view.keys.add('KeyW');
    hold(1 / 30);
    expect(view.aim.power).toBeLessThan(0.03);
    view.keys.clear();
    view.aim.padDir = 1;
    hold(0.5);
    expect(view.aim.power).toBeGreaterThan(0.2);
  });
});

describe('Girar con A/D o las flechas', () => {
  /** Mantiene la tecla `s` segundos, la suelta, deja frenar y devuelve cuánto giró (grados). */
  const turn = (s: number, fps = 60, key = 'KeyA') => {
    const from = view.yaw;
    view.keys.add(key);
    for (let i = 0; i < Math.round(s * fps); i++) stepTurn(1 / fps);
    view.keys.delete(key);
    for (let i = 0; i < fps; i++) stepTurn(1 / fps);
    return ((view.yaw - from) * 180) / Math.PI;
  };

  it('un toque corto mueve poco, para apuntar fino', () => {
    expect(turn(0.08)).toBeGreaterThan(0.5);
    expect(turn(0.08)).toBeLessThan(2.5);
  });

  it('manteniendo acelera de a poco y da media vuelta en unos 2 s', () => {
    expect(turn(0.3)).toBeLessThan(12);
    const half = turn(2);
    expect(half).toBeGreaterThan(130);
    expect(half).toBeLessThan(200);
  });

  it('al soltar frena enseguida y queda quieta', () => {
    turn(1);
    const y = view.yaw;
    stepTurn(1 / 60);
    expect(view.yaw).toBe(y);
    expect(view.turn.yaw).toBe(0);
  });

  it('gira para los dos lados por igual y casi lo mismo a 30 que a 120 cuadros', () => {
    expect(turn(0.8, 60, 'KeyD')).toBeCloseTo(-turn(0.8, 60, 'KeyA'), 5);
    expect(Math.abs(turn(1, 30) - turn(1, 120))).toBeLessThan(3);
  });

  it('con el tiro cargado gira más despacio', () => {
    const free = turn(0.6);
    startKeyAim();
    expect(turn(0.6)).toBeLessThan(free * 0.45);
  });
});
