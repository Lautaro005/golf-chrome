// HUD de la partida: info del hoyo, reloj, jugadores, medidor de potencia, espectador,
// intro del hoyo, resultados, tabla (Tab) y menú de pausa (Esc).

import { useEffect, useRef, useState } from 'react';
import { play } from '../audio/sfx';
import type { HoleInfo } from '../game/match/ClientController';
import type { RoomState } from '../game/match/protocol';
import { holeTimeScale, scoreLabel } from '../game/match/scoring';
import type { Session } from '../net/session';
import { powerColor } from '../render/AimGuide';
import { view } from '../render/viewState';
import { useApp } from '../state/store';
import { copyText, inviteLink, leaveRoom, roomPassword } from './actions';
import { BallIcon, fmtTime, slotColor, useTick } from './common';
import { parsOf, Scoreboard } from './Scoreboard';
import { TutorialComplete, TutorialGuide } from './Tutorial';
import { RotateHint, TouchControls } from './TouchControls';
import { Icon } from './icons';

function useHoleInfo(session: Session): HoleInfo | null {
  const room = useApp((s) => s.room);
  void room; // re-render al cambiar la sala
  return session.client.hole;
}

/** Sonidos de cambio de fase y cuenta regresiva de los últimos 10 s. */
function usePhaseSounds(session: Session, room: RoomState) {
  const last = useRef({ phase: room.phase, sec: -1 });
  useEffect(() => {
    if (last.current.phase !== room.phase) {
      if (room.phase === 'play') play('go', 0.8);
      last.current.phase = room.phase;
    }
  }, [room.phase]);
  useEffect(() => {
    const id = setInterval(() => {
      const r = session.client.room;
      if (!r || r.phase !== 'play') return;
      const s = Math.ceil(session.client.phaseRemainingMs() / 1000);
      if (s !== last.current.sec) {
        last.current.sec = s;
        if (s <= 10 && s > 0) play('tick', s <= 3 ? 0.9 : 0.5);
      }
    }, 100);
    return () => clearInterval(id);
  }, [session]);
}

function TopBar({ session, room, hole }: { session: Session; room: RoomState; hole: HoleInfo }) {
  useTick(250);
  const me = session.client.me;
  const cur = me ? room.cur[me.id] : undefined;
  const rem = session.client.phaseRemainingMs();
  const total = room.settings.timeLimit * holeTimeScale(hole.def.par) * 1000;
  const urgent = room.phase === 'play' && rem < 15000;
  const tutorial = !!room.settings.tutorial;
  return (
    <div className={'hud-top' + (tutorial ? ' tutorial' : '')}>
      {tutorial ? (
        <div />
      ) : (
        <div className="hud-card hole-card">
          <span className="label">
            Hoyo {room.holeIdx + 1}/{room.holeOrder.length}
          </span>
          <strong>{hole.def.name}</strong>
          <span className="par">Par {hole.def.par}</span>
        </div>
      )}
      {tutorial ? (
        <div className="hud-card timer tut-timer">
          <span className="label">Tutorial</span>
          <span>Sin reloj</span>
        </div>
      ) : (
      <div className={'hud-card timer' + (urgent ? ' urgent' : '')}>
        <span className="time">{room.phase === 'play' ? fmtTime(rem) : room.phase === 'intro' ? fmtTime(total) : '0:00'}</span>
        {room.phase === 'play' && (
          <div className="timebar">
            <div style={{ width: `${Math.min(100, (rem / total) * 100)}%` }} />
          </div>
        )}
      </div>
      )}
      <div className="hud-card strokes-card">
        <span className="label">Golpes</span>
        <strong className="strokes">{cur?.strokes ?? 0}</strong>
      </div>
    </div>
  );
}

function PlayersMini({ room, selfId }: { room: RoomState; selfId: string }) {
  return (
    <div className="hud-players">
      {room.players.map((p) => {
        const c = room.cur[p.id];
        return (
          <div key={p.id} className={'hud-player' + (p.id === selfId ? ' me' : '') + (c?.done ? ' done' : '')}>
            <span className="swatch" style={{ background: slotColor(p.slot) }} />
            <BallIcon id={p.ball} size={16} />
            <span className="pname">{p.name}</span>
            <span className="pstat">{c?.holed ? '⛳ ' + c.strokes : c?.done ? '✕ ' + c.strokes : c?.strokes ?? 0}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Medidor de potencia (se actualiza por rAF, sin re-render de React). */
function PowerMeter() {
  const wrap = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const pct = useRef<HTMLSpanElement>(null);
  const reset = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const a = view.aim;
      const p = a.charging ? (a.source === 'swing' ? a.pull : a.power) : 0;
      if (wrap.current) wrap.current.classList.toggle('on', a.charging);
      if (fill.current) {
        fill.current.style.width = `${p * 100}%`;
        fill.current.style.background = '#' + powerColor(p).getHexString();
      }
      if (pct.current) pct.current.textContent = a.charging ? (a.source === 'swing' ? 'Empujá hacia adelante' : `${Math.round(p * 100)}%`) : '';
      if (reset.current) {
        const k = view.resetHoldStart ? Math.min(1, (performance.now() - view.resetHoldStart) / 700) : 0;
        reset.current.style.opacity = k > 0 ? '1' : '0';
        reset.current.style.setProperty('--k', String(k));
      }
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <>
      <div className="power" ref={wrap}>
        <div className="power-bar">
          <div ref={fill} className="power-fill" />
        </div>
        <span ref={pct} className="power-pct" />
      </div>
      <div className="reset-hold" ref={reset}>
        <div className="reset-ring" />
        <span>Volviendo… +1</span>
      </div>
    </>
  );
}

function Hints() {
  const [open, setOpen] = useState(true);
  const mode = useApp((s) => s.prefs.controlMode);
  const input = useApp((s) => s.input);
  useEffect(() => {
    const t = setTimeout(() => setOpen(false), 14000);
    return () => clearTimeout(t);
  }, []);
  const items: [string[], string][] =
    input === 'pad'
      ? [
          [['A'], 'medidor'],
          [['RT'], 'fuerza con el gatillo'],
          [['Stick izq.'], 'apuntar'],
          [['Stick der.'], 'cámara'],
          [['Y'], 'vista aérea'],
          [['X'], 'reiniciar (+1)'],
          [['Select'], 'puntajes'],
          [['Start'], 'menú'],
        ]
      : input === 'touch'
        ? [
            [['1 dedo'], 'arrastrá hacia atrás y soltá'],
            [['2 dedos'], 'girar la cámara'],
            [['Pellizcar'], 'zoom'],
          ]
        : [
            [['Click'], mode === 'drag' ? 'arrastrá hacia atrás y soltá' : 'atrás y empujá'],
            [['Espacio'], 'medidor'],
            [['A', 'D'], 'apuntar'],
            [['Rueda'], 'zoom'],
            [['F'], 'vista aérea'],
            [['R'], 'reiniciar (+1)'],
            [['Tab'], 'puntajes'],
            [['Esc'], 'menú'],
          ];
  return (
    <div className={'hints' + (open ? ' open' : '')} onClick={() => setOpen((v) => !v)}>
      {open ? (
        items.map(([keys, what]) => (
          <span key={what}>
            {keys.map((k) => (
              <kbd key={k}>{k}</kbd>
            ))}{' '}
            {what}
          </span>
        ))
      ) : (
        <span>
          <kbd>?</kbd> controles
        </span>
      )}
    </div>
  );
}

function SpectatorBanner({ room, session }: { room: RoomState; session: Session }) {
  const spectateSlot = useApp((s) => s.spectateSlot);
  const me = session.client.me;
  if (!me || room.phase !== 'play' || !room.cur[me.id]?.done) return null;
  const target = spectateSlot !== null ? session.client.playerBySlot(spectateSlot) : undefined;
  const mine = room.cur[me.id];
  const cycle = (d: number) => window.dispatchEvent(new KeyboardEvent('keydown', { code: d < 0 ? 'KeyQ' : 'KeyE' }));
  return (
    <div className="spectator">
      <div className="spec-status">
        {mine.holed ? `Embocaste en ${mine.strokes} · ${scoreLabel(mine.strokes, session.client.hole?.def.par ?? 3)}` : 'Terminaste este hoyo'}
      </div>
      {target ? (
        <div className="spec-bar">
          <button className="icon-btn" onClick={() => cycle(-1)} aria-label="Anterior">
            ‹
          </button>
          <span>
            Mirando a <b style={{ color: slotColor(target.slot) }}>{target.name}</b>
          </span>
          <button className="icon-btn" onClick={() => cycle(1)} aria-label="Siguiente">
            ›
          </button>
        </div>
      ) : (
        <div className="spec-bar">Esperando el resto…</div>
      )}
      <small>Modo espectador · Q/E cambiar · F vista aérea</small>
    </div>
  );
}

function WaitBall({ session, room }: { session: Session; room: RoomState }) {
  useTick(200);
  const me = session.client.me;
  if (!me || room.phase !== 'play' || room.cur[me.id]?.done) return null;
  const b = session.client.latestBall(me.slot);
  if (!b || b.status === 'rest') return null;
  return <div className="wait-ball">{b.status === 'oob' ? '¡Uy!' : ''}</div>;
}

function IntroBanner({ room, hole, session }: { room: RoomState; hole: HoleInfo; session: Session }) {
  useTick(200);
  const rem = session.client.phaseRemainingMs();
  const n = Math.ceil(rem / 1000);
  return (
    <div className="intro">
      <div className="intro-card">
        <span className="label">
          Hoyo {room.holeIdx + 1} de {room.holeOrder.length}
        </span>
        <h2>{hole.def.name}</h2>
        <div className="intro-meta">
          {!room.settings.tutorial && <span>Par {hole.def.par}</span>}
          <span>{room.settings.tutorial ? 'Sin reloj' : `⏱ ${fmtTime(room.settings.timeLimit * holeTimeScale(hole.def.par) * 1000)}`}</span>
        </div>
        {hole.def.tip && <p className="tip">{hole.def.tip}</p>}
        <div className="count">{n > 0 ? n : '¡Ya!'}</div>
      </div>
    </div>
  );
}

function ResultsPanel({ room, session }: { room: RoomState; session: Session }) {
  useTick(250);
  const pars = parsOf(room);
  const par = pars[room.holeIdx];
  const rows = room.players
    .map((p) => ({ p, c: room.cur[p.id], v: room.scores[p.id]?.[room.holeIdx] ?? null }))
    .sort((a, b) => (a.v ?? 99) - (b.v ?? 99));
  const last = room.holeIdx >= room.holeOrder.length - 1;
  const rem = Math.ceil(session.client.phaseRemainingMs() / 1000);
  return (
    <div className="results">
      <div className="panel results-card">
        <span className="label">Hoyo {room.holeIdx + 1} · Par {par}</span>
        <h2>Resultados</h2>
        <ul>
          {rows.map(({ p, c, v }, i) => (
            <li key={p.id} className={p.id === session.client.selfId ? 'me' : ''}>
              <span className="rk">{i + 1}</span>
              <span className="swatch" style={{ background: slotColor(p.slot) }} />
              <BallIcon id={p.ball} size={22} />
              <span className="pname">{p.name}</span>
              <span className="res-label">{v === null ? '—' : c?.holed ? scoreLabel(v, par) : c?.end === 'timeout' ? 'Sin tiempo' : c?.end === 'max' ? 'Máximo' : ''}</span>
              <strong>{v ?? '—'}</strong>
            </li>
          ))}
        </ul>
        <p className="results-next">{last ? `Resultado final en ${rem}…` : `Siguiente hoyo en ${rem}…`}</p>
      </div>
    </div>
  );
}

export function FinalPanel({ session }: { session: Session }) {
  const room = useApp((s) => s.room);
  if (!room) return null;
  const pars = parsOf(room);
  const selfId = session.client.selfId;
  const totals = room.players
    .map((p) => {
      const sc = room.scores[p.id] ?? [];
      const total = sc.reduce<number>((a, v) => a + (v ?? 0), 0);
      return { p, total };
    })
    .sort((a, b) => a.total - b.total);
  const podium = totals.slice(0, 3);
  const parTotal = pars.reduce((a, b) => a + b, 0);
  return (
    <div className="final">
      <div className="panel final-card">
        <h2>¡Fin de la partida!</h2>
        <div className="podium">
          {[1, 0, 2].map((i) =>
            podium[i] ? (
              <div key={i} className={`step s${i + 1}`}>
                <BallIcon id={podium[i].p.ball} size={i === 0 ? 64 : 48} />
                <span className="pname">{podium[i].p.name}</span>
                <span className="ptotal">
                  {podium[i].total} <small>({podium[i].total - parTotal >= 0 ? '+' : ''}{podium[i].total - parTotal})</small>
                </span>
                <div className="block">{i + 1}</div>
              </div>
            ) : null,
          )}
        </div>
        <Scoreboard room={room} selfId={selfId} />
        <div className="final-actions">
          <button className="btn ghost" onClick={leaveRoom}>
            Salir al menú
          </button>
          {session.isHost ? (
            <>
              <button className="btn" onClick={() => session.host?.backToLobby()}>
                Volver a la sala
              </button>
              <button className="btn primary" onClick={() => session.host?.startMatch()}>
                Jugar otra vez
              </button>
            </>
          ) : (
            <span className="waiting">Esperando al anfitrión…</span>
          )}
        </div>
      </div>
    </div>
  );
}

function PauseMenu({ session, room }: { session: Session; room: RoomState }) {
  const set = useApp((s) => s.set);
  const toast = useApp((s) => s.toast);
  const offline = session.opts.mode === 'offline';
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && set({ menuOpen: false })}>
      <div className="panel pause">
        <h2>Menú</h2>
        <p className="muted">La partida sigue corriendo para todos.</p>
        <button className="btn primary wide" onClick={() => set({ menuOpen: false })}>
          Volver al juego
        </button>
        {!offline && (
          <button
            className="btn wide"
            onClick={async () => {
              if (await copyText(inviteLink(room.code, roomPassword()))) toast('Link copiado', 'good');
            }}
          >
            Copiar link de invitación ({room.code})
          </button>
        )}
        <button className="btn wide" onClick={() => set({ settingsOpen: true })}>
          Ajustes
        </button>
        <button className="btn wide" onClick={() => set({ helpOpen: true })}>
          Cómo jugar
        </button>
        {session.isHost && (
          <button
            className="btn wide"
            onClick={() => {
              session.host?.backToLobby();
              set({ menuOpen: false });
            }}
          >
            Terminar partida y volver a la sala
          </button>
        )}
        <button className="btn danger wide" onClick={leaveRoom}>
          {session.isHost && !offline ? 'Cerrar sala y salir' : 'Salir al menú'}
        </button>
      </div>
    </div>
  );
}

export function Hud({ session }: { session: Session }) {
  const room = useApp((s) => s.room);
  const showScores = useApp((s) => s.showScores);
  const menuOpen = useApp((s) => s.menuOpen);
  const touch = useApp((s) => s.input === 'touch');
  const hole = useHoleInfo(session);
  usePhaseSounds(session, room!);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === '?') document.querySelector<HTMLElement>('.hints')?.click();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!room || !hole) return null;
  const selfId = session.client.selfId;
  const tutorial = !!room.settings.tutorial;
  return (
    <div className={'hud' + (touch ? ' touch' : '')}>
      <TopBar session={session} room={room} hole={hole} />
      {!tutorial && <PlayersMini room={room} selfId={selfId} />}
      {room.phase === 'play' && (
        <>
          <PowerMeter />
          {!tutorial && <SpectatorBanner room={room} session={session} />}
          <WaitBall session={session} room={room} />
          {tutorial ? <TutorialGuide session={session} /> : !touch && <Hints />}
          {touch && <TouchControls session={session} />}
        </>
      )}
      {touch && room.phase !== 'final' && <RotateHint />}
      {room.phase === 'intro' && <IntroBanner room={room} hole={hole} session={session} />}
      {room.phase === 'results' && (tutorial ? <TutorialComplete session={session} /> : <ResultsPanel room={room} session={session} />)}
      {showScores && (
        <div className="scores-overlay">
          <div className="panel">
            <h3>Puntajes</h3>
            <Scoreboard room={room} selfId={selfId} />
          </div>
        </div>
      )}
      <button className="hud-menu-btn icon-btn" onClick={() => useApp.getState().set({ menuOpen: true })} aria-label="Menú">
        <Icon name="menu" size={20} />
      </button>
      <button
        className="hud-scores-btn icon-btn"
        onPointerDown={() => useApp.getState().set({ showScores: true })}
        onPointerUp={() => useApp.getState().set({ showScores: false })}
        onPointerLeave={() => useApp.getState().set({ showScores: false })}
        aria-label="Puntajes"
      >
        <Icon name="list" size={20} />
      </button>
      {menuOpen && <PauseMenu session={session} room={room} />}
    </div>
  );
}
