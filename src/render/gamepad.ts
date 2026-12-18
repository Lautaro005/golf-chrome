// Joystick (Gamepad API, mapeo "standard": Xbox, PlayStation, Switch Pro y la mayoría de los genéricos).
//
// En el hoyo:
//   stick izq. = apuntar · LB/RB = ajuste fino (o cambiar a quién mirás si ya embocaste)
//   stick der. = cámara · cruceta ▲▼ = zoom
//   A mantener = cargar: stick izq. o cruceta ▲▼ suben y bajan la potencia, soltar = tirar
//   RT = tiro analógico: la fuerza es lo que apretás, soltar = tirar
//   B = cancelar · X mantener = volver al lugar seguro (+1) · Y = vista aérea
//   Select mantener = puntajes · Start = menú
// Fuera del hoyo (menús, ventanas, sala): cruceta/stick mueven el foco entre botones,
// A = elegir, B = volver/cerrar, LB/RB = cambiar de pestaña en los controles segmentados.

import { t } from '../i18n';
import { useEffect } from 'react';
import { useApp } from '../state/store';
import { cancelAim, startKeyAim, view } from './viewState';
import { clampPitch, cycleSpectate, shoot, zoomBy } from './controls';

const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
const DEAD = 0.18;
const TRIGGER_ON = 0.08;
const RESET_HOLD_MS = 700;
const REPEAT_FIRST = 380;
const REPEAT_NEXT = 140;

type Dir = 'up' | 'down' | 'left' | 'right';

function dz(v: number) {
  const a = Math.abs(v);
  if (a < DEAD) return 0;
  return Math.sign(v) * ((a - DEAD) / (1 - DEAD));
}

function activePad(): Gamepad | null {
  const pads = navigator.getGamepads?.() ?? [];
  let best: Gamepad | null = null;
  for (const p of pads) if (p && p.connected && (!best || p.timestamp > best.timestamp)) best = p;
  return best;
}

/** ¿Está el jugador en el hoyo (y no en un menú/ventana)? */
function inGame(): boolean {
  const st = useApp.getState();
  if (st.menuOpen || st.settingsOpen || st.helpOpen || document.querySelector('.modal-backdrop')) return false;
  const phase = st.room?.phase;
  return !!st.session && (phase === 'play' || phase === 'intro');
}

// ---------- navegación de menús

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

function scope(): ParentNode {
  const modals = document.querySelectorAll('.modal-backdrop');
  return modals.length ? modals[modals.length - 1] : document;
}

function visible(el: HTMLElement) {
  if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function candidates(): HTMLElement[] {
  return [...scope().querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
}

function focusEl(el: HTMLElement) {
  (el.focus as (o?: FocusOptions & { focusVisible?: boolean }) => void)({ focusVisible: true });
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

function initialFocus(): HTMLElement | undefined {
  const list = candidates();
  return list.find((e) => e.classList.contains('primary')) ?? list[0];
}

function moveFocus(dir: Dir) {
  const list = candidates();
  if (!list.length) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !list.includes(cur)) {
    const first = initialFocus();
    if (first) focusEl(first);
    return;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  // primero se buscan los que están dentro de un cono de 45° hacia esa dirección;
  // si no hay ninguno, el más cercano hacia ese lado (para no quedar encerrado)
  let best: HTMLElement | null = null;
  for (const cone of [true, false]) {
    let bestScore = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - ax;
      const dy = r.top + r.height / 2 - ay;
      const vertical = dir === 'up' || dir === 'down';
      const main = vertical ? (dir === 'down' ? dy : -dy) : dir === 'right' ? dx : -dx;
      const overlap = vertical ? Math.max(r.left, a.left) < Math.min(r.right, a.right) : Math.max(r.top, a.top) < Math.min(r.bottom, a.bottom);
      const side = overlap ? 0 : Math.abs(vertical ? dx : dy);
      if (main <= 4 || (cone && side > main)) continue;
      const score = main + side * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) break;
  }
  if (best) focusEl(best);
}

const inputValueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
const selectValueSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;

/** Izquierda/derecha sobre un slider o un desplegable cambia su valor en vez de mover el foco. */
function adjustValue(dir: Dir): boolean {
  if (dir !== 'left' && dir !== 'right') return false;
  const el = document.activeElement;
  const d = dir === 'right' ? 1 : -1;
  if (el instanceof HTMLInputElement && el.type === 'range') {
    const step = Number(el.step) || 1;
    const v = Math.min(Number(el.max), Math.max(Number(el.min), Number(el.value) + d * step));
    inputValueSetter?.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  if (el instanceof HTMLSelectElement) {
    const i = Math.min(el.options.length - 1, Math.max(0, el.selectedIndex + d));
    selectValueSetter?.call(el, el.options[i].value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  return false;
}

/** B = Escape: cierra la ventana de arriba (las ventanas y el menú de pausa ya escuchan Escape). */
function back() {
  const st = useApp.getState();
  if (st.menuOpen && !st.settingsOpen && !st.helpOpen) st.set({ menuOpen: false });
  else window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
}

/** LB/RB en un control segmentado (pestañas): elige la opción vecina. */
function cycleSegment(d: number) {
  const seg = scope().querySelector('.tabs') ?? scope().querySelector('.segmented');
  if (!seg) return;
  const opts = [...seg.querySelectorAll<HTMLButtonElement>('button')];
  const i = opts.findIndex((b) => b.classList.contains('on') || b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-selected') === 'true');
  const next = opts[(Math.max(0, i) + d + opts.length) % opts.length];
  next?.click();
}

// ---------- bucle

export function useGamepad() {
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const prev: boolean[] = [];
    const repeatAt: Partial<Record<Dir, number>> = {};
    let resetStart = 0;
    let rtPeak: { t: number; v: number }[] = [];
    let wasInGame = false;

    const onConnect = (e: GamepadEvent) => {
      const st = useApp.getState();
      st.set({ padConnected: true });
      st.setInput('pad');
      document.body.classList.add('pad-nav');
      const odd = e.gamepad.mapping === 'standard' ? '' : t(' (mapeo no estándar: puede que algunos botones no coincidan)', ' (non-standard mapping: some buttons may not match)');
      st.toast(t('🎮 Joystick conectado', '🎮 Controller connected') + odd, 'info');
    };
    const onDisconnect = () => {
      const any = (navigator.getGamepads?.() ?? []).some((p) => p && p.connected);
      const st = useApp.getState();
      st.set({ padConnected: any });
      if (!any) {
        st.toast(t('Joystick desconectado', 'Controller disconnected'), 'bad');
        if (st.input === 'pad') st.setInput('mouse');
      }
    };
    window.addEventListener('gamepadconnected', onConnect);
    window.addEventListener('gamepaddisconnected', onDisconnect);
    // el foco "de joystick" sólo se dibuja mientras se usa el joystick
    const unsub = useApp.subscribe((s) => document.body.classList.toggle('pad-nav', s.input === 'pad'));

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const pad = activePad();
      if (!pad) return;
      const btn = (i: number) => !!pad.buttons[i]?.pressed;
      const val = (i: number) => pad.buttons[i]?.value ?? 0;
      const pressed = (i: number) => btn(i) && !prev[i];
      const released = (i: number) => !btn(i) && !!prev[i];
      const lx = dz(pad.axes[0] ?? 0);
      const ly = dz(pad.axes[1] ?? 0);
      const rx = dz(pad.axes[2] ?? 0);
      const ry = dz(pad.axes[3] ?? 0);

      const st = useApp.getState();
      const anyInput = pad.buttons.some((b) => b.pressed) || lx || ly || rx || ry;
      if (anyInput && st.input !== 'pad') st.setInput('pad');
      if (anyInput && !st.padConnected) st.set({ padConnected: true });

      const game = inGame();
      if (game !== wasInGame) {
        wasInGame = game;
        if (!game && st.input === 'pad') {
          // al abrir un menú con el joystick, el foco arranca en el primer botón
          requestAnimationFrame(() => {
            const el = initialFocus();
            if (el && !scope().contains(document.activeElement)) focusEl(el);
          });
        }
      }

      if (btn(B.SELECT) !== !!prev[B.SELECT]) st.set({ showScores: btn(B.SELECT) });

      if (game) {
        const sens = st.prefs.sensitivity;
        const client = st.session!.client;
        const me = client.me;
        const done = !!(me && client.room?.cur[me.id]?.done);
        // apuntar y cámara
        if (lx) view.yaw -= lx * Math.abs(lx) * 2.1 * dt * sens;
        if (rx) view.yaw -= rx * Math.abs(rx) * 2.6 * dt * sens;
        if (ry) view.pitch = clampPitch(view.pitch + ry * 1.3 * dt);
        if (!done) {
          if (btn(B.LB)) view.yaw += 0.32 * dt;
          if (btn(B.RB)) view.yaw -= 0.32 * dt;
        } else {
          if (pressed(B.LB)) cycleSpectate(client, -1);
          if (pressed(B.RB)) cycleSpectate(client, 1);
        }
        const a = view.aim;
        const charging = a.charging && a.source === 'key';
        if (charging) a.padDir = ly ? -ly : (btn(B.UP) ? 1 : 0) - (btn(B.DOWN) ? 1 : 0);
        else if (btn(B.UP)) zoomBy(1 - 1.1 * dt);
        else if (btn(B.DOWN)) zoomBy(1 + 1.1 * dt);

        // A: mantener para cargar (la potencia la manejan el stick o la cruceta)
        if (pressed(B.A) && view.canShoot && !a.charging && !view.overview) {
          startKeyAim();
        }
        if (released(B.A) && a.charging && a.source === 'key') shoot(client, a.power);
        // RT: tiro analógico
        const rt = val(B.RT);
        if (rt > TRIGGER_ON && view.canShoot && !a.charging && !view.overview) {
          a.charging = true;
          a.source = 'pad';
          rtPeak = [];
        }
        if (a.charging && a.source === 'pad') {
          rtPeak.push({ t: now, v: rt });
          while (rtPeak.length > 2 && now - rtPeak[0].t > 160) rtPeak.shift();
          a.power = rt;
          if (rt <= TRIGGER_ON * 0.6) {
            // soltó: vale lo máximo de los últimos ~160 ms (soltar el gatillo pasa por valores bajos)
            shoot(client, Math.max(...rtPeak.map((p) => p.v)));
            rtPeak = [];
          }
        }
        if (pressed(B.B) && a.charging) cancelAim();
        if (pressed(B.Y)) {
          view.overview = !view.overview;
          if (view.overview) cancelAim();
          view.usedOverview ||= view.overview;
        }
        // X mantener: volver al lugar seguro
        if (pressed(B.X) && view.canShoot) {
          resetStart = now;
          view.resetHoldStart = now;
        }
        if (btn(B.X) && resetStart && now - resetStart >= RESET_HOLD_MS) {
          resetStart = 0;
          view.resetHoldStart = 0;
          if (view.canShoot) client.reset();
        }
        if (released(B.X)) {
          resetStart = 0;
          view.resetHoldStart = 0;
        }
        if (pressed(B.START)) {
          cancelAim();
          st.set({ menuOpen: true });
        }
      } else {
        if (resetStart) {
          resetStart = 0;
          view.resetHoldStart = 0;
        }
        if (view.aim.charging && (view.aim.source === 'pad' || view.aim.source === 'key') && st.session) cancelAim();
        // navegación de menús con repetición al mantener
        const dirs: [Dir, boolean][] = [
          ['up', btn(B.UP) || ly < -0.5],
          ['down', btn(B.DOWN) || ly > 0.5],
          ['left', btn(B.LEFT) || lx < -0.5],
          ['right', btn(B.RIGHT) || lx > 0.5],
        ];
        for (const [d, on] of dirs) {
          if (!on) {
            delete repeatAt[d];
            continue;
          }
          const at = repeatAt[d];
          if (at === undefined || now >= at) {
            repeatAt[d] = now + (at === undefined ? REPEAT_FIRST : REPEAT_NEXT);
            if (!adjustValue(d)) moveFocus(d);
          }
        }
        if (pressed(B.A)) {
          const el = document.activeElement as HTMLElement | null;
          if (el && el !== document.body && scope().contains(el)) el.click();
          else {
            const first = initialFocus();
            if (first) focusEl(first);
          }
        }
        if (pressed(B.B)) back();
        if (pressed(B.LB)) cycleSegment(-1);
        if (pressed(B.RB)) cycleSegment(1);
        if (pressed(B.START)) {
          if (st.menuOpen) st.set({ menuOpen: false });
          else if (st.session && st.room?.phase === 'play') st.set({ menuOpen: true });
        }
      }

      for (let i = 0; i < pad.buttons.length; i++) prev[i] = btn(i);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('gamepadconnected', onConnect);
      window.removeEventListener('gamepaddisconnected', onDisconnect);
      unsub();
    };
  }, []);
}
