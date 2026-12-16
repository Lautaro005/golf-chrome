// Piezas chicas reutilizadas por varias pantallas.

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { play } from '../audio/sfx';
import { BALL_STYLES } from '../game/balls';
import { PLAYER_COLORS } from '../game/constants';
import { ballThumb } from '../render/ballTextures';
import { useApp } from '../state/store';

/** Fuerza un re-render cada `ms` (relojes, cuentas regresivas). */
export function useTick(ms: number) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const thumbCache = new Map<string, string>();
export function useBallThumb(id: string, size = 96): string {
  return useMemo(() => {
    const k = id + ':' + size;
    let url = thumbCache.get(k);
    if (!url) {
      url = ballThumb(id, size);
      thumbCache.set(k, url);
    }
    return url;
  }, [id, size]);
}

export function BallIcon({ id, size = 28, className }: { id: string; size?: number; className?: string }) {
  const url = useBallThumb(id, Math.max(48, size * 2));
  return <img src={url} width={size} height={size} className={'ball-icon ' + (className ?? '')} alt="" draggable={false} />;
}

export function slotColor(slot: number) {
  return PLAYER_COLORS[slot % PLAYER_COLORS.length];
}

export function BallPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="ball-picker" role="radiogroup" aria-label="Estilo de pelota">
      {BALL_STYLES.map((b) => (
        <button
          key={b.id}
          type="button"
          role="radio"
          aria-checked={value === b.id}
          className={'ball-option' + (value === b.id ? ' selected' : '')}
          onClick={() => {
            play('ui', 0.5);
            onChange(b.id);
          }}
          title={b.name}
        >
          <BallIcon id={b.id} size={44} />
          <span>{b.name}</span>
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal panel' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useApp((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}${t.big ? ' big' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, disabled }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className={'segmented' + (disabled ? ' disabled' : '')}>
      {options.map((o) => (
        <button key={o.value} type="button" className={value === o.value ? 'on' : ''} disabled={disabled} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
