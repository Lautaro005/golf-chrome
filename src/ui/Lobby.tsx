// Sala de espera: código / link para invitar, jugadores y configuración (la edita el anfitrión).

import { useState } from 'react';
import { play } from '../audio/sfx';
import { useApp } from '../state/store';
import { copyText, inviteLink, leaveRoom, roomPassword } from './actions';
import { BallIcon, BallPicker, slotColor } from './common';
import { SettingsFields } from './Menu';

export function Lobby() {
  const room = useApp((s) => s.room);
  const session = useApp((s) => s.session);
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const toast = useApp((s) => s.toast);
  const [showBalls, setShowBalls] = useState(false);
  if (!room || !session) return null;
  const isHost = session.isHost;
  const offline = session.opts.mode === 'offline';
  const link = inviteLink(room.code, roomPassword());
  const copy = async (text: string, what: string) => {
    if (await copyText(text)) toast(`${what} copiado`, 'good');
  };
  return (
    <div className="screen lobby">
      <div className="lobby-grid">
        <div className="panel lobby-main">
          <div className="lobby-head">
            <div>
              <span className="label">{offline ? 'Práctica sin conexión' : 'Código de sala'}</span>
              {!offline && (
                <button className="room-code" onClick={() => copy(room.code, 'Código')} title="Copiar código">
                  {room.code}
                </button>
              )}
              {offline && <h2>Modo práctica</h2>}
            </div>
            {!offline && (
              <button className="btn" onClick={() => copy(link, 'Link de invitación')}>
                Copiar link de invitación
              </button>
            )}
          </div>
          {!offline && roomPassword() && <p className="hint">La sala tiene contraseña; el link ya la incluye.</p>}

          <h3>
            Jugadores <span className="muted">{room.players.length}/{room.settings.maxPlayers}</span>
          </h3>
          <ul className="player-list">
            {room.players.map((p) => (
              <li key={p.id} style={{ borderColor: slotColor(p.slot) }}>
                <BallIcon id={p.ball} size={30} />
                <span className="pname">{p.name}</span>
                {p.isHost && <span className="tag">anfitrión</span>}
                {p.id === session.client.selfId && <span className="tag me">vos</span>}
              </li>
            ))}
            {!offline && room.players.length < 2 && <li className="empty">Compartí el código o el link para que entren tus amigos…</li>}
          </ul>

          <div className="lobby-me">
            <button className="btn ghost" onClick={() => setShowBalls((v) => !v)}>
              <BallIcon id={profile.ball} size={22} /> Cambiar pelota
            </button>
          </div>
          {showBalls && (
            <BallPicker
              value={profile.ball}
              onChange={(ball) => {
                setProfile({ ball });
                setShowBalls(false);
              }}
            />
          )}
        </div>

        <div className="panel lobby-settings">
          <h3>Configuración {isHost ? '' : <span className="muted">(la elige el anfitrión)</span>}</h3>
          <SettingsFields s={room.settings} disabled={!isHost} onChange={(p) => session.host?.updateSettings(p)} />
          <div className="lobby-actions">
            <button className="btn ghost" onClick={leaveRoom}>
              Salir
            </button>
            {isHost ? (
              <button
                className="btn primary big"
                onClick={() => {
                  play('go', 0.7);
                  session.host?.startMatch();
                }}
              >
                Empezar partida
              </button>
            ) : (
              <div className="waiting">Esperando que el anfitrión empiece…</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
