// Valida los dos mapas: formato, tee/hoyo, camino posible y geometría construible.
import { describe, expect, it } from 'vitest';
import { COURSE_LIST } from '../src/game/levels/courses';
import { parseHole } from '../src/game/levels/layout';
import { buildGeometry } from '../src/game/levels/geometry';
import { shortestPath } from '../src/game/levels/pathfind';
import { RULES } from '../src/game/constants';

describe('mapas', () => {
  it('hay dos mapas con 25 hoyos cada uno', () => {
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
          expect(def.par).toBeLessThanOrEqual(5);
          expect(def.tip?.length ?? 0).toBeGreaterThan(10);
          expect(shortestPath(L), 'no hay camino del tee al hoyo').not.toBeNull();
          const geo = buildGeometry(L);
          expect(geo).toBeTruthy();
        });
      });
    });
  }
});
