// Valida los mapas y el tutorial: formato, tee/hoyo, camino posible y geometría construible.
import { describe, expect, it } from 'vitest';
import { COURSE_LIST, COURSES } from '../src/game/levels/courses';
import { TUTORIAL_ZONES } from '../src/game/levels/courses/tutorial';
import { getCell, parseHole } from '../src/game/levels/layout';
import { buildGeometry } from '../src/game/levels/geometry';
import { shortestPath } from '../src/game/levels/pathfind';
import { RULES } from '../src/game/constants';

describe('mapas', () => {
  it('todos los mapas elegibles tienen 25 hoyos', () => {
    expect(COURSE_LIST.length).toBeGreaterThanOrEqual(2);
    for (const c of COURSE_LIST) expect(c.holes.length).toBeGreaterThanOrEqual(RULES.maxHoles);
  });

  for (const course of COURSE_LIST) {
    describe(course.name, () => {
      course.holes.forEach((def, i) => {
        it(`${i + 1}. ${def.name}`, () => {
          const L = parseHole(def);
          expect(L.warnings, L.warnings.join('; ')).toEqual([]);
          expect(def.par).toBeGreaterThanOrEqual(2);
          expect(def.par).toBeLessThanOrEqual(9);
          expect(def.tip?.length ?? 0).toBeGreaterThan(10);
          expect(shortestPath(L), 'no hay camino del tee al hoyo').not.toBeNull();
          const geo = buildGeometry(L);
          expect(geo).toBeTruthy();
        });
      });
    });
  }

  describe('tutorial', () => {
    const def = COURSES.tutorial.holes[0];
    const L = parseHole(def);
    it('es válido y tiene camino', () => {
      expect(COURSE_LIST.some((c) => c.id === 'tutorial')).toBe(false);
      expect(L.warnings, L.warnings.join('; ')).toEqual([]);
      expect(shortestPath(L)).not.toBeNull();
    });
    it('cada zona de la guía cae sobre piso', () => {
      for (const [k, [x0, z0, x1, z1]] of Object.entries(TUTORIAL_ZONES)) {
        let floor = 0;
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (getCell(L, x, z)?.kind === 'solid') floor++;
        expect(floor, `zona ${k}`).toBeGreaterThan(4);
      }
    });
  });
});
