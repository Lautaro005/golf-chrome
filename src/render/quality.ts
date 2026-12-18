// Niveles de calidad gráfica. Cada uno dice qué partes del render se prenden; "auto" elige uno
// según la placa y baja solo si la partida no llega a un mínimo de cuadros por segundo.

import { useApp } from '../state/store';

export type QualityId = 'low' | 'medium' | 'high' | 'ultra';
export type QualityPref = 'auto' | QualityId;

export interface Quality {
  id: QualityId;
  /** Resolución mínima y máxima (píxeles reales por píxel de pantalla). */
  dpr: [number, number];
  /** Lado del mapa de sombras (0 = sin sombras en tiempo real, quedan las horneadas). */
  shadowMap: number;
  /** Relieve y rugosidad de las texturas, y mezcla de dos escalas para que no se repitan. */
  normals: boolean;
  /** Lado máximo de las texturas de superficie. */
  texSize: 512 | 1024;
  anisotropy: number;
  /** Posprocesado (contraste, viñeta); sin él, el suavizado de bordes lo hace el navegador. */
  post: boolean;
  bloom: boolean;
  /** Oclusión ambiental en pantalla: lo más caro de todo (medido: la mitad del tiempo de cuadro). */
  ao: null | { quality: 'performance' | 'low' | 'medium'; halfRes: boolean };
  msaa: number;
  /** Capas del pasto 3D de la cancha (0 = sólo textura). */
  turfShells: number;
  /** Multiplicador de árboles, rocas y arbustos. */
  scatter: number;
  /** Multiplicador de matas de pasto y flores. */
  meadow: number;
  /** Pastitos contra las barandas y las paredes. */
  fringe: boolean;
  /** Subdivisión de los acantilados (puntos por unidad). */
  cliffDetail: number;
}

export const QUALITY: Record<QualityId, Quality> = {
  low: {
    id: 'low', dpr: [0.6, 1], shadowMap: 0, normals: false, texSize: 512, anisotropy: 2,
    post: false, bloom: false, ao: null, msaa: 0, turfShells: 0, scatter: 0.45, meadow: 0.12, fringe: false, cliffDetail: 1,
  },
  medium: {
    id: 'medium', dpr: [0.75, 1.25], shadowMap: 1024, normals: true, texSize: 512, anisotropy: 4,
    post: false, bloom: false, ao: null, msaa: 0, turfShells: 0, scatter: 0.75, meadow: 0.4, fringe: true, cliffDetail: 1,
  },
  high: {
    id: 'high', dpr: [1, 1.5], shadowMap: 2048, normals: true, texSize: 1024, anisotropy: 8,
    post: true, bloom: true, ao: null, msaa: 4, turfShells: 8, scatter: 1.1, meadow: 1.4, fringe: true, cliffDetail: 2,
  },
  ultra: {
    id: 'ultra', dpr: [1, 1.75], shadowMap: 4096, normals: true, texSize: 1024, anisotropy: 16,
    post: true, bloom: true, ao: { quality: 'low', halfRes: true }, msaa: 4, turfShells: 14, scatter: 1.4, meadow: 2.4, fringe: true, cliffDetail: 3,
  },
};

export const QUALITY_ORDER: QualityId[] = ['low', 'medium', 'high', 'ultra'];

/** Placa de video según el navegador (vacío si no lo dice). */
export function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/** Nivel de arranque para "auto": conservador, porque después sólo puede bajar. */
export function guessQuality(gpu: string, touch: boolean, cores: number): QualityId {
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'low';
  if (touch) return /apple (gpu|a1[4-9]|m\d)|adreno \(tm\) (7|8)\d\d|immortalis|mali-g7[1-9]/.test(g) && cores >= 6 ? 'medium' : 'low';
  if (/apple m\d|rtx|radeon rx [5-9]|rx [67]\d{3}|arc\(tm\) [ab]\d/.test(g)) return 'high';
  if (/gtx 1[0-9]|quadro|radeon pro/.test(g)) return 'high';
  if (/intel|uhd|iris|vega|radeon\(tm\) graphics|mali|adreno/.test(g)) return /iris.*xe|arc/.test(g) ? 'medium' : cores >= 8 ? 'medium' : 'low';
  return 'medium';
}

/** Calidad que se está usando ahora (resuelve "auto"). */
export function useQuality(): Quality {
  const pref = useApp((s) => s.prefs.quality);
  const auto = useApp((s) => s.autoQuality);
  return QUALITY[pref === 'auto' ? auto : pref] ?? QUALITY.medium;
}

/** Resolución del canvas: la del nivel × el ajuste fino del jugador. */
export function useDpr(q: Quality): number {
  const scale = useApp((s) => s.prefs.renderScale);
  const [min, max] = q.dpr;
  return Math.max(0.4, Math.min(max, Math.max(min, window.devicePixelRatio || 1)) * scale);
}
