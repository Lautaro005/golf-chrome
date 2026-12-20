// Sala de espera: código / link para invitar, jugadores y configuración (la edita el anfitrión).

import { useEffect, useState } from 'react';
import { play } from '../audio/sfx';
import { t } from '../i18n';
import { ballName } from '../i18n/game';
import type { Session } from '../net/session';
import { useApp } from '../state/store';
import { copyText, inviteLink, leaveRoom, roomPassword } from './actions';
import { BallCarousel, BallIcon, slotColor } from './common';
import { SettingsPanel } from './Menu';

/** Estado de la conexión, una vez por segundo: cada jugador con quien hablamos por relay y si hay salida a internet. */
function useLinks(session: Session | null): { relayed: string[]; reachable: boolean } {
  const [st, setSt] = useState<{ relayed: string[]; reachable: boolean }>({ relayed: [], reachable: true });
  useEffect(() => {
    if (!session) return;
    const started = Date.now();
    const read = () => {
      const { transport: tr } = session;
      const relayed = tr.peers().filter((id) => tr.linkOf?.(id) === 'relay');
      // al principio todavía se está conectando
      const reachable = tr.reachable !== false || Date.now() - started < 12000;
      setSt((p) => (p.reachable === reachable && p.relayed.join() === relayed.join() ? p : { relayed, reachable }));
    };
    read();
    const id = setInterval(read, 1000);
    return () => clearInterval(id);
  }, [session]);
  return st;
}

export function Lobby() {
  const room = useApp((s) => s.room);
  const session = useApp((s) => s.session);
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const toast = useApp((s) => s.toast);
  const { relayed, reachable } = useLinks(session);
  if (!room || !session) return null;
  const isHost = session.isHost;
  const offline = session.opts.mode === 'offline';
  const link = inviteLink(room.code, roomPassword());
  const copy = async (text: string, done: string) => {
    if (await copyText(text)) toast(done, 'good');
  };
  return (
    <div className="screen lobby">
      <div className="lobby-grid">
        <div className="panel lobby-main">
          <div className="lobby-head">
            <div>
              <span className="label">{offline ? t('Práctica sin conexión', 'Offline practice') : t('Código de sala', 'Room code')}</span>
              {!offline && (
                <button className="room-code" onClick={() => copy(room.code, t('Código copiado', 'Code copied'))} title={t('Copiar código', 'Copy code')}>
                  {room.code}
                </button>
              )}
              {offline && <h2>{t('Modo práctica', 'Practice mode')}</h2>}
            </div>
            {!offline && (
              <button className="btn" onClick={() => copy(link, t('Link de invitación copiado', 'Invite link copied'))}>
                {t('Copiar link de invitación', 'Copy invite link')}
              </button>
            )}
          </div>
          {!offline && roomPassword() && <p className="hint">{t('La sala tiene contraseña; el link ya la incluye.', 'The room has a password; the link already includes it.')}</p>}

          {!reachable && <div className="error">{t('Sin salida a internet: nadie va a poder entrar a la sala hasta que vuelva.', 'No internet access: nobody will be able to join until it is back.')}</div>}

          <h3>
            {t('Jugadores', 'Players')} <span className="muted">{room.players.length}/{room.settings.maxPlayers}</span>
          </h3>
          <ul className="player-list">
            {room.players.map((p) => (
              <li key={p.id} style={{ borderColor: slotColor(p.slot) }}>
                <BallIcon id={p.ball} size={30} />
                <span className="pname">{p.name}</span>
                {relayed.includes(p.id) && (
                  <span className="tag" title={t('No se pudo conectar directo: la partida pasa por un servidor intermedio, con un poco más de demora.', 'A direct connection was not possible: the match goes through a server in between, with a bit more delay.')}>
                    {t('por relay', 'via relay')}
                  </span>
                )}
                {p.isHost && <span className="tag">{t('anfitrión', 'host')}</span>}
                {p.id === session.client.selfId && <span className="tag me">{t('vos', 'you')}</span>}
              </li>
            ))}
            {!offline && room.players.length < 2 && <li className="empty">{t('Compartí el código o el link para que entren tus amigos…', 'Share the code or the link so your friends can join…')}</li>}
          </ul>

          <div className="field lobby-me">
            <span className="field-head">
              {t('Tu pelota', 'Your ball')} <b>{ballName(profile.ball)}</b>
            </span>
            <BallCarousel value={profile.ball} onChange={(ball) => setProfile({ ball })} />
          </div>
        </div>

        <SettingsPanel className="lobby-settings" s={room.settings} disabled={!isHost} onChange={(p) => session.host?.updateSettings(p)}>
          {(fields) => (
            <>
              <h3>{t('Configuración', 'Match settings')} {isHost ? '' : <span className="muted">{t('(la elige el anfitrión)', '(chosen by the host)')}</span>}</h3>
              {fields}
              <div className="lobby-actions">
                <button className="btn ghost" onClick={leaveRoom}>
                  {t('Salir', 'Leave')}
                </button>
                {isHost ? (
                  <button
                    className="btn primary big"
                    onClick={() => {
                      play('go', 0.7);
                      session.host?.startMatch();
                    }}
                  >
                    {t('Empezar partida', 'Start match')}
                  </button>
                ) : (
                  <div className="waiting">{t('Esperando que el anfitrión empiece…', 'Waiting for the host to start…')}</div>
                )}
              </div>
            </>
          )}
        </SettingsPanel>
      </div>
    </div>
  );
}
