// Acciones de alto nivel de la UI: crear / unirse / salir de una sala, links de invitación.

import { play } from '../audio/sfx';
import { DEFAULT_SETTINGS, type RoomSettings } from '../game/match/protocol';
import { makeRoomCode, normalizeCode, Session, type EndReason, type NetMode } from '../net/session';
import { useApp } from '../state/store';

const END_TEXT: Record<EndReason, string | null> = {
  left: null,
  'host-left': 'El anfitrión cerró la sala.',
  'not-found': 'No se encontró la sala. Revisá el código (y la contraseña) o pedí un link nuevo.',
  full: 'La sala está llena.',
  version: 'La sala usa otra versión del juego. Actualicen la página los dos.',
  kicked: 'Te sacaron de la sala.',
  error: 'Se perdió la conexión.',
};

/** Modo de red según la URL: ?net=local usa BroadcastChannel (pestañas del mismo navegador). */
export function netModeFromUrl(): NetMode {
  const p = new URLSearchParams(location.search).get('net');
  return p === 'local' ? 'local' : 'online';
}

export function inviteLink(code: string, password?: string): string {
  const base = location.origin + location.pathname + location.search;
  const pw = password ? '&pw=' + encodeURIComponent(password) : '';
  return `${base}#join=${encodeURIComponent(code)}${pw}`;
}

/** Lee una invitación del fragmento (#join=CODE&pw=...). El fragmento nunca viaja al servidor. */
export function readInvite(): { code: string; password: string } | null {
  const h = location.hash.replace(/^#/, '');
  if (!h) return null;
  const p = new URLSearchParams(h);
  const code = normalizeCode(p.get('join') ?? '');
  if (!code) return null;
  return { code, password: p.get('pw') ?? '' };
}

export function clearInviteHash() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

function profile() {
  const p = useApp.getState().profile;
  return { name: p.name.trim() || 'Jugador', ball: p.ball };
}

function wire(session: Session) {
  const st = useApp.getState();
  session.client.onRoomChange((room) => useApp.getState().set({ room }));
  session.client.onEvent((e) => {
    if (e.type === 'join') {
      play('join', 0.6);
      useApp.getState().toast(`${e.name} entró a la sala`, 'info');
    } else if (e.type === 'leave') {
      useApp.getState().toast(`${e.name} salió de la sala`, 'info');
    }
  });
  session.onEnd((reason) => {
    const cur = useApp.getState();
    if (cur.session !== session) return;
    cur.set({ session: null, room: null, screen: 'menu', menuOpen: false, showScores: false, connecting: null, error: END_TEXT[reason] });
  });
  st.set({ session, room: session.client.room, screen: 'room', connecting: null, error: null, menuOpen: false });
}

export async function createRoom(settings: RoomSettings, password: string, mode: NetMode = netModeFromUrl()) {
  const st = useApp.getState();
  if (st.connecting) return;
  st.set({ connecting: mode === 'offline' ? 'Preparando práctica…' : 'Creando sala…', error: null });
  try {
    const code = makeRoomCode();
    const session = await Session.create({ mode, role: 'host', code, password: password || undefined, profile: profile(), settings });
    wire(session);
  } catch (err) {
    console.error(err);
    useApp.getState().set({ connecting: null, error: 'No se pudo crear la sala: ' + (err as Error).message });
  }
}

/** Tutorial guiado: práctica sin conexión en el hoyo del tutorial, arranca sin pasar por la sala. */
export async function startTutorial() {
  const st = useApp.getState();
  if (st.connecting || st.session) return;
  if (!st.profile.name.trim()) st.setProfile({ name: 'Jugador' });
  st.set({ helpOpen: false, settingsOpen: false });
  await createRoom({ ...DEFAULT_SETTINGS, courseId: 'tutorial', holeCount: 1, order: 'seq', collisions: false, tutorial: true }, '', 'offline');
  const session = useApp.getState().session;
  if (session?.host && session.client.room?.settings.tutorial) session.host.startMatch();
}

export async function joinRoom(rawCode: string, password: string, mode: NetMode = netModeFromUrl()) {
  const st = useApp.getState();
  if (st.connecting) return;
  const code = normalizeCode(rawCode);
  if (!code) {
    st.set({ error: 'Código inválido. Tiene la forma GOLF-XXXXX.' });
    return;
  }
  st.set({ connecting: `Buscando la sala ${code}…`, error: null });
  try {
    const session = await Session.create({ mode, role: 'client', code, password: password || undefined, profile: profile() });
    pending = session;
    // esperar a que el host nos registre (o a que la sesión termine con error)
    await new Promise<void>((resolve) => {
      if (session.client.me) return resolve();
      const off = session.client.onRoomChange(() => {
        if (session.client.me) {
          off();
          resolve();
        }
      });
      session.onEnd(() => {
        off();
        resolve();
      });
    });
    pending = null;
    if (session.ended) {
      if (session.ended !== 'left') useApp.getState().set({ connecting: null, error: END_TEXT[session.ended] ?? 'No se pudo entrar.' });
      return;
    }
    wire(session);
    // guardar password para poder compartir el link desde adentro
    lastPassword = password;
  } catch (err) {
    console.error(err);
    useApp.getState().set({ connecting: null, error: 'No se pudo conectar: ' + (err as Error).message });
  }
}

let lastPassword = '';
let pending: Session | null = null;
export function roomPassword(): string {
  const s = useApp.getState().session;
  return s?.opts.password ?? lastPassword;
}

export function leaveRoom() {
  const s = useApp.getState().session;
  useApp.getState().set({ session: null, room: null, screen: 'menu', menuOpen: false, showScores: false });
  s?.end('left');
}

export function cancelConnecting() {
  useApp.getState().set({ connecting: null });
  pending?.end('left');
  pending = null;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
