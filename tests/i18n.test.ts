import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BALL_STYLES } from '../src/game/balls';
import { COURSES } from '../src/game/levels/courses';
import { scoreLabel } from '../src/game/match/scoring';
import { detectLang, getLang, resolveLang, setLang, t } from '../src/i18n';
import { COURSES_EN } from '../src/i18n/courses.en';
import { BALLS_EN, courseText, holeText } from '../src/i18n/game';

afterEach(() => setLang('es'));

describe('idiomas', () => {
  it('detecta el idioma del navegador', () => {
    expect(detectLang(['es-AR', 'en-US'])).toBe('es');
    expect(detectLang(['en-GB', 'es'])).toBe('en');
    expect(detectLang(['pt-BR', 'es-419'])).toBe('es');
    expect(detectLang(['de-DE'])).toBe('en');
    expect(resolveLang('es')).toBe('es');
    expect(resolveLang('en')).toBe('en');
  });

  it('cambia los textos al vuelo', () => {
    expect(t('Crear sala', 'Create room')).toBe('Crear sala');
    expect(scoreLabel(1, 3)).toBe('¡Hoyo en uno!');
    setLang('en');
    expect(getLang()).toBe('en');
    expect(t('Crear sala', 'Create room')).toBe('Create room');
    expect(scoreLabel(1, 3)).toBe('Hole in one!');
    expect(courseText(COURSES.valle).name).toBe('Emerald Valley');
    expect(holeText(COURSES.cumbres.holes[0]).name).toBe('The Cabin Trail');
  });

  it('todos los mapas, hoyos y pelotas tienen traducción', () => {
    for (const c of Object.values(COURSES)) {
      const en = COURSES_EN[c.id];
      expect(en.holes.length, c.id).toBe(c.holes.length);
      c.holes.forEach((h, i) => {
        expect(en.holes[i][0], `${c.id} ${i + 1}`).toBeTruthy();
        expect(!!en.holes[i][1], `${c.id} ${i + 1} (consejo)`).toBe(!!h.tip);
      });
    }
    for (const b of BALL_STYLES) expect(BALLS_EN[b.id], b.id).toBeTruthy();
  });

  it('el changelog en inglés tiene las mismas versiones', () => {
    const versions = (f: string) => [...readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').matchAll(/^## \[(\d[^\]]*)\]/gm)].map((m) => m[1]);
    expect(versions('CHANGELOG.en.md')).toEqual(versions('CHANGELOG.md'));
  });
});
