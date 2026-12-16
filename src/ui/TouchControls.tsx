// Botones en pantalla para celulares y tablets: girar la cámara, vista aérea y volver al lugar seguro.
// El tiro y los gestos de dos dedos están en render/controls.ts.

import { useEffect, useRef, useState } from 'react';
import type { Session } from '../net/session';
import { cancelAim, view } from '../render/viewState';
import { useApp } from '../state/store';
import { Icon } from './icons';

const RESET_HOLD_MS = 700;

/** Mantener apretado = como mantener la tecla (la cámara lee view.keys). */
function holdKey(code: string) {
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    view.keys.add(code);
  };
  const up = () => view.keys.delete(code);
  return { onPointerDown: down, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up };
}

export function TouchControls({ session }: { session: Session }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [overview, setOverview] = useState(view.overview);

  useEffect(() => {
    const t = setInterval(() => setOverview(view.overview), 250);
    return () => {
      clearInterval(t);
      view.keys.delete('ArrowLeft');
      view.keys.delete('ArrowRight');
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const resetDown = (e: React.PointerEvent) => {
    e.preventDefault();
    if (!view.canShoot) return;
    view.resetHoldStart = performance.now();
    timer.current = setTimeout(() => {
      view.resetHoldStart = 0;
      if (view.canShoot) session.client.reset();
    }, RESET_HOLD_MS);
  };
  const resetUp = () => {
    view.resetHoldStart = 0;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <div className="touch-controls" onContextMenu={(e) => e.preventDefault()}>
      <div className="tc-row">
        <button className="tc-btn" aria-label="Girar a la izquierda" {...holdKey('ArrowLeft')}>
          <Icon name="rotL" size={24} />
        </button>
        <button className="tc-btn" aria-label="Girar a la derecha" {...holdKey('ArrowRight')}>
          <Icon name="rotR" size={24} />
        </button>
      </div>
      <div className="tc-row">
        <button
          className={'tc-btn' + (overview ? ' on' : '')}
          aria-label="Vista aérea"
          aria-pressed={overview}
          onClick={() => {
            view.overview = !view.overview;
            if (view.overview) {
              cancelAim();
              view.usedOverview = true;
            }
            setOverview(view.overview);
          }}
        >
          <Icon name="eye" size={24} />
        </button>
        <button className="tc-btn" aria-label="Volver al lugar seguro (mantener, +1 golpe)" onPointerDown={resetDown} onPointerUp={resetUp} onPointerCancel={resetUp} onPointerLeave={resetUp}>
          <Icon name="undo" size={24} />
        </button>
      </div>
    </div>
  );
}

/** Aviso para jugar con el celular acostado (sólo en vertical y con pantalla táctil). */
export function RotateHint() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 7000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <button className="rotate-hint" onClick={() => setShow(false)}>
      <span className="rotate-phone" aria-hidden="true" />
      Girá el celu para ver más cancha
    </button>
  );
}

export function useIsTouchUI() {
  const input = useApp((s) => s.input);
  return input === 'touch';
}
