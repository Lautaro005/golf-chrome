// Tipos del formato de niveles. Ver CLAUDE.md → "Cómo diseñar un hoyo" para la leyenda completa.

export type Dir = 'N' | 'E' | 'S' | 'W';
/** 'tutorial' es el hoyo guiado: no aparece en la lista de mapas. */
export type CourseId = 'valle' | 'orbita' | 'bosque' | 'desierto' | 'cumbres' | 'volcan' | 'tutorial';
export type ThemeId = 'valle' | 'orbita' | 'bosque' | 'desierto' | 'cumbres' | 'volcan';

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
      /** Chorro intermitente (vapor): sopla `on` segundos cada `period`. */
      pulse?: { period: number; on: number; phase?: number };
    }
  | {
      type: 'bumper';
      at: string;
      radius?: number;
    }
  | {
      type: 'geyser';
      at: string;
      /** Cada cuánto escupe (s). */
      period: number;
      phase?: number;
      radius?: number;
      /** Marcador donde cae la pelota. Sin esto sólo la levanta y la corre. */
      to?: string;
      /** Segundos de vuelo hasta `to`. */
      flight?: number;
    }
  | {
      type: 'pendulum';
      at: string;
      /** Eje en el que se balancea (el ancho del paso). */
      axis: 'x' | 'z';
      /** Distancia entre las patas del pórtico. */
      span: number;
      period: number;
      phase?: number;
      radius?: number;
      length?: number;
    }
  | {
      type: 'boulder';
      /** Cuevas de donde sale y adonde llega. */
      from: string;
      to: string;
      /** Segundos que tarda en cruzar. */
      period: number;
      count?: number;
      phase?: number;
      radius?: number;
    }
  | {
      type: 'cannon';
      at: string;
      to: string;
      flight?: number;
    }
  | {
      type: 'flume';
      at: string;
      to: string;
      /** Puntos intermedios [x, z, nivel] en coordenadas del mapa. */
      via: [number, number, number][];
      speed?: number;
    }
  | {
      type: 'columns';
      /** Cada celda con este marcador es una columna. */
      cells: string;
      period: number;
      phase?: number;
      /** Atraso (s) por celda de distancia a la primera: hace una ola. */
      wave?: number;
    }
  | {
      type: 'turntable';
      at: string;
      radius: number;
      /** rad/s; negativo = al revés. */
      speed: number;
    }
  | {
      type: 'bombs';
      /** Marcadores donde cae una bomba, por turno. */
      at: string[];
      period: number;
      phase?: number;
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
