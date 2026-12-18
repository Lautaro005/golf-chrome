import { afterEach, describe, expect, it } from 'vitest';
import { cancelAim, startKeyAim, stepKeyAim, view } from '../src/render/viewState';

const hold = (s: number) => {
  for (let t = 0; t < s; t += 1 / 60) stepKeyAim(1 / 60);
};

afterEach(() => {
  view.keys.clear();
  cancelAim();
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
