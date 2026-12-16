// Estado global de la app (zustand). La lógica de red vive en Session; acá solo guardamos
// lo que la UI necesita para re-renderizar.

import { create } from 'zustand';
import { DEFAULT_BALL, isBallStyle } from '../game/balls';
import type { RoomState } from '../game/match/protocol';
import type { Session } from '../net/session';

export type Screen = 'menu' | 'create' | 'join' | 'room';

export interface Prefs {
  volume: number;
  /** drag = arrastrar hacia atrás (potencia por distancia); swing = velocidad del mouse. */
  controlMode: 'drag' | 'swing';
  sensitivity: number;
  quality: 'high' | 'low';
}

export interface Profile {
  name: string;
  ball: string;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'gold';
  big?: boolean;
}

interface AppState {
  screen: Screen;
  profile: Profile;
  prefs: Prefs;
  session: Session | null;
  room: RoomState | null;
  connecting: string | null;
  error: string | null;
  toasts: Toast[];
  /** Invitación pendiente leída del link (#join=...). */
  invite: { code: string; password: string; net?: string } | null;
  spectateSlot: number | null;
  showScores: boolean;
  menuOpen: boolean;
  settingsOpen: boolean;
  helpOpen: boolean;
  set: (patch: Partial<AppState>) => void;
  setProfile: (p: Partial<Profile>) => void;
  setPrefs: (p: Partial<Prefs>) => void;
  toast: (text: string, kind?: Toast['kind'], big?: boolean) => void;
}

const LS_PROFILE = 'golf-chrome:profile';
const LS_PREFS = 'golf-chrome:prefs';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* modo privado sin storage */
  }
}

const initialProfile = load<Profile>(LS_PROFILE, { name: '', ball: DEFAULT_BALL });
if (!isBallStyle(initialProfile.ball)) initialProfile.ball = DEFAULT_BALL;

let toastId = 1;

export const useApp = create<AppState>((set, get) => ({
  screen: 'menu',
  profile: initialProfile,
  prefs: load<Prefs>(LS_PREFS, { volume: 0.7, controlMode: 'drag', sensitivity: 1, quality: 'high' }),
  session: null,
  room: null,
  connecting: null,
  error: null,
  toasts: [],
  invite: null,
  spectateSlot: null,
  showScores: false,
  menuOpen: false,
  settingsOpen: false,
  helpOpen: false,
  set: (patch) => set(patch),
  setProfile: (p) => {
    const profile = { ...get().profile, ...p };
    save(LS_PROFILE, profile);
    set({ profile });
    get().session?.setProfile({ name: profile.name || 'Jugador', ball: profile.ball });
  },
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p };
    save(LS_PREFS, prefs);
    set({ prefs });
  },
  toast: (text, kind = 'info', big = false) => {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-4), { id, text, kind, big }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), big ? 2600 : 3200);
  },
}));
