import { t } from '../../i18n';
import { RULES } from '../constants';
import type { PlayerPublic, RoomState } from './protocol';

/** Tope de golpes del hoyo: 12, o par + 5 en los hoyos largos (par 8 → 13). */
export function maxStrokesFor(par: number): number {
  return Math.max(RULES.maxStrokes, par + 5);
}

/**
 * Tiempo por hoyo recomendado (s) para un mapa con hoyos de hasta `maxPar`: 1:30 hasta par 5 y
 * +25 % por cada golpe de par extra. La sala sólo lo usa para avisar: se juega con el tiempo elegido.
 */
export function recommendedTime(maxPar: number): number {
  return Math.round((RULES.defaultTimeLimit * (1 + Math.max(0, maxPar - 5) * 0.25)) / 15) * 15;
}

/** Puntaje si se acabó el tiempo sin embocar: golpes + 2 (mínimo par + 2, máximo el tope del hoyo). */
export function timeoutScore(strokes: number, par: number): number {
  return Math.min(maxStrokesFor(par), Math.max(strokes + RULES.timeoutPenalty, par + RULES.timeoutPenalty));
}

/** Puntaje asignado a hoyos que un jugador no jugó (entró tarde). */
export function missedScore(par: number): number {
  return Math.min(maxStrokesFor(par), par + 3);
}

export function scoreLabel(strokes: number, par: number): string {
  if (strokes === 1) return t('¡Hoyo en uno!', 'Hole in one!');
  const d = strokes - par;
  if (d <= -3) return t('Albatros', 'Albatross');
  if (d === -2) return t('Águila', 'Eagle');
  if (d === -1) return 'Birdie';
  if (d === 0) return 'Par';
  if (d === 1) return 'Bogey';
  if (d === 2) return t('Doble bogey', 'Double bogey');
  if (d === 3) return 'Triple bogey';
  return `+${d}`;
}

export function relToPar(total: number, parTotal: number): string {
  const d = total - parTotal;
  if (d === 0) return 'E';
  return d > 0 ? `+${d}` : `${d}`;
}

export interface Standing {
  player: PlayerPublic;
  total: number;
  parTotal: number;
  played: number;
  rank: number;
}

/** Tabla ordenada: menor total gana; empates comparten puesto. */
export function standings(room: RoomState, pars: number[]): Standing[] {
  const rows = room.players.map((p) => {
    const sc = room.scores[p.id] ?? [];
    let total = 0;
    let parTotal = 0;
    let played = 0;
    sc.forEach((v, i) => {
      if (v !== null && v !== undefined) {
        total += v;
        parTotal += pars[i] ?? 0;
        played++;
      }
    });
    return { player: p, total, parTotal, played, rank: 0 };
  });
  rows.sort((a, b) => a.total - a.parTotal - (b.total - b.parTotal) || a.total - b.total || a.player.slot - b.player.slot);
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && prev.total - prev.parTotal === r.total - r.parTotal && prev.total === r.total ? prev.rank : i + 1;
  });
  return rows;
}
