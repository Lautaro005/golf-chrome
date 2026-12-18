// Estado global de la app (zustand). La lógica de red vive en Session; acá solo guardamos
// lo que la UI necesita para re-renderizar.

import { create } from 'zustand';
import { DEFAULT_BALL, isBallStyle } from '../game/balls';
import type { RoomState } from '../game/match/protocol';
import { resolveLang, setLang, t, type LangPref } from '../i18n';
import type { Session } from '../net/session';
import type { CourseId } from '../game/levels/types';
import { gpuName, guessQuality, QUALITY, type QualityId, type QualityPref } from '../render/quality';

export type Screen = 'menu' | 'create' | 'join' | 'room';

export interface Prefs {
  volume: number;
  /** drag = arrastrar hacia atrás (potencia por distancia); swing = velocidad del mouse. */
  controlMode: 'drag' | 'swing';
  sensitivity: number;
  quality: QualityPref;
  /** Resolución del 3D respecto de la que pide la calidad (0.5–1). */
  renderScale: number;
  showFps: boolean;
  /** Idioma: automático (el del navegador), español o inglés. */
  lang: LangPref;
}

/** Con qué está jugando la persona (cambia textos de ayuda y controles en pantalla). */
export type InputKind = 'mouse' | 'touch' | 'pad';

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
  /** Nivel que eligió (o al que bajó) la calidad automática. */
  autoQuality: QualityId;
  session: Session | null;
  room: RoomState | null;
  connecting: string | null;
  error: string | null;
  toasts: Toast[];
  /** Invitación pendiente leída del link (#join=...). */
  invite: { code: string; password: string; net?: string } | null;
  /** Mapa elegido al crear la sala: se muestra de fondo. */
  previewCourse: CourseId | null;
  spectateSlot: number | null;
  showScores: boolean;
  menuOpen: boolean;
  settingsOpen: boolean;
  helpOpen: boolean;
  input: InputKind;
  /** Hay un joystick conectado. */
  padConnected: boolean;
  set: (patch: Partial<AppState>) => void;
  setInput: (k: InputKind) => void;
  setProfile: (p: Partial<Profile>) => void;
  setPrefs: (p: Partial<Prefs>) => void;
  /** La calidad automática cambia de nivel (se recuerda para esta placa). */
  setAutoQuality: (level: QualityId) => void;
  toast: (text: string, kind?: Toast['kind'], big?: boolean) => void;
}

const LS_PROFILE = 'golf-chrome:profile';
const LS_PREFS = 'golf-chrome:prefs';
const LS_AUTO = 'golf-chrome:auto-quality';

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

/** Pantalla táctil sin mouse (celulares y tablets). */
export const isTouchDevice = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

const initialProfile = load<Profile>(LS_PROFILE, { name: '', ball: DEFAULT_BALL });
if (!isBallStyle(initialProfile.ball)) initialProfile.ball = DEFAULT_BALL;

const guessAuto = (gpu: string) => guessQuality(gpu, isTouchDevice, typeof navigator === 'undefined' ? 4 : navigator.hardwareConcurrency || 4);

/** Nivel automático: el que quedó de la última vez en esta misma placa, o una estimación. */
function initialAuto(): { gpu: string; level: QualityId } {
  const gpu = typeof document === 'undefined' ? '' : gpuName();
  const saved = load<{ gpu: string; level: QualityId }>(LS_AUTO, { gpu: '', level: 'medium' });
  if (saved.gpu === gpu && gpu && saved.level in QUALITY) return { gpu, level: saved.level };
  return { gpu, level: guessAuto(gpu) };
}
const auto = initialAuto();

const initialPrefs = load<Prefs>(LS_PREFS, { volume: 0.7, controlMode: 'drag', sensitivity: 1, quality: 'auto', renderScale: 1, showFps: false, lang: 'auto' });
if (initialPrefs.quality !== 'auto' && !(initialPrefs.quality in QUALITY)) initialPrefs.quality = 'auto';
if (!['auto', 'es', 'en'].includes(initialPrefs.lang)) initialPrefs.lang = 'auto';
setLang(resolveLang(initialPrefs.lang));

let toastId = 1;

export const useApp = create<AppState>((set, get) => ({
  screen: 'menu',
  profile: initialProfile,
  prefs: initialPrefs,
  autoQuality: auto.level,
  session: null,
  room: null,
  connecting: null,
  error: null,
  toasts: [],
  invite: null,
  previewCourse: null,
  spectateSlot: null,
  showScores: false,
  menuOpen: false,
  settingsOpen: false,
  helpOpen: false,
  input: isTouchDevice ? 'touch' : 'mouse',
  padConnected: false,
  set: (patch) => set(patch),
  setInput: (k) => {
    if (get().input !== k) set({ input: k });
  },
  setProfile: (p) => {
    const profile = { ...get().profile, ...p };
    save(LS_PROFILE, profile);
    set({ profile });
    get().session?.setProfile({ name: profile.name || t('Jugador', 'Player'), ball: profile.ball });
  },
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p };
    save(LS_PREFS, prefs);
    setLang(resolveLang(prefs.lang));
    // volver a "Automática" empieza de nuevo desde lo que estima para esta placa
    if (p.quality === 'auto' && get().prefs.quality !== 'auto') get().setAutoQuality(guessAuto(auto.gpu));
    set({ prefs });
  },
  setAutoQuality: (level) => {
    save(LS_AUTO, { gpu: auto.gpu, level });
    set({ autoQuality: level });
  },
  toast: (text, kind = 'info', big = false) => {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-4), { id, text, kind, big }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), big ? 2600 : 3200);
  },
}));
