// Entrada del jugador: mouse (arrastre o swing), pantalla táctil, barra espaciadora, cámara y atajos.
// El joystick vive en gamepad.ts y usa las mismas funciones (shoot, cycleSpectate).
// Escribe en `view` (estado mutable por frame) y manda los tiros al host vía ClientController.
//
// Modos de tiro:
//  - drag  (por defecto): mantener click izquierdo y arrastrar HACIA ABAJO; cuanto más lejos,
//          más fuerte. Mover a los costados ajusta la puntería fina. Soltar = tirar.
//  - swing: mantener click, tirar el mouse hacia atrás (abajo) y empujarlo hacia adelante
//          (arriba): la potencia sale de la VELOCIDAD del empuje (como el juego clásico).
//  - Espacio (siempre disponible): mantener para cargar un medidor que sube y baja; soltar = tirar.
//  - Táctil: un dedo = arrastre (como drag); dos dedos = girar/inclinar la cámara y pellizcar = zoom.

import { useEffect } from 'react';
import { play } from '../audio/sfx';
import type { ClientController } from '../game/match/ClientController';
import { useApp } from '../state/store';
import { aimDir, cancelAim, view } from './viewState';

const MIN_POWER = 0.03;
/** Fracción de la altura de pantalla que equivale a potencia máxima al arrastrar. */
const DRAG_RANGE = 0.32;
/** Velocidad de empuje (en alturas de pantalla por segundo) que da potencia máxima en swing. */
const SWING_FULL_SPEED = 2.6;
const METER_PERIOD = 1.7;

export function meterPower(now: number): number {
  const t = ((now - view.aim.keyStart) / 1000 / METER_PERIOD) % 1;
  return t < 0.5 ? t * 2 : 2 - t * 2;
}

export function shoot(client: ClientController, power: number) {
  const p = Math.min(1, Math.max(0, power));
  cancelAim();
  if (p < MIN_POWER) return;
  const { dx, dz } = aimDir();
  client.swing(dx, dz, p);
  view.aim.lastShotPower = p;
  view.aim.lastShotAt = performance.now();
  play('hit', 0.5 + p * 0.6);
}

export function cycleSpectate(client: ClientController, delta: number) {
  const room = client.room;
  const me = client.me;
  if (!room || !me || !room.cur[me.id]?.done) return;
  const list = room.players.filter((p) => p.id !== me.id && !room.cur[p.id]?.done).map((p) => p.slot);
  if (!list.length) return;
  const st = useApp.getState();
  const i = st.spectateSlot === null ? -1 : list.indexOf(st.spectateSlot);
  const next = list[(i + delta + list.length) % list.length];
  st.set({ spectateSlot: next });
}

export function clampPitch(p: number) {
  return Math.min(1.35, Math.max(0.08, p));
}

export function zoomBy(k: number) {
  view.dist = Math.min(18, Math.max(2.6, view.dist * k));
}

export function useGameControls(client: ClientController, el: HTMLElement | null) {
  useEffect(() => {
    if (!el) return;
    let resetTimer: ReturnType<typeof setTimeout> | null = null;
    /** Dedos/punteros apoyados ahora (para gestos de dos dedos). */
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: { mx: number; my: number; dist: number } | null = null;
    const pinchState = () => {
      const [a, b] = [...touches.values()];
      return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) };
    };

    const sens = () => useApp.getState().prefs.sensitivity;
    const blocked = () => {
      const st = useApp.getState();
      return st.menuOpen || st.settingsOpen || st.helpOpen;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (blocked()) return;
      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      useApp.getState().setInput(isTouch ? 'touch' : 'mouse');
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // puntero que ya no existe (o sintético): no hace falta capturarlo
      }
      if (isTouch) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) {
          // segundo dedo: se cancela el tiro y empieza el gesto de cámara
          if (view.aim.charging) cancelAim();
          view.camDrag.active = false;
          pinch = pinchState();
          return;
        }
        if (touches.size > 2) return;
      }
      if (e.button === 0 && view.canShoot && !view.overview && !view.aim.charging) {
        // en pantallas táctiles siempre se arrastra (el swing necesita un mouse)
        const mode = isTouch ? 'drag' : useApp.getState().prefs.controlMode;
        view.aim.charging = true;
        view.aim.source = mode;
        view.aim.pointerId = e.pointerId;
        view.aim.power = 0;
        view.aim.pull = 0;
        view.aim.startX = e.clientX;
        view.aim.startY = e.clientY;
        view.aim.lastX = e.clientX;
        view.aim.lastY = e.clientY;
        view.aim.samples = [{ t: performance.now(), y: e.clientY }];
        return;
      }
      if (e.button === 2 && view.aim.charging) {
        cancelAim();
        return;
      }
      // cualquier otro botón (o click sin poder tirar) = girar cámara
      view.camDrag = { active: true, x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const a = view.aim;
      if (touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2 && pinch) {
          const now = pinchState();
          view.yaw -= (now.mx - pinch.mx) * 0.006 * sens();
          view.pitch = clampPitch(view.pitch + (now.my - pinch.my) * 0.004 * sens());
          if (pinch.dist > 20 && now.dist > 20) zoomBy(pinch.dist / now.dist);
          pinch = now;
          return;
        }
      }
      if (a.charging && (a.source === 'drag' || a.source === 'swing') && e.pointerId === a.pointerId) {
        const h = window.innerHeight;
        // movementX no siempre existe en pantallas táctiles: usamos la posición anterior
        const mx = e.clientX - a.lastX;
        a.lastX = e.clientX;
        // puntería fina con el movimiento horizontal
        view.yaw -= mx * 0.0022 * sens();
        if (a.source === 'drag') {
          a.power = Math.min(1, Math.max(0, (e.clientY - a.startY) / (h * DRAG_RANGE)));
        } else {
          const now = performance.now();
          a.samples.push({ t: now, y: e.clientY });
          while (a.samples.length > 2 && now - a.samples[0].t > 90) a.samples.shift();
          const pulled = (e.clientY - a.startY) / (h * DRAG_RANGE);
          a.pull = Math.max(a.pull, Math.min(1, Math.max(0, pulled)));
          // cruzó la línea de inicio empujando hacia arriba => golpe
          if (a.pull > 0.05 && e.clientY < a.startY && a.lastY >= a.startY) {
            const first = a.samples[0];
            const dtS = Math.max(0.008, (now - first.t) / 1000);
            const speed = (first.y - e.clientY) / h / dtS; // alturas de pantalla por segundo
            const p = Math.min(1, Math.max(0, speed / SWING_FULL_SPEED));
            // el golpe nunca supera lo que se tiró hacia atrás + 35 %
            shoot(client, Math.min(p, a.pull + 0.35));
            return;
          }
          a.lastY = e.clientY;
        }
        return;
      }
      if (view.camDrag.active) {
        const dx = e.clientX - view.camDrag.x;
        const dy = e.clientY - view.camDrag.y;
        view.camDrag.x = e.clientX;
        view.camDrag.y = e.clientY;
        view.yaw -= dx * 0.0055 * sens();
        view.pitch = clampPitch(view.pitch + dy * 0.004 * sens());
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      try {
        el.releasePointerCapture?.(e.pointerId);
      } catch {
        // idem
      }
      const a = view.aim;
      if (touches.delete(e.pointerId)) {
        if (touches.size < 2) pinch = null;
        if (e.type === 'pointercancel' && a.charging && a.pointerId === e.pointerId) cancelAim();
      }
      if (e.button === 0 && a.charging && a.pointerId === e.pointerId) {
        if (a.source === 'drag') shoot(client, a.power);
        else if (a.source === 'swing') cancelAim(); // soltó sin empujar
      }
      if (view.camDrag.active) view.camDrag.active = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(1 + Math.sign(e.deltaY) * 0.09);
    };

    const onContext = (e: Event) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const st = useApp.getState();
      if (e.code === 'Tab') {
        e.preventDefault();
        if (!e.repeat) st.set({ showScores: true });
        return;
      }
      if (e.code === 'Escape') {
        if (view.aim.charging) {
          cancelAim();
          return;
        }
        if (st.settingsOpen || st.helpOpen) st.set({ settingsOpen: false, helpOpen: false });
        else st.set({ menuOpen: !st.menuOpen });
        return;
      }
      if (blocked()) return;
      if (e.isTrusted) st.setInput('mouse');
      view.keys.add(e.code);
      if (e.repeat) return;
      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (view.canShoot && !view.aim.charging && !view.overview) {
            view.aim.charging = true;
            view.aim.source = 'key';
            view.aim.keyStart = performance.now();
          }
          break;
        case 'KeyF':
          view.overview = !view.overview;
          if (view.overview) cancelAim();
          break;
        case 'KeyQ':
          cycleSpectate(client, -1);
          break;
        case 'KeyE':
          cycleSpectate(client, 1);
          break;
        case 'KeyR':
          if (!view.canShoot) break;
          view.resetHoldStart = performance.now();
          resetTimer = setTimeout(() => {
            view.resetHoldStart = 0;
            if (view.canShoot) client.reset();
          }, 700);
          break;
        default:
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      view.keys.delete(e.code);
      const st = useApp.getState();
      if (e.code === 'Tab') st.set({ showScores: false });
      if (e.code === 'Space' && view.aim.charging && view.aim.source === 'key') {
        shoot(client, meterPower(performance.now()));
      }
      if (e.code === 'KeyR') {
        view.resetHoldStart = 0;
        if (resetTimer) clearTimeout(resetTimer);
        resetTimer = null;
      }
    };

    const onBlur = () => {
      touches.clear();
      pinch = null;
      view.keys.clear();
      view.camDrag.active = false;
      if (view.aim.charging) cancelAim();
      useApp.getState().set({ showScores: false });
    };

    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', onContext);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('contextmenu', onContext);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (resetTimer) clearTimeout(resetTimer);
      onBlur();
    };
  }, [client, el]);
}
