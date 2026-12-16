// Paletas visuales por mapa. Cambiar colores acá cambia el look de todo el mapa.

import type { Surface } from '../game/levels/layout';
import type { ThemeId } from '../game/levels/types';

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
}

export interface ThemePalette {
  id: ThemeId;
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

export const THEMES: Record<ThemeId, ThemePalette> = {
  valle: {
    id: 'valle',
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
    cliff: { color: '#8a5a36', tex: 'plain', roughness: 1, metalness: 0 },
    wallSide: { color: '#2a7a35', tex: 'hedge', roughness: 1, metalness: 0 },
    skirt: { color: '#7b5233', tex: 'plain', roughness: 1, metalness: 0 },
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
};
