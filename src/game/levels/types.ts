// Tipos del formato de niveles. Ver CLAUDE.md → "Cómo diseñar un hoyo" para la leyenda completa.

export type Dir = 'N' | 'E' | 'S' | 'W';
/** 'tutorial' es el hoyo guiado: no aparece en la lista de mapas. */
export type CourseId = 'valle' | 'orbita' | 'bosque' | 'desierto' | 'cumbres' | 'tutorial';
export type ThemeId = 'valle' | 'orbita' | 'bosque' | 'desierto' | 'cumbres';

/**
 * Entidades extra que no entran en un carácter del mapa. Se ubican con "marcadores":
 * letras mayúsculas libres (A-G, I, K-O, R, T-Z) dibujadas en `tiles`. Un marcador es piso
 * normal; la entidad usa el centroide de todas las celdas con esa letra.
 */
export type EntityDef =
  | {
      type: 'spinner';
      /** Marcador del centro de giro. */
      at: string;
      /** Largo total de cada barra (diámetro). */
      length: number;
      /** Velocidad angular (rad/s). Negativo = sentido horario. */
      speed: number;
      /** Cantidad de barras cruzadas (1 = una barra, 2 = cruz...). */
      arms?: number;
      phase?: number;
    }
  | {
      type: 'slider';
      /** Va y viene entre el centroide de `from` y el de `to`. */
      from: string;
      to: string;
      /** Tamaño [ancho X, alto, profundidad Z]. */
      size: [number, number, number];
      /** Período completo ida y vuelta (s). */
      period: number;
      phase?: number;
    }
  | {
      type: 'force';
      /** Todas las celdas con este marcador empujan la pelota. */
      cells: string;
      dir: Dir;
      /** Aceleración (u/s²). */
      strength: number;
    }
  | {
      type: 'bumper';
      at: string;
      radius?: number;
    };

/** Una mod del terreno (cuenco o loma) aplicada a los vértices del piso. */
export interface TerrainMod {
  type: 'bowl' | 'hill';
  at: string;
  radius: number;
  depth: number;
}

export interface HoleDef {
  name: string;
  par: number;
  /** Mapa ASCII. Cada carácter = 1×1 unidades. Filas = eje Z (hacia abajo), columnas = eje X. */
  tiles: string[];
  /** Capa de alturas opcional, mismo tamaño. '0'-'9' niveles, '-' rampa en X, '|' rampa en Z. */
  heights?: string[];
  entities?: EntityDef[];
  mods?: TerrainMod[];
  /** Dirección de salida forzada de los portales (si no, conserva la dirección de entrada). */
  portalExit?: { P?: Dir; Q?: Dir };
  /** Consejo corto que se muestra en la intro del hoyo. */
  tip?: string;
}

export interface CourseDef {
  id: CourseId;
  name: string;
  tagline: string;
  description: string;
  theme: ThemeId;
  holes: HoleDef[];
}
