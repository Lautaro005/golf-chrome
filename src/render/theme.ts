// Look de cada mapa: materiales (texturas reales + tinte), luz, bruma y colores de los objetos.

import type { Surface } from '../game/levels/layout';
import type { ThemeId } from '../game/levels/types';
import type { SurfName } from './assets';

export interface SurfaceLook {
  /** Textura real (src/assets/surfaces) y cuántas unidades de mundo ocupa una repetición. */
  surf: SurfName;
  scale: number;
  /** Color medio buscado y cuánto se acerca a él (0 = textura tal cual, 1 = color exacto). */
  tint?: string;
  tintMix?: number;
  rough?: number;
  /** Fuerza del relieve. */
  bump?: number;
  metal?: number;
  /** Gira la veta de la foto (ver `SurfaceLayer.turn`). */
  turn?: boolean;
  /** Contraste del dibujo (0–1). */
  contrast?: number;
  macro?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface ThemePalette {
  id: ThemeId;
  /** Estilo de los objetos: madera y naturaleza, o neón espacial. */
  style: 'natural' | 'neon';
  /** Cómo se dibujan los hongos-rebote. */
  bumperStyle: 'mushroom' | 'cactus' | 'rock';
  /** Barandas: tablón cepillado, tronco o perfil metálico con luz. */
  railStyle: 'plank' | 'log' | 'metal';
  /** El agua es lava: se dibuja con `lava.ts` y salpica brasas. */
  lava?: boolean;
  /** Objetos de montaña: nieve acumulada en postes, rocas y paredes, y bloques móviles de hielo. */
  alpine?: boolean;
  /** Si está, la cancha es una meseta que baja hasta el suelo, a tantas unidades bajo su punto más bajo. */
  groundDepth?: number;
  light: {
    /** Altura y dirección del sol (grados). */
    elevation: number;
    azimuth: number;
    /** Altura del sol en el cielo, si la luz viene de más arriba (atardeceres: sombras más cortas). */
    disc?: number;
    /** Dónde está el sol en la foto del cielo (0–1 de izquierda a derecha); sin esto, cielo procedural. */
    skySun?: number;
    color: string;
    intensity: number;
    /** Intensidad de la luz ambiente que sale del cielo, y brillo del cielo mismo. */
    ambient: number;
    sky: number;
    /** Color del rebote del suelo. */
    bounce: string;
    exposure: number;
  };
  /** Bruma: color lineal (el del horizonte), densidad por unidad y cuánto tapa el horizonte del cielo. */
  fog: { color: [number, number, number]; density: number; haze: number };
  surfaces: Record<Surface, SurfaceLook>;
  cliff: SurfaceLook;
  wallSide: SurfaceLook;
  skirt: SurfaceLook;
  rail: SurfaceLook;
  railPost: string;
  water: { deep: string; shallow: string; opacity: number; emissive?: string };
  flag: string;
  cupRing: string;
  bumper: [string, string];
  spinner: string;
  slider: string;
  boost: string;
  jump: string;
  portal: [string, string];
  force: string;
  bloom: number;
}

/** Pasto de cancha: césped corto real, teñido hacia el verde de cada mapa. */
const turf = (tint: string, extra: Partial<SurfaceLook> = {}): SurfaceLook => ({ surf: 'turf', scale: 2.2, tint, tintMix: 0.85, rough: 1, bump: 0.9, macro: 0.3, ...extra });
const sand = (tint: string, extra: Partial<SurfaceLook> = {}): SurfaceLook => ({ surf: 'bunkerSand', scale: 2.4, tint, tintMix: 0.8, bump: 1.1, macro: 0.2, ...extra });
const ice = (tint: string): SurfaceLook => ({ surf: 'ice', scale: 6, tint, tintMix: 1, contrast: 0.3, rough: 0.3, bump: 0.45, macro: 0.2 });
const pond = (tint: string): SurfaceLook => ({ surf: 'pebbles', scale: 2.2, tint, tintMix: 0.6, macro: 0.3 });

function grassy(main: string, tee: string, rest: Pick<Record<Surface, SurfaceLook>, 'sand' | 'ice' | 'water' | 'wall' | 'force'>): Record<Surface, SurfaceLook> {
  const g = turf(main);
  return { grass: g, cup: g, boost: g, jump: g, portal: g, tee: turf(tee), ...rest };
}

const panel = (tint: string, extra: Partial<SurfaceLook> = {}): SurfaceLook => ({ surf: 'plates', scale: 4, tint, tintMix: 1, rough: 0.85, metal: 0.65, macro: 0.25, ...extra });

export const THEMES: Record<ThemeId, ThemePalette> = {
  valle: {
    id: 'valle',
    style: 'natural',
    bumperStyle: 'mushroom',
    railStyle: 'plank',
    groundDepth: 2.4,
    light: { elevation: 47.9, azimuth: 38, skySun: 0.5952, color: '#fff0dc', intensity: 5.2, ambient: 1.15, sky: 1, bounce: '#5a7038', exposure: 0.66 },
    fog: { color: [0.5, 0.56, 0.68], density: 0.0036, haze: 0.75 },
    surfaces: grassy('#6f9a38', '#82ab45', {
      sand: sand('#d8c193'),
      ice: ice('#c3dce4'),
      water: pond('#6d7a62'),
      wall: { surf: 'stoneWall', scale: 2.6, tint: '#a59a86', tintMix: 0.7, macro: 0.3 },
      force: turf('#5f9a78'),
    }),
    cliff: { surf: 'cliff', scale: 3.4, tint: '#8b7358', tintMix: 0.5 },
    wallSide: { surf: 'stoneWall', scale: 2.6, tint: '#a59a86', tintMix: 0.7, macro: 0.3 },
    skirt: { surf: 'cliff', scale: 4.2, tint: '#7d6a52', tintMix: 0.5 },
    rail: { surf: 'planks', scale: 1.5, tint: '#a87848', tintMix: 0.55, macro: 0.6 },
    railPost: '#8a5f38',
    water: { deep: '#123c3f', shallow: '#4d8a80', opacity: 0.86 },
    flag: '#d92b3f',
    cupRing: '#f4f2ea',
    bumper: ['#c8261f', '#f3ede0'],
    spinner: '#b07a48',
    slider: '#a8743f',
    boost: '#ffcf33',
    jump: '#ff5a3c',
    portal: ['#b45cff', '#4fd1ff'],
    force: '#e8fff9',
    bloom: 0.25,
  },
  orbita: {
    id: 'orbita',
    style: 'neon',
    bumperStyle: 'mushroom',
    railStyle: 'metal',
    light: { elevation: 42, azimuth: 342, color: '#dfe8ff', intensity: 4.6, ambient: 3.2, sky: 1, bounce: '#262c58', exposure: 0.95 },
    fog: { color: [0.008, 0.007, 0.02], density: 0.0022, haze: 0 },
    surfaces: {
      grass: panel('#5c6796'),
      tee: panel('#3f97a3', { emissive: '#0bd6e8', emissiveIntensity: 0.12 }),
      cup: panel('#5c6796'),
      sand: { surf: 'moon', scale: 3, tint: '#8f3f86', tintMix: 0.9, bump: 1.6, rough: 0.8, emissive: '#ff38d4', emissiveIntensity: 0.05 },
      ice: { surf: 'ice', scale: 5, tint: '#8fc6dc', tintMix: 1, contrast: 0.28, rough: 0.22, bump: 0.4, emissive: '#1ab8ff', emissiveIntensity: 0.08 },
      water: { surf: 'moon', scale: 3, tint: '#3a0a1c', tintMix: 1 },
      wall: panel('#69749f', { surf: 'bluePlate', scale: 2.5, emissive: '#00e5ff', emissiveIntensity: 1.1 }),
      boost: panel('#5c6796'),
      jump: panel('#5c6796'),
      portal: panel('#5c6796'),
      force: panel('#4a77b4'),
    },
    cliff: panel('#4a5486', { surf: 'bluePlate', scale: 3, emissive: '#5b3cff', emissiveIntensity: 0.8 }),
    wallSide: panel('#5a659a', { surf: 'bluePlate', scale: 2.5, emissive: '#00e5ff', emissiveIntensity: 0.9 }),
    skirt: panel('#454f80', { surf: 'bluePlate', scale: 4, emissive: '#5b3cff', emissiveIntensity: 0.6 }),
    rail: panel('#5c6796', { scale: 2, rough: 0.55, metal: 0.9 }),
    railPost: '#8a6dff',
    water: { deep: '#7a0526', shallow: '#ff2f6d', opacity: 0.92, emissive: '#ff1f5a' },
    flag: '#3dfff0',
    cupRing: '#3dfff0',
    bumper: ['#ff3df0', '#d8fbff'],
    spinner: '#ff2d55',
    slider: '#ffcc00',
    boost: '#30f2ff',
    jump: '#ff9a1f',
    portal: ['#c04dff', '#3dfff0'],
    force: '#7fb6ff',
    bloom: 0.85,
  },
  bosque: {
    id: 'bosque',
    style: 'natural',
    bumperStyle: 'mushroom',
    railStyle: 'log',
    groundDepth: 5,
    light: { elevation: 37.9, azimuth: 40, skySun: 0.5998, color: '#ffe6c0', intensity: 5.2, ambient: 1.15, sky: 0.95, bounce: '#3a3a1e', exposure: 0.66 },
    fog: { color: [0.34, 0.4, 0.36], density: 0.0105, haze: 0.85 },
    surfaces: grassy('#648f36', '#75a03f', {
      sand: sand('#c9b084'),
      ice: ice('#bcd6d4'),
      water: pond('#4c5a3e'),
      wall: { surf: 'mossyWall', scale: 2.4, tint: '#7d7c60', tintMix: 0.55, macro: 0.3 },
      force: turf('#4f8a68'),
    }),
    cliff: { surf: 'mossyRock', scale: 3.4, macro: 0.3 },
    wallSide: { surf: 'mossyWall', scale: 2.4, tint: '#7d7c60', tintMix: 0.55, macro: 0.3 },
    skirt: { surf: 'mossyRock', scale: 4.4, macro: 0.3 },
    rail: { surf: 'bark', scale: 1.5, turn: true, tint: '#86694c', tintMix: 0.6, macro: 0.5 },
    railPost: '#5c4330',
    water: { deep: '#0f2a20', shallow: '#3c6a50', opacity: 0.9 },
    flag: '#f2b81f',
    cupRing: '#f4f2ea',
    bumper: ['#b3241a', '#f3e8d2'],
    spinner: '#8a6240',
    slider: '#7a5434',
    boost: '#ffd84a',
    jump: '#ff7a3c',
    portal: ['#b45cff', '#4fd1ff'],
    force: '#e8fff9',
    bloom: 0.3,
  },
  desierto: {
    id: 'desierto',
    style: 'natural',
    bumperStyle: 'cactus',
    railStyle: 'plank',
    groundDepth: 4.5,
    light: { elevation: 34, azimuth: 42, skySun: 0.5973, color: '#ffe3bd', intensity: 4.9, ambient: 0.95, sky: 0.85, bounce: '#8a6238', exposure: 0.56 },
    fog: { color: [0.78, 0.66, 0.52], density: 0.0032, haze: 0.8 },
    surfaces: grassy('#7d9a3f', '#8ba84a', {
      sand: sand('#dcb47c'),
      ice: { surf: 'sandstone', scale: 3, tint: '#e9ded0', tintMix: 0.9, rough: 0.28, bump: 0.25, macro: 0.2 },
      water: pond('#7d8566'),
      wall: { surf: 'sandstone', scale: 2.6, tint: '#d9b88e', tintMix: 0.5, macro: 0.3 },
      force: sand('#cfa86e'),
    }),
    cliff: { surf: 'redCliff', scale: 3.6, macro: 0.3 },
    wallSide: { surf: 'sandstone', scale: 2.6, tint: '#d9b88e', tintMix: 0.5, macro: 0.3 },
    skirt: { surf: 'redCliff', scale: 4.6, macro: 0.3 },
    rail: { surf: 'greyPlanks', scale: 1.6, tint: '#a68a68', tintMix: 0.6, macro: 0.5 },
    railPost: '#7c6246',
    water: { deep: '#0f6463', shallow: '#62b5a4', opacity: 0.8 },
    flag: '#d93a26',
    cupRing: '#f4f2ea',
    bumper: ['#5f9a4b', '#ffcf3a'],
    spinner: '#a07a50',
    slider: '#9a7248',
    boost: '#ffcf33',
    jump: '#ff5a3c',
    portal: ['#ff7a3d', '#3dd6ff'],
    force: '#fff4e0',
    bloom: 0.22,
  },
  cumbres: {
    id: 'cumbres',
    style: 'natural',
    bumperStyle: 'rock',
    railStyle: 'log',
    alpine: true,
    groundDepth: 4.5,
    light: { elevation: 33, azimuth: 40, skySun: 0.6, color: '#ffedd6', intensity: 4.2, ambient: 1.05, sky: 0.85, bounce: '#b3b6bd', exposure: 0.56 },
    fog: { color: [0.72, 0.82, 0.98], density: 0.0034, haze: 0.8 },
    surfaces: grassy('#6b9650', '#7ba65c', {
      // nieve profunda (`:`): frena como la arena
      sand: { surf: 'snow', scale: 3.2, tint: '#e9eef4', tintMix: 1, bump: 1.3, macro: 0.08 },
      ice: ice('#b4d8e6'),
      water: pond('#4c6a78'),
      wall: { surf: 'greyCliff', scale: 3, tint: '#8d949c', tintMix: 0.75, macro: 0.3 },
      force: { surf: 'snow', scale: 3.2, tint: '#d9e6f2', tintMix: 1, bump: 1, macro: 0.08 },
    }),
    cliff: { surf: 'greyCliff', scale: 4, tint: '#868d96', tintMix: 0.75, macro: 0.3 },
    wallSide: { surf: 'greyCliff', scale: 3, tint: '#868d96', tintMix: 0.75, macro: 0.3 },
    skirt: { surf: 'greyCliff', scale: 5.5, tint: '#7f8790', tintMix: 0.75, macro: 0.3 },
    rail: { surf: 'bark', scale: 1.5, turn: true, tint: '#86694c', tintMix: 0.6, macro: 0.5 },
    railPost: '#5c4330',
    water: { deep: '#123f58', shallow: '#6fb0c8', opacity: 0.86 },
    flag: '#d93a26',
    cupRing: '#f4f2ea',
    bumper: ['#d6382a', '#fff6ec'],
    spinner: '#7a5a3e',
    slider: '#a9dcf5',
    boost: '#ffcf33',
    jump: '#ff5a3c',
    portal: ['#ff7a3d', '#3dd6ff'],
    force: '#ffffff',
    bloom: 0.2,
  },
  volcan: {
    id: 'volcan',
    style: 'natural',
    bumperStyle: 'rock',
    railStyle: 'log',
    lava: true,
    groundDepth: 4.2,
    light: { elevation: 27, disc: 3, azimuth: 40, skySun: 0.6049, color: '#ffc490', intensity: 5.2, ambient: 1.25, sky: 0.95, bounce: '#4a2a20', exposure: 0.66 },
    fog: { color: [0.5, 0.33, 0.34], density: 0.0034, haze: 0.45 },
    surfaces: grassy('#6a9a3c', '#7dac48', {
      // arena negra: frena como el búnker
      sand: sand('#4a423f', { tintMix: 1, contrast: 0.9, rough: 0.9 }),
      // obsidiana pulida (`=`)
      ice: { surf: 'basalt', scale: 3.4, tint: '#1b1a22', tintMix: 1, rough: 0.22, bump: 0.35, macro: 0.25 },
      water: { surf: 'basalt', scale: 2.4, tint: '#2a1a16', tintMix: 1 },
      wall: { surf: 'lavaWall', scale: 2.6, tint: '#6b5e57', tintMix: 0.8, macro: 0.3 },
      // tierra volcánica pelada alrededor de los obstáculos
      force: { surf: 'bunkerSand', scale: 2.6, tint: '#6e5444', tintMix: 1, bump: 1.2, macro: 0.3 },
    }),
    cliff: { surf: 'basalt', scale: 3.4, tint: '#54483f', tintMix: 1, macro: 0.35 },
    wallSide: { surf: 'lavaWall', scale: 2.6, tint: '#6b5e57', tintMix: 0.8, macro: 0.3 },
    skirt: { surf: 'basalt', scale: 4.6, tint: '#4c413a', tintMix: 1, macro: 0.35 },
    rail: { surf: 'bamboo', scale: 1.3, turn: true, tint: '#c39a55', tintMix: 0.7, macro: 0.4 },
    railPost: '#a57a42',
    water: { deep: '#ff5a14', shallow: '#ffb43a', opacity: 1, emissive: '#ff6a1c' },
    flag: '#ffd23f',
    cupRing: '#f4f2ea',
    bumper: ['#ff7a2c', '#ffe0b8'],
    spinner: '#8a6240',
    slider: '#8a6240',
    boost: '#ffcf33',
    jump: '#ff8a3c',
    portal: ['#ff7a3d', '#3dd6ff'],
    force: '#fff2e4',
    bloom: 0.6,
  },
};

/** Texturas de superficie que usa la cancha de un tema. */
export function courseSurfs(theme: ThemePalette): SurfName[] {
  const extra: SurfName[] = theme.lava ? ['lava', 'basalt', 'bamboo'] : [];
  return [...Object.values(theme.surfaces), theme.cliff, theme.wallSide, theme.skirt, theme.rail].map((l) => l.surf).concat(extra);
}
