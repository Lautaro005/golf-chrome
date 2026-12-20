// Menú principal, crear sala y unirse a sala.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { play, unlockAudio } from '../audio/sfx';
import { RULES } from '../game/constants';
import { COURSE_LIST, getCourse } from '../game/levels/courses';
import type { CourseId } from '../game/levels/types';
import { DEFAULT_SETTINGS, type RoomSettings } from '../game/match/protocol';
import { recommendedTime } from '../game/match/scoring';
import { t } from '../i18n';
import { ballName, courseText } from '../i18n/game';
import { useApp } from '../state/store';
import { cancelConnecting, createRoom, joinRoom, netModeFromUrl } from './actions';
import { BallCarousel, BallIcon, Carousel, fmtTime, Segmented } from './common';
import { Icon } from './icons';
import { ChangelogModal } from './Modals';

function Logo() {
  return (
    <div className="logo">
      <div className="logo-row">
        <span className="logo-ball" />
        <h1>
          Golf <em>Chrome</em>
        </h1>
      </div>
      <p>{t('Minigolf multijugador en el navegador', 'Multiplayer minigolf in your browser')}</p>
    </div>
  );
}

function NameField() {
  const name = useApp((s) => s.profile.name);
  const setProfile = useApp((s) => s.setProfile);
  return (
    <label className="field">
      <span>{t('Tu nombre', 'Your name')}</span>
      <input value={name} maxLength={16} placeholder={t('Escribí tu nombre', 'Type your name')} onChange={(e) => setProfile({ name: e.target.value })} autoComplete="nickname" spellCheck={false} />
    </label>
  );
}

function ConnectingOverlay() {
  const connecting = useApp((s) => s.connecting);
  if (!connecting) return null;
  return (
    <div className="modal-backdrop">
      <div className="panel connecting">
        <div className="spinner" />
        <p>{connecting}</p>
        <button className="btn ghost" onClick={cancelConnecting}>
          {t('Cancelar', 'Cancel')}
        </button>
      </div>
    </div>
  );
}

export function MainMenu() {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const error = useApp((s) => s.error);
  const set = useApp((s) => s.set);
  const [changelog, setChangelog] = useState(false);
  const go = (screen: 'create' | 'join') => {
    unlockAudio();
    play('ui', 0.6);
    if (!profile.name.trim()) {
      set({ error: t('Poné tu nombre antes de jugar.', 'Enter your name before playing.') });
      return;
    }
    set({ screen, error: null });
  };
  return (
    <div className="screen menu">
      <aside className="menu-side">
        <Logo />
        <div className="menu-body">
          <NameField />
          <div className="field">
            <span className="field-head">
              {t('Tu pelota', 'Your ball')} <b>{ballName(profile.ball)}</b>
            </span>
            <BallCarousel value={profile.ball} onChange={(ball) => setProfile({ ball })} />
          </div>
          {error && <div className="error">{error}</div>}
          <nav className="menu-actions" aria-label={t('Jugar', 'Play')}>
            <button className="btn primary big menu-btn" onClick={() => go('create')}>
              <Icon name="plus" /> <span>{t('Crear sala', 'Create room')}</span>
            </button>
            <button className="btn big menu-btn" onClick={() => go('join')}>
              <Icon name="enter" /> <span>{t('Unirse a una sala', 'Join a room')}</span>
            </button>
            <button
              className="btn big menu-btn soft"
              onClick={() => {
                unlockAudio();
                if (!profile.name.trim()) setProfile({ name: t('Jugador', 'Player') });
                createRoom({ ...DEFAULT_SETTINGS }, '', 'offline');
              }}
            >
              <Icon name="flag" /> <span>{t('Práctica solo', 'Solo practice')}</span>
            </button>
            <div className="menu-row">
              <button className="btn menu-btn soft" onClick={() => set({ helpOpen: true })}>
                <Icon name="help" /> <span>{t('Cómo jugar', 'How to play')}</span>
              </button>
              <button className="btn icon-square soft" onClick={() => set({ settingsOpen: true })} aria-label={t('Ajustes', 'Settings')} title={t('Ajustes', 'Settings')}>
                <Icon name="gear" size={22} />
              </button>
            </div>
          </nav>
        </div>
        <footer className="menu-foot">
          {t('Gratis y sin cuentas', 'Free, no accounts')} · {netModeFromUrl() === 'local' ? t('modo LOCAL (pestañas del mismo navegador)', 'LOCAL mode (tabs of the same browser)') : 'online'}
        </footer>
      </aside>
      <button className="changelog-link" onClick={() => setChangelog(true)}>
        Changelog <span>v{__APP_VERSION__}</span>
      </button>
      {changelog && <ChangelogModal onClose={() => setChangelog(false)} />}
      <ConnectingOverlay />
    </div>
  );
}

function CourseCard({ c, selected, disabled, onPick, big }: { c: (typeof COURSE_LIST)[number]; selected: boolean; disabled?: boolean; onPick: () => void; big?: boolean }) {
  const parTotal = c.holes.reduce((a, h) => a + h.par, 0);
  const text = courseText(c);
  return (
    <button
      type="button"
      disabled={disabled && !selected}
      aria-pressed={selected}
      className={`course-card ${c.id}${selected ? ' selected' : ''}${big ? ' big' : ''}${disabled ? ' locked' : ''}`}
      onClick={() => !disabled && onPick()}
    >
      <div className="course-art">{selected && <span className="course-check"><Icon name="check" size={16} strokeWidth={3} /></span>}</div>
      <div className="course-info">
        <strong>{text.name}</strong>
        <span>{big ? text.description : text.tagline}</span>
        <small>
          {c.holes.length} {t('hoyos', 'holes')} · par {parTotal}
        </small>
      </div>
    </button>
  );
}

/** Elegir mapa: título + "Ver todos" en la misma fila y un carrusel de tarjetas abajo. */
function CoursePicker({ value, onChange, disabled, onAll }: { value: CourseId; onChange: (c: CourseId) => void; disabled?: boolean; onAll: () => void }) {
  const idx = COURSE_LIST.findIndex((c) => c.id === value);
  return (
    <section className="course-picker">
      <div className="section-head">
        <h3>{t('Mapa', 'Map')}</h3>
        <button type="button" className="btn ghost small" onClick={onAll} data-all-maps>
          <Icon name="grid" size={16} /> {t('Ver todos los mapas', 'See all maps')}
        </button>
      </div>
      <Carousel label={t('Mapas', 'Maps')} selected={idx} className="course-carousel overlay">
        {COURSE_LIST.map((c) => (
          <CourseCard key={c.id} c={c} selected={c.id === value} disabled={disabled} onPick={() => onChange(c.id)} />
        ))}
      </Carousel>
    </section>
  );
}

/** Todos los mapas en grande. Reemplaza el contenido del panel (no abre otra ventana encima). */
function AllMaps({ value, onChange, disabled, onBack }: { value: CourseId; onChange: (c: CourseId) => void; disabled?: boolean; onBack: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('.selected');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest' });
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onBack();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onBack]);
  return (
    <div className="all-maps">
      <div className="form-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label={t('Volver', 'Back')}>
          ←
        </button>
        <h2>{t('Todos los mapas', 'All maps')}</h2>
        <span className="muted">{COURSE_LIST.length}</span>
      </div>
      {disabled && <p className="hint">{t('El mapa lo elige el anfitrión.', 'The host picks the map.')}</p>}
      <div className="course-gallery" ref={list}>
        {COURSE_LIST.map((c) => (
          <CourseCard
            key={c.id}
            c={c}
            big
            selected={c.id === value}
            disabled={disabled}
            onPick={() => {
              play('ui', 0.5);
              onChange(c.id);
              onBack();
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Panel con la configuración de la partida. "Ver todos los mapas" cambia lo que muestra este
 * mismo panel y la flecha vuelve. Lo usan Crear sala y la sala de espera.
 */
export function SettingsPanel({ className, s, onChange, disabled, children }: {
  className: string;
  s: RoomSettings;
  onChange: (p: Partial<RoomSettings>) => void;
  disabled?: boolean;
  /** Recibe los campos ya armados y los ubica entre su encabezado y sus botones. */
  children: (fields: ReactNode) => ReactNode;
}) {
  const [maps, setMaps] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const back = useCallback(() => {
    setMaps(false);
    // el foco vuelve al botón que abrió la lista
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[data-all-maps]')?.focus({ preventScroll: true }));
  }, []);
  return (
    <div className={`panel ${className}${maps ? ' show-maps' : ''}`} ref={panel}>
      {maps ? (
        <AllMaps value={s.courseId} onChange={(courseId) => onChange({ courseId })} disabled={disabled} onBack={back} />
      ) : (
        children(<SettingsFields s={s} onChange={onChange} disabled={disabled} onAllMaps={() => setMaps(true)} />)
      )}
    </div>
  );
}

function SettingsFields({ s, onChange, disabled, onAllMaps }: { s: RoomSettings; onChange: (p: Partial<RoomSettings>) => void; disabled?: boolean; onAllMaps: () => void }) {
  const course = getCourse(s.courseId);
  const maxHoles = Math.min(RULES.maxHoles, course.holes.length);
  const minHoles = Math.min(RULES.minHoles, maxHoles);
  const maxPar = Math.max(...course.holes.map((h) => h.par));
  const advised = recommendedTime(maxPar);
  const short = s.timeLimit < advised;
  return (
    <>
    <CoursePicker value={s.courseId} onChange={(courseId) => onChange({ courseId })} disabled={disabled} onAll={onAllMaps} />
    <div className="form-grid">
      <label>{t('Hoyos', 'Holes')}</label>
      <div className="row">
        <input type="range" min={minHoles} max={maxHoles} value={Math.min(s.holeCount, maxHoles)} disabled={disabled} onChange={(e) => onChange({ holeCount: Number(e.target.value) })} />
        <span className="num big">{Math.min(s.holeCount, maxHoles)}</span>
      </div>

      <label>{t('Orden', 'Order')}</label>
      <Segmented
        value={s.order}
        disabled={disabled}
        options={[
          { value: 'seq', label: t('En orden', 'In order') },
          { value: 'random', label: t('Aleatorio', 'Random') },
        ]}
        onChange={(order) => onChange({ order })}
      />

      <label>{t('Tiempo por hoyo', 'Time per hole')}</label>
      <div>
      <div className="row">
        <input type="range" min={30} max={300} step={15} value={s.timeLimit} disabled={disabled} onChange={(e) => onChange({ timeLimit: Number(e.target.value) })} />
        <span className="num">{fmtTime(s.timeLimit * 1000)}</span>
      </div>
      {short && (
        <div className="time-warning" role="status">
          <Icon name="warn" size={18} />
          <p>
            {t(
              `Puede quedar corto: este mapa tiene hoyos de par ${maxPar}. Recomendado: ${fmtTime(advised * 1000)}.`,
              `This may be tight: this map has par ${maxPar} holes. Recommended: ${fmtTime(advised * 1000)}.`,
            )}
          </p>
          {!disabled && (
            <button type="button" className="btn small" onClick={() => onChange({ timeLimit: advised })}>
              {t('Usar', 'Use')} {fmtTime(advised * 1000)}
            </button>
          )}
        </div>
      )}
      </div>

      <label>{t('Choque entre pelotas', 'Ball collisions')}</label>
      <Segmented
        value={s.collisions ? 'on' : 'off'}
        disabled={disabled}
        options={[
          { value: 'on', label: t('Sí', 'On') },
          { value: 'off', label: t('No', 'Off') },
        ]}
        onChange={(v) => onChange({ collisions: v === 'on' })}
      />

      <label>{t('Máx. jugadores', 'Max. players')}</label>
      <div className="row">
        <input type="range" min={2} max={RULES.maxPlayers} value={s.maxPlayers} disabled={disabled} onChange={(e) => onChange({ maxPlayers: Number(e.target.value) })} />
        <span className="num">{s.maxPlayers}</span>
      </div>
    </div>
    </>
  );
}

export function CreateRoom() {
  const set = useApp((s) => s.set);
  const error = useApp((s) => s.error);
  const [settings, setSettings] = useState<RoomSettings>({ ...DEFAULT_SETTINGS });
  const [password, setPassword] = useState('');
  // el mapa elegido se ve de fondo
  useEffect(() => set({ previewCourse: settings.courseId }), [set, settings.courseId]);
  useEffect(() => () => set({ previewCourse: null }), [set]);
  return (
    <div className="screen form-screen">
      <SettingsPanel className="form-card" s={settings} onChange={(p) => setSettings((s) => ({ ...s, ...p }))}>
        {(fields) => (
          <>
            <div className="form-head">
              <button className="icon-btn" onClick={() => set({ screen: 'menu', error: null })} aria-label={t('Volver', 'Back')}>
                ←
              </button>
              <h2>{t('Crear sala', 'Create room')}</h2>
            </div>
            {fields}
            <div className="form-grid">
              <label>{t('Contraseña (opcional)', 'Password (optional)')}</label>
              <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Sin contraseña', 'No password')} maxLength={32} autoComplete="off" />
            </div>
            {error && <div className="error">{error}</div>}
            <button className="btn primary big wide" onClick={() => createRoom(settings, password)}>
              {t('Crear y entrar', 'Create and enter')}
            </button>
          </>
        )}
      </SettingsPanel>
      <ConnectingOverlay />
    </div>
  );
}

export function JoinRoom() {
  const set = useApp((s) => s.set);
  const error = useApp((s) => s.error);
  const invite = useApp((s) => s.invite);
  const ball = useApp((s) => s.profile.ball);
  const [code, setCode] = useState(invite?.code ?? '');
  const [password, setPassword] = useState(invite?.password ?? '');
  return (
    <div className="screen form-screen">
      <div className="panel form-card narrow">
        <div className="form-head">
          <button className="icon-btn" onClick={() => set({ screen: 'menu', error: null, invite: null })} aria-label={t('Volver', 'Back')}>
            ←
          </button>
          <h2>{t('Unirse a una sala', 'Join a room')}</h2>
        </div>
        {invite && (
          <p className="invite-note">
            <BallIcon id={ball} size={22} /> {t('Te invitaron a', 'You were invited to')} <b>{invite.code}</b>. {t('Elegí tu nombre y entrá.', 'Pick your name and enter.')}
          </p>
        )}
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            unlockAudio();
            joinRoom(code, password);
          }}
        >
          {invite && (
            <>
              <label>{t('Tu nombre', 'Your name')}</label>
              <NameInline />
            </>
          )}
          <label>{t('Código', 'Code')}</label>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="GOLF-XXXXX" maxLength={14} autoFocus={!invite} spellCheck={false} className="code-input" />
          <label>{t('Contraseña', 'Password')}</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Si la sala tiene', 'If the room has one')} maxLength={32} autoComplete="off" />
          <span />
          <button className="btn primary big" type="submit">
            {t('Entrar', 'Enter')}
          </button>
        </form>
        {error && <div className="error">{error}</div>}
      </div>
      <ConnectingOverlay />
    </div>
  );
}

function NameInline() {
  const name = useApp((s) => s.profile.name);
  const setProfile = useApp((s) => s.setProfile);
  return <input value={name} maxLength={16} placeholder={t('Tu nombre', 'Your name')} onChange={(e) => setProfile({ name: e.target.value })} autoFocus />;
}
