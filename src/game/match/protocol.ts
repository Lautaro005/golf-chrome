// Mensajes entre host y clientes. El host es autoritativo: los clientes solo mandan intenciones
// (hello, swing, reset, prof) y el host responde con estado (room), posiciones (snap) y eventos (evt).

import type { CourseId } from '../levels/types';

export type Channel = 'hello' | 'room' | 'snap' | 'evt' | 'swing' | 'reset' | 'prof' | 'kick' | 'chat';

export interface RoomSettings {
  courseId: CourseId;
  /** Cantidad de hoyos a jugar (9-25). */
  holeCount: number;
  order: 'seq' | 'random';
  /** Segundos por hoyo. */
  timeLimit: number;
  /** Colisión entre pelotas. */
  collisions: boolean;
  maxPlayers: number;
  /** Tutorial guiado (solo sin conexión): sin reloj ni tope de golpes. */
  tutorial?: boolean;
}

export interface PlayerPublic {
  id: string;
  slot: number;
  name: string;
  ball: string;
  isHost: boolean;
}

export type Phase = 'lobby' | 'intro' | 'play' | 'results' | 'final';

export interface PlayerHole {
  strokes: number;
  done: boolean;
  holed: boolean;
  /** Cómo terminó si no embocó. */
  end?: 'timeout' | 'max' | 'missed';
}

export interface RoomState {
  v: number;
  code: string;
  hostId: string;
  settings: RoomSettings;
  players: PlayerPublic[];
  phase: Phase;
  /** Posición dentro de holeOrder. */
  holeIdx: number;
  /** Índices de hoyos del curso en el orden de esta partida. */
  holeOrder: number[];
  /** Tiempo restante de la fase actual (ms) al momento de enviar. */
  remainingMs: number;
  /** Puntaje final por hoyo jugado (null = todavía no). */
  scores: Record<string, (number | null)[]>;
  /** Estado del hoyo actual por jugador. */
  cur: Record<string, PlayerHole>;
  /** Se incrementa en cada partida nueva. */
  matchId: number;
  seq: number;
}

/** Estado compacto de una pelota: [slot, x, y, z, vx, vy, vz, estado, contadorTeleport]. */
export type SnapBall = [number, number, number, number, number, number, number, number, number];

export interface Snap {
  m: number;
  h: number;
  /** Tiempo de simulación del hoyo (s). */
  t: number;
  b: SnapBall[];
}

export const STATUS_CODE = { rest: 0, moving: 1, oob: 2, holed: 3 } as const;
export const STATUS_FROM_CODE = ['rest', 'moving', 'oob', 'holed'] as const;

export type GameEvent =
  | { type: 'shot'; slot: number; p: number }
  | { type: 'bounce'; slot: number; s: number }
  | { type: 'bumper' | 'boost' | 'jump' | 'portal' | 'respawn' | 'geyser' | 'load' | 'fire' | 'flume' | 'blast'; slot: number }
  | { type: 'oob'; slot: number; water: boolean }
  | { type: 'holed'; slot: number; strokes: number; par: number }
  | { type: 'maxed'; slot: number }
  | { type: 'timeup' }
  | { type: 'join' | 'leave'; name: string }
  | { type: 'chat'; slot: number; text: string };

export interface HelloMsg { v: number; name: string; ball: string }
export interface SwingMsg { dx: number; dz: number; p: number }
export interface ProfileMsg { name: string; ball: string }
export interface KickMsg { reason: 'full' | 'version' | 'kicked' | 'closed' }
export interface ChatMsg { text: string }

export const DEFAULT_SETTINGS: RoomSettings = {
  courseId: 'valle',
  holeCount: 9,
  order: 'seq',
  timeLimit: 90,
  collisions: true,
  maxPlayers: 8,
};
