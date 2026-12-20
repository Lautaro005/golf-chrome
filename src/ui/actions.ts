// Acciones de alto nivel de la UI: crear / unirse / salir de una sala, links de invitación.

import { play } from '../audio/sfx';
import { DEFAULT_SETTINGS, type RoomSettings } from '../game/match/protocol';
import { makeRoomCode, normalizeCode, Session, type EndReason, type NetMode } from '../net/session';
import { t } from '../i18n';
import { useApp } from '../state/store';

function endText(reason: EndReason): string | null {
  switch (reason) {
    case 'left':
      return null;
    case 'host-left':
      return t('El anfitrión cerró la sala.', 'The host closed the room.');
    case 'not-found':
      return t('No se encontró la sala. Revisá el código (y la contraseña) y que quien la creó siga con el juego abierto.', 'Room not found. Check the code (and the password), and that whoever created it still has the game open.');
    case 'unreachable':
      return t('No se pudo salir a internet para buscar la sala. Revisá tu conexión o probá con otra red.', 'Could not reach the internet to look for the room. Check your connection or try another network.');
    case 'full':
      return t('La sala está llena.', 'The room is full.');
    case 'version':
      return t('La sala usa otra versión del juego. Actualicen la página los dos.', 'The room uses another version of the game. Both of you should refresh the page.');
    case 'kicked':
      return t('Te sacaron de la sala.', 'You were removed from the room.');
    case 'error':
      return t('Se perdió la conexión.', 'Connection lost.');
  }
}

/** Modo de red según la URL: ?net=local (pestañas del mismo navegador) o ?net=relay (sin conexión directa). */
export function netModeFromUrl(): NetMode {
  const p = new URLSearchParams(location.search).get('net');
  return p === 'local' || p === 'relay' ? p : 'online';
}

export function inviteLink(code: string, password?: string): string {
  const mode = netModeFromUrl();
  const base = location.origin + location.pathname + (mode === 'online' ? '' : '?net=' + mode);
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
  return { name: p.name.trim() || t('Jugador', 'Player'), ball: p.ball };
}

function wire(session: Session) {
  const st = useApp.getState();
  session.client.onRoomChange((room) => useApp.getState().set({ room }));
  session.client.onEvent((e) => {
    if (e.type === 'join') {
      play('join', 0.6);
      useApp.getState().toast(t(`${e.name} entró a la sala`, `${e.name} joined the room`), 'info');
    } else if (e.type === 'leave') {
      useApp.getState().toast(t(`${e.name} salió de la sala`, `${e.name} left the room`), 'info');
    }
  });
  session.onEnd((reason) => {
    const cur = useApp.getState();
    if (cur.session !== session) return;
    cur.set({ session: null, room: null, screen: 'menu', menuOpen: false, showScores: false, connecting: null, error: endText(reason) });
  });
  st.set({ session, room: session.client.room, screen: 'room', connecting: null, error: null, menuOpen: false });
}

export async function createRoom(settings: RoomSettings, password: string, mode: NetMode = netModeFromUrl()) {
  const st = useApp.getState();
  if (st.connecting) return;
  st.set({ connecting: mode === 'offline' ? t('Preparando práctica…', 'Setting up practice…') : t('Creando sala…', 'Creating room…'), error: null });
  try {
    const code = makeRoomCode();
    const session = await Session.create({ mode, role: 'host', code, password: password || undefined, profile: profile(), settings });
    wire(session);
  } catch (err) {
    console.error(err);
    useApp.getState().set({ connecting: null, error: t('No se pudo crear la sala: ', 'Could not create the room: ') + (err as Error).message });
  }
}

/** Tutorial guiado: práctica sin conexión en el hoyo del tutorial, arranca sin pasar por la sala. */
export async function startTutorial() {
  const st = useApp.getState();
  if (st.connecting || st.session) return;
  if (!st.profile.name.trim()) st.setProfile({ name: t('Jugador', 'Player') });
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
    st.set({ error: t('Código inválido. Tiene la forma GOLF-XXXXX.', 'Invalid code. It looks like GOLF-XXXXX.') });
    return;
  }
  st.set({ connecting: t(`Buscando la sala ${code}…`, `Looking for room ${code}…`), error: null });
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
      if (session.ended !== 'left') useApp.getState().set({ connecting: null, error: endText(session.ended) ?? t('No se pudo entrar.', 'Could not join.') });
      return;
    }
    wire(session);
    // guardar password para poder compartir el link desde adentro
    lastPassword = password;
  } catch (err) {
    console.error(err);
    useApp.getState().set({ connecting: null, error: t('No se pudo conectar: ', 'Could not connect: ') + (err as Error).message });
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
