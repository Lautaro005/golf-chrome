// Piezas chicas reutilizadas por varias pantallas.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { play } from '../audio/sfx';
import { BALL_STYLES } from '../game/balls';
import { PLAYER_COLORS } from '../game/constants';
import { t } from '../i18n';
import { ballName } from '../i18n/game';
import { ballThumb } from '../render/ballTextures';
import { useApp } from '../state/store';
import { Icon } from './icons';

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

/**
 * Fila horizontal con flechas a los costados (scroll-snap). `selected` = índice del hijo que
 * tiene que quedar a la vista. Las flechas se apagan cuando no hay más para ver de ese lado.
 */
export function Carousel({ children, selected, label, className }: { children: ReactNode; selected?: number; label: string; className?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const [edges, setEdges] = useState({ start: true, end: true });
  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update]);
  useEffect(() => {
    const el = track.current;
    const item = selected !== undefined && selected >= 0 ? (el?.children[selected] as HTMLElement | undefined) : undefined;
    if (!el || !item) return;
    // si no se ve entero, al centro: pegado al borde lo tapa el difuminado
    const pad = 12;
    const left = item.offsetLeft - el.scrollLeft;
    if (left < pad || left + item.offsetWidth > el.clientWidth - pad) el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2, behavior: placed.current ? 'smooth' : 'instant' });
    placed.current = true; // al aparecer va directo; después se desliza
  }, [selected]);
  const page = (dir: number) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.75), behavior: 'smooth' });
  };
  return (
    <div className={'carousel' + (className ? ' ' + className : '') + (edges.start ? ' at-start' : '') + (edges.end ? ' at-end' : '')}>
      <button type="button" className="carousel-arrow prev" onClick={() => page(-1)} disabled={edges.start} aria-label={t(`${label}: anteriores`, `${label}: previous`)} tabIndex={-1}>
        <Icon name="left" size={18} />
      </button>
      <div className="carousel-track" ref={track} onScroll={update} role="group" aria-label={label}>
        {children}
      </div>
      <button type="button" className="carousel-arrow next" onClick={() => page(1)} disabled={edges.end} aria-label={t(`${label}: siguientes`, `${label}: next`)} tabIndex={-1}>
        <Icon name="right" size={18} />
      </button>
    </div>
  );
}

/** Carrusel de pelotas en una sola fila (menú y sala). ←/→ con foco adentro cambian la pelota. */
export function BallCarousel({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const idx = Math.max(0, BALL_STYLES.findIndex((b) => b.id === value));
  const pick = (i: number) => {
    play('ui', 0.5);
    onChange(BALL_STYLES[i].id);
  };
  return (
    <Carousel label={t('Pelotas', 'Balls')} selected={idx} className="ball-carousel">
      {BALL_STYLES.map((b, i) => (
        <button
          key={b.id}
          type="button"
          role="radio"
          aria-checked={i === idx}
          aria-label={ballName(b.id)}
          title={ballName(b.id)}
          tabIndex={i === idx ? 0 : -1}
          className={'ball-chip' + (i === idx ? ' selected' : '')}
          onClick={() => pick(i)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            const track = e.currentTarget.parentElement;
            const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + BALL_STYLES.length) % BALL_STYLES.length;
            pick(next);
            requestAnimationFrame(() => (track?.children[next] as HTMLElement | undefined)?.focus());
          }}
        >
          <BallIcon id={b.id} size={40} />
        </button>
      ))}
    </Carousel>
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
          <button className="icon-btn" onClick={onClose} aria-label={t('Cerrar', 'Close')}>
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
      {toasts.map((x) => (
        <div key={x.id} className={`toast ${x.kind}${x.big ? ' big' : ''}`}>
          {x.text}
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
