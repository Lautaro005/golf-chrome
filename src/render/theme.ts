// Paletas visuales por mapa. Cambiar colores acá cambia el look de todo el mapa.

import type { Surface } from '../game/levels/layout';
import type { ThemeId } from '../game/levels/types';
import type { TexName } from './assets';
import type { ProcTex } from './textures';

export type TexKind = 'grass' | 'panel' | 'sand' | 'ice' | 'hedge' | 'metal' | 'water' | 'plasma' | 'gel' | 'tee' | 'plain';

export interface SurfaceLook {
  color: string;
  /** Segundo color para el "shade" por celda (franjas). */
  color2?: string;
  tex: TexKind;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  /** Textura real (src/assets/textures) en coordenadas de mundo; reemplaza a `tex`. */
  img?: TexName;
  /** Unidades de mundo que ocupa una repetición de `img` (o de `proc`). */
  imgScale?: number;
  /** Textura procedural con relieve (pasto, nieve, hielo) con UV de mundo; se usa si no hay `img`. */
  proc?: ProcTex;
  /** 0–1: le saca color a la textura real antes de teñirla con `color` (roca marrón → granito gris). */
  desat?: number;
}

export interface ThemePalette {
  id: ThemeId;
  /** Estilo de los objetos: madera y naturaleza, o neón espacial. */
  style: 'natural' | 'neon';
  /** Cómo se dibujan los hongos-rebote (`rock` = roca con nieve arriba). */
  bumperStyle: 'cylinder' | 'mushroom' | 'cactus' | 'rock';
  /** Objetos de montaña: postes de tronco con nieve arriba y bloques móviles de hielo. */
  alpine?: boolean;
  /** Si está, la cancha es una meseta que baja hasta el suelo, a tantas unidades bajo su punto más bajo. */
  groundDepth?: number;
  sky: [string, string, string];
  fog: { color: string; near: number; far: number };
  hemi: { sky: string; ground: string; intensity: number };
  sun: { color: string; intensity: number };
  ambient: number;
  surfaces: Record<Surface, SurfaceLook>;
  cliff: SurfaceLook;
  wallSide: SurfaceLook;
  skirt: SurfaceLook;
  bottom: SurfaceLook;
  rail: SurfaceLook;
  railPost: SurfaceLook;
  waterSurface: { color: string; opacity: number; emissive: string; emissiveIntensity: number };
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

const grass = (c: string, c2: string): SurfaceLook => ({ color: c, color2: c2, tex: 'grass', roughness: 0.95, metalness: 0 });
/** Pasto de cancha con relieve (textura procedural de 512 px con mapa de normales). */
const turf = (c: string, c2: string): SurfaceLook => ({ color: c, color2: c2, tex: 'grass', roughness: 0.92, metalness: 0, proc: 'turf', imgScale: 2.5 });

export const THEMES: Record<ThemeId, ThemePalette> = {
  valle: {
    id: 'valle',
    style: 'natural',
    bumperStyle: 'cylinder',
    sky: ['#2f7fe8', '#8cc8ff', '#ffe2bd'],
    fog: { color: '#cfe6ff', near: 70, far: 210 },
    hemi: { sky: '#cfe8ff', ground: '#5a8f3c', intensity: 0.9 },
    sun: { color: '#fff1d6', intensity: 2.4 },
    ambient: 0.25,
    surfaces: {
      grass: grass('#62c25a', '#53b04c'),
      tee: { color: '#8fe27a', color2: '#84d871', tex: 'tee', roughness: 0.9, metalness: 0 },
      cup: grass('#62c25a', '#53b04c'),
      sand: { color: '#f0d28c', color2: '#e8c77c', tex: 'sand', roughness: 1, metalness: 0 },
      ice: { color: '#c6eeff', color2: '#b6e6fb', tex: 'ice', roughness: 0.12, metalness: 0.1 },
      water: { color: '#1f6fb8', color2: '#1d66a8', tex: 'plain', roughness: 0.6, metalness: 0 },
      wall: { color: '#2f8a3c', color2: '#2a7e36', tex: 'hedge', roughness: 1, metalness: 0 },
      boost: grass('#62c25a', '#53b04c'),
      jump: grass('#62c25a', '#53b04c'),
      portal: grass('#62c25a', '#53b04c'),
      force: { color: '#7fd0c8', color2: '#72c6be', tex: 'grass', roughness: 0.9, metalness: 0 },
    },
    cliff: { color: '#b08a6a', tex: 'plain', roughness: 1, metalness: 0, img: 'rockFace', imgScale: 3 },
    wallSide: { color: '#2a7a35', tex: 'hedge', roughness: 1, metalness: 0 },
    skirt: { color: '#a07c5e', tex: 'plain', roughness: 1, metalness: 0, img: 'rockFace', imgScale: 3 },
    bottom: { color: '#5b4a3d', tex: 'plain', roughness: 1, metalness: 0 },
    rail: { color: '#c98c4f', tex: 'plain', roughness: 0.75, metalness: 0 },
    railPost: { color: '#8f5a2c', tex: 'plain', roughness: 0.8, metalness: 0 },
    waterSurface: { color: '#3fb0ff', opacity: 0.72, emissive: '#0a4a7a', emissiveIntensity: 0.25 },
    flag: '#ff3b5c',
    cupRing: '#ffffff',
    bumper: ['#ff4d4d', '#fff4e0'],
    spinner: '#b8692e',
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
    bumperStyle: 'cylinder',
    sky: ['#04020c', '#120a33', '#2a1150'],
    fog: { color: '#100826', near: 60, far: 230 },
    hemi: { sky: '#7d6bff', ground: '#120b2e', intensity: 0.8 },
    sun: { color: '#d8e4ff', intensity: 2.0 },
    ambient: 0.35,
    surfaces: {
      grass: { color: '#222b5c', color2: '#1d2552', tex: 'panel', roughness: 0.55, metalness: 0.35 },
      tee: { color: '#145d66', color2: '#125560', tex: 'panel', roughness: 0.5, metalness: 0.3, emissive: '#0bd6e8', emissiveIntensity: 0.15 },
      cup: { color: '#222b5c', color2: '#1d2552', tex: 'panel', roughness: 0.55, metalness: 0.35 },
      sand: { color: '#7a2a74', color2: '#6f2569', tex: 'gel', roughness: 0.35, metalness: 0.1, emissive: '#ff38d4', emissiveIntensity: 0.12 },
      ice: { color: '#7fe9ff', color2: '#70dcf4', tex: 'ice', roughness: 0.08, metalness: 0.4, emissive: '#1ab8ff', emissiveIntensity: 0.15 },
      water: { color: '#3a0a1c', color2: '#330818', tex: 'plain', roughness: 0.6, metalness: 0 },
      wall: { color: '#2b3156', color2: '#272d50', tex: 'metal', roughness: 0.45, metalness: 0.6, emissive: '#00e5ff', emissiveIntensity: 0.6 },
      boost: { color: '#222b5c', color2: '#1d2552', tex: 'panel', roughness: 0.55, metalness: 0.35 },
      jump: { color: '#222b5c', color2: '#1d2552', tex: 'panel', roughness: 0.55, metalness: 0.35 },
      portal: { color: '#222b5c', color2: '#1d2552', tex: 'panel', roughness: 0.55, metalness: 0.35 },
      force: { color: '#1e3c6e', color2: '#1b3666', tex: 'panel', roughness: 0.5, metalness: 0.3 },
    },
    cliff: { color: '#141a38', tex: 'metal', roughness: 0.6, metalness: 0.5, emissive: '#5b3cff', emissiveIntensity: 0.35 },
    wallSide: { color: '#20264a', tex: 'metal', roughness: 0.5, metalness: 0.6, emissive: '#00e5ff', emissiveIntensity: 0.45 },
    skirt: { color: '#111530', tex: 'metal', roughness: 0.7, metalness: 0.4, emissive: '#5b3cff', emissiveIntensity: 0.25 },
    bottom: { color: '#0b0e20', tex: 'plain', roughness: 0.8, metalness: 0.3 },
    rail: { color: '#2fc9d8', tex: 'plain', roughness: 0.35, metalness: 0.2, emissive: '#1fd0e8', emissiveIntensity: 0.75 },
    railPost: { color: '#b6a6ff', tex: 'plain', roughness: 0.3, metalness: 0.5, emissive: '#8a6dff', emissiveIntensity: 0.55 },
    waterSurface: { color: '#ff2f6d', opacity: 0.85, emissive: '#ff1f5a', emissiveIntensity: 1.1 },
    flag: '#3dfff0',
    cupRing: '#3dfff0',
    bumper: ['#ff3df0', '#2b0a33'],
    spinner: '#ff2d55',
    slider: '#ffcc00',
    boost: '#30f2ff',
    jump: '#ff9a1f',
    portal: ['#c04dff', '#3dfff0'],
    force: '#7fb6ff',
    bloom: 0.9,
  },
  bosque: {
    id: 'bosque',
    style: 'natural',
    bumperStyle: 'mushroom',
    groundDepth: 8,
    sky: ['#4a83b3', '#a6c8bd', '#efe1bb'],
    fog: { color: '#9fb9a6', near: 22, far: 115 },
    hemi: { sky: '#e2f3e6', ground: '#3d5229', intensity: 0.85 },
    sun: { color: '#ffe5b8', intensity: 2.55 },
    ambient: 0.2,
    surfaces: {
      grass: grass('#4fb04f', '#46a346'),
      tee: { color: '#86dc78', color2: '#7bd16d', tex: 'tee', roughness: 0.9, metalness: 0 },
      cup: grass('#4fb04f', '#46a346'),
      sand: { color: '#dcc390', color2: '#d3b981', tex: 'sand', roughness: 1, metalness: 0 },
      ice: { color: '#cdeef2', color2: '#bfe6ec', tex: 'ice', roughness: 0.12, metalness: 0.1 },
      water: { color: '#1f4236', color2: '#1c3c31', tex: 'plain', roughness: 0.6, metalness: 0 },
      wall: { color: '#b3bba3', tex: 'plain', roughness: 1, metalness: 0, img: 'mossyStoneWall', imgScale: 2 },
      boost: grass('#4fb04f', '#46a346'),
      jump: grass('#4fb04f', '#46a346'),
      portal: grass('#4fb04f', '#46a346'),
      force: { color: '#7cc9b4', color2: '#71bfaa', tex: 'grass', roughness: 0.9, metalness: 0 },
    },
    cliff: { color: '#c9cbc0', tex: 'plain', roughness: 1, metalness: 0, img: 'mossyRock', imgScale: 3.2 },
    wallSide: { color: '#c3c8b6', tex: 'plain', roughness: 1, metalness: 0, img: 'mossyStoneWall', imgScale: 2 },
    skirt: { color: '#bfc2b6', tex: 'plain', roughness: 1, metalness: 0, img: 'mossyRock', imgScale: 3.2 },
    bottom: { color: '#3a3026', tex: 'plain', roughness: 1, metalness: 0 },
    rail: { color: '#a07a58', tex: 'plain', roughness: 0.95, metalness: 0, img: 'barkBrown', imgScale: 1.4 },
    railPost: { color: '#6a4a30', tex: 'plain', roughness: 0.9, metalness: 0 },
    waterSurface: { color: '#4b9c86', opacity: 0.8, emissive: '#0a3a2e', emissiveIntensity: 0.22 },
    flag: '#ffcf2e',
    cupRing: '#ffffff',
    bumper: ['#d6382a', '#fff1dc'],
    spinner: '#8a5a33',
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
    groundDepth: 6,
    sky: ['#2c7cd0', '#9fcdee', '#f8dcab'],
    fog: { color: '#ecd4aa', near: 70, far: 250 },
    hemi: { sky: '#fff1d8', ground: '#b98a52', intensity: 0.95 },
    sun: { color: '#fff0d4', intensity: 2.9 },
    ambient: 0.22,
    surfaces: {
      grass: grass('#69b450', '#60a849'),
      tee: { color: '#9ed880', color2: '#93cd75', tex: 'tee', roughness: 0.9, metalness: 0 },
      cup: grass('#69b450', '#60a849'),
      sand: { color: '#f0c87f', color2: '#e8bd72', tex: 'sand', roughness: 1, metalness: 0 },
      ice: { color: '#f7f2e8', color2: '#efe8da', tex: 'ice', roughness: 0.18, metalness: 0.05 },
      water: { color: '#0f5f68', color2: '#0d5760', tex: 'plain', roughness: 0.6, metalness: 0 },
      wall: { color: '#f1d9b6', tex: 'plain', roughness: 1, metalness: 0, img: 'sandstoneBlocks', imgScale: 2 },
      boost: grass('#69b450', '#60a849'),
      jump: grass('#69b450', '#60a849'),
      portal: grass('#69b450', '#60a849'),
      force: { color: '#e0c58e', color2: '#d8bb82', tex: 'sand', roughness: 0.9, metalness: 0 },
    },
    cliff: { color: '#f2c9a5', tex: 'plain', roughness: 1, metalness: 0, img: 'redSandstone', imgScale: 3 },
    wallSide: { color: '#f6dcb8', tex: 'plain', roughness: 1, metalness: 0, img: 'sandstoneBlocks', imgScale: 2 },
    skirt: { color: '#eec3a0', tex: 'plain', roughness: 1, metalness: 0, img: 'redSandstone', imgScale: 3 },
    bottom: { color: '#7a4a2a', tex: 'plain', roughness: 1, metalness: 0 },
    rail: { color: '#c39a6b', tex: 'plain', roughness: 0.85, metalness: 0 },
    railPost: { color: '#8f6a43', tex: 'plain', roughness: 0.85, metalness: 0 },
    waterSurface: { color: '#3ad2c6', opacity: 0.78, emissive: '#0c5c63', emissiveIntensity: 0.25 },
    flag: '#e8402f',
    cupRing: '#ffffff',
    bumper: ['#5f9a4b', '#ffcf3a'],
    spinner: '#a8743f',
    slider: '#9a6a3a',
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
    alpine: true,
    groundDepth: 7,
    sky: ['#2f6fc4', '#9cc6ee', '#eef5ff'],
    fog: { color: '#dde8f4', near: 80, far: 300 },
    hemi: { sky: '#eef5ff', ground: '#9aaac0', intensity: 1.05 },
    sun: { color: '#fff4e6', intensity: 2.5 },
    ambient: 0.3,
    surfaces: {
      grass: turf('#4c9c5e', '#45935a'),
      tee: turf('#8ad49c', '#8ad49c'),
      cup: turf('#4c9c5e', '#45935a'),
      // nieve profunda (`:`): frena como la arena
      sand: { color: '#e6ecf4', color2: '#e1e8f1', tex: 'sand', roughness: 0.85, metalness: 0, proc: 'snow', imgScale: 3 },
      ice: { color: '#d6f1ff', color2: '#cbeafb', tex: 'ice', roughness: 0.06, metalness: 0.1, proc: 'iceSheet', imgScale: 4 },
      water: { color: '#1d4f78', color2: '#1a4870', tex: 'plain', roughness: 0.5, metalness: 0 },
      wall: { color: '#c9d2de', tex: 'plain', roughness: 1, metalness: 0, img: 'rockFace', imgScale: 2.5, desat: 0.8 },
      boost: turf('#4c9c5e', '#45935a'),
      jump: turf('#4c9c5e', '#45935a'),
      portal: turf('#4c9c5e', '#45935a'),
      force: { color: '#e6ecf4', color2: '#e1e8f1', tex: 'sand', roughness: 0.9, metalness: 0, proc: 'snow', imgScale: 3 },
    },
    cliff: { color: '#d3dbe6', tex: 'plain', roughness: 1, metalness: 0, img: 'rockFace', imgScale: 4, desat: 0.8 },
    wallSide: { color: '#bfc9d6', tex: 'plain', roughness: 1, metalness: 0, img: 'rockFace', imgScale: 2.5, desat: 0.8 },
    skirt: { color: '#ccd5e1', tex: 'plain', roughness: 1, metalness: 0, img: 'rockFace', imgScale: 4, desat: 0.8 },
    bottom: { color: '#5b6677', tex: 'plain', roughness: 1, metalness: 0 },
    rail: { color: '#9a6a48', tex: 'plain', roughness: 0.95, metalness: 0, img: 'barkBrown', imgScale: 1.4 },
    railPost: { color: '#5c3b26', tex: 'plain', roughness: 0.9, metalness: 0 },
    waterSurface: { color: '#86d0f2', opacity: 0.82, emissive: '#1c5a80', emissiveIntensity: 0.18 },
    flag: '#e8402f',
    cupRing: '#ffffff',
    bumper: ['#d6382a', '#fff6ec'],
    spinner: '#7a5236',
    slider: '#a9dcf5',
    boost: '#ffcf33',
    jump: '#ff5a3c',
    portal: ['#ff7a3d', '#3dd6ff'],
    force: '#ffffff',
    bloom: 0.2,
  },
};
