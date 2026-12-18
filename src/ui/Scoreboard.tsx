// Tabla de puntajes (Tab) y la usada en resultados / final.

import { getCourse } from '../game/levels/courses';
import type { RoomState } from '../game/match/protocol';
import { maxStrokesFor, relToPar, standings } from '../game/match/scoring';
import { t } from '../i18n';
import { BallIcon, slotColor } from './common';

export function parsOf(room: RoomState): number[] {
  const course = getCourse(room.settings.courseId);
  return room.holeOrder.map((i) => course.holes[i]?.par ?? 3);
}

function cellClass(v: number, par: number) {
  if (v === 1) return 'ace';
  if (v < par) return 'under';
  if (v === par) return 'par';
  if (v >= maxStrokesFor(par)) return 'max';
  return 'over';
}

export function Scoreboard({ room, selfId, compact }: { room: RoomState; selfId: string; compact?: boolean }) {
  const pars = parsOf(room);
  const rows = standings(room, pars);
  const live = room.phase === 'play' || room.phase === 'intro';
  const parTotal = pars.reduce((a, b) => a + b, 0);
  return (
    <div className={'scoreboard' + (compact ? ' compact' : '')}>
      <table>
        <thead>
          <tr>
            <th className="pos">#</th>
            <th className="who">{t('Jugador', 'Player')}</th>
            {pars.map((_, i) => (
              <th key={i} className={i === room.holeIdx && room.phase !== 'final' ? 'current' : ''}>
                {i + 1}
              </th>
            ))}
            <th className="tot">Total</th>
            <th className="tot">±</th>
          </tr>
          <tr className="par-row">
            <th />
            <th className="who">Par</th>
            {pars.map((p, i) => (
              <th key={i}>{p}</th>
            ))}
            <th className="tot">{parTotal}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const sc = room.scores[r.player.id] ?? [];
            const cur = room.cur[r.player.id];
            return (
              <tr key={r.player.id} className={r.player.id === selfId ? 'me' : ''}>
                <td className="pos">{r.rank}</td>
                <td className="who">
                  <span className="swatch" style={{ background: slotColor(r.player.slot) }} />
                  <BallIcon id={r.player.ball} size={18} />
                  <span className="pname">{r.player.name}</span>
                </td>
                {pars.map((par, i) => {
                  const v = sc[i];
                  if (v !== null && v !== undefined) return <td key={i} className={cellClass(v, par)}>{v}</td>;
                  if (live && i === room.holeIdx && cur) {
                    return (
                      <td key={i} className="live">
                        {cur.strokes || '·'}
                      </td>
                    );
                  }
                  return <td key={i} className="empty">–</td>;
                })}
                <td className="tot">{r.total}</td>
                <td className="tot rel">{r.played ? relToPar(r.total, r.parTotal) : '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
