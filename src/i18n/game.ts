// Textos de los datos del juego (mapas, hoyos, pelotas) en el idioma vigente.

import { BALL_STYLES } from '../game/balls';
import { COURSES } from '../game/levels/courses';
import type { CourseDef, HoleDef } from '../game/levels/types';
import { COURSES_EN } from './courses.en';
import { getLang } from './index';

const HOLES_EN = new Map<HoleDef, [string, string]>();
for (const c of Object.values(COURSES)) c.holes.forEach((h, i) => HOLES_EN.set(h, COURSES_EN[c.id].holes[i]));

export function courseText(c: CourseDef): { name: string; tagline: string; description: string } {
  return getLang() === 'en' ? COURSES_EN[c.id] : c;
}

export function holeText(h: HoleDef): { name: string; tip?: string } {
  const en = getLang() === 'en' ? HOLES_EN.get(h) : undefined;
  return en ? { name: en[0], tip: en[1] || undefined } : h;
}

export const BALLS_EN: Record<string, string> = {
  clasica: 'Classic',
  cromo: 'Chrome',
  oro: '24k Gold',
  neon: 'Neon',
  fuego: 'Fire',
  galaxia: 'Galaxy',
  sandia: 'Watermelon',
  playa: 'Beach',
  arcoiris: 'Rainbow',
  damero: 'Checkers',
  luna: 'Moon',
  tierra: 'Earth',
  gigante: 'Gas Giant',
  magma: 'Magma',
  hielo: 'Ice',
  marmol: 'Marble',
  madera: 'Wood',
  futbol: 'Soccer',
  basquet: 'Basketball',
  tenis: 'Tennis',
  bola8: '8 Ball',
  ojo: 'Eyeball',
  panda: 'Panda',
  tigre: 'Tiger',
  vaquita: 'Ladybug',
  dona: 'Donut',
  frutilla: 'Strawberry',
  caramelo: 'Candy',
  circuito: 'Circuit',
  disco: 'Disco Ball',
};

export function ballName(id: string): string {
  return (getLang() === 'en' ? BALLS_EN[id] : undefined) ?? BALL_STYLES.find((b) => b.id === id)?.name ?? '';
}
