// Menú principal, crear sala y unirse a sala.

import { useState } from 'react';
import { play, unlockAudio } from '../audio/sfx';
import { RULES } from '../game/constants';
import { COURSE_LIST, getCourse } from '../game/levels/courses';
import type { CourseId } from '../game/levels/types';
import { DEFAULT_SETTINGS, type RoomSettings } from '../game/match/protocol';
import { useApp } from '../state/store';
import { cancelConnecting, createRoom, joinRoom, netModeFromUrl } from './actions';
import { BallCarousel, BallIcon, ballName, Carousel, Modal, Segmented } from './common';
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
      <p>Minigolf multijugador en el navegador</p>
    </div>
  );
}

function NameField() {
  const name = useApp((s) => s.profile.name);
  const setProfile = useApp((s) => s.setProfile);
  return (
    <label className="field">
      <span>Tu nombre</span>
      <input value={name} maxLength={16} placeholder="Escribí tu nombre" onChange={(e) => setProfile({ name: e.target.value })} autoComplete="nickname" spellCheck={false} />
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
          Cancelar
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
      set({ error: 'Poné tu nombre antes de jugar.' });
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
              Tu pelota <b>{ballName(profile.ball)}</b>
            </span>
            <BallCarousel value={profile.ball} onChange={(ball) => setProfile({ ball })} />
          </div>
          {error && <div className="error">{error}</div>}
          <nav className="menu-actions" aria-label="Jugar">
            <button className="btn primary big menu-btn" onClick={() => go('create')}>
              <Icon name="plus" /> <span>Crear sala</span>
            </button>
            <button className="btn big menu-btn" onClick={() => go('join')}>
              <Icon name="enter" /> <span>Unirse a una sala</span>
            </button>
            <button
              className="btn big menu-btn soft"
              onClick={() => {
                unlockAudio();
                if (!profile.name.trim()) setProfile({ name: 'Jugador' });
                createRoom({ ...DEFAULT_SETTINGS }, '', 'offline');
              }}
            >
              <Icon name="flag" /> <span>Práctica solo</span>
            </button>
            <div className="menu-row">
              <button className="btn menu-btn soft" onClick={() => set({ helpOpen: true })}>
                <Icon name="help" /> <span>Cómo jugar</span>
              </button>
              <button className="btn icon-square soft" onClick={() => set({ settingsOpen: true })} aria-label="Ajustes" title="Ajustes">
                <Icon name="gear" size={22} />
              </button>
            </div>
          </nav>
        </div>
        <footer className="menu-foot">
          P2P sin servidores · {netModeFromUrl() === 'local' ? 'modo LOCAL (pestañas del mismo navegador)' : 'online'}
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
        <strong>{c.name}</strong>
        <span>{big ? c.description : c.tagline}</span>
        <small>
          {c.holes.length} hoyos · par {parTotal}
        </small>
      </div>
    </button>
  );
}

/** Elegir mapa: título + "Ver todos" en la misma fila y un carrusel de tarjetas abajo. */
export function CoursePicker({ value, onChange, disabled }: { value: CourseId; onChange: (c: CourseId) => void; disabled?: boolean }) {
  const [all, setAll] = useState(false);
  const idx = COURSE_LIST.findIndex((c) => c.id === value);
  return (
    <section className="course-picker">
      <div className="section-head">
        <h3>Mapa</h3>
        <button type="button" className="btn ghost small" onClick={() => setAll(true)}>
          <Icon name="grid" size={16} /> Ver todos los mapas
        </button>
      </div>
      <Carousel label="Mapas" selected={idx} className="course-carousel overlay">
        {COURSE_LIST.map((c) => (
          <CourseCard key={c.id} c={c} selected={c.id === value} disabled={disabled} onPick={() => onChange(c.id)} />
        ))}
      </Carousel>
      {all && (
        <Modal title="Todos los mapas" onClose={() => setAll(false)} wide>
          <div className="course-gallery">
            {COURSE_LIST.map((c) => (
              <CourseCard
                key={c.id}
                c={c}
                big
                selected={c.id === value}
                disabled={disabled}
                onPick={() => {
                  onChange(c.id);
                  setAll(false);
                }}
              />
            ))}
          </div>
          {disabled && <p className="hint">El mapa lo elige el anfitrión.</p>}
        </Modal>
      )}
    </section>
  );
}

export function SettingsFields({ s, onChange, disabled }: { s: RoomSettings; onChange: (p: Partial<RoomSettings>) => void; disabled?: boolean }) {
  const course = getCourse(s.courseId);
  const maxHoles = Math.min(RULES.maxHoles, course.holes.length);
  const minHoles = Math.min(RULES.minHoles, maxHoles);
  return (
    <>
    <CoursePicker value={s.courseId} onChange={(courseId) => onChange({ courseId })} disabled={disabled} />
    <div className="form-grid">
      <label>Hoyos</label>
      <div className="row">
        <input type="range" min={minHoles} max={maxHoles} value={Math.min(s.holeCount, maxHoles)} disabled={disabled} onChange={(e) => onChange({ holeCount: Number(e.target.value) })} />
        <span className="num big">{Math.min(s.holeCount, maxHoles)}</span>
      </div>

      <label>Orden</label>
      <Segmented
        value={s.order}
        disabled={disabled}
        options={[
          { value: 'seq', label: 'En orden' },
          { value: 'random', label: 'Aleatorio' },
        ]}
        onChange={(order) => onChange({ order })}
      />

      <label>Tiempo por hoyo</label>
      <div className="row">
        <input type="range" min={30} max={300} step={15} value={s.timeLimit} disabled={disabled} onChange={(e) => onChange({ timeLimit: Number(e.target.value) })} />
        <span className="num">{Math.floor(s.timeLimit / 60)}:{String(s.timeLimit % 60).padStart(2, '0')}</span>
      </div>

      <label>Choque entre pelotas</label>
      <Segmented
        value={s.collisions ? 'on' : 'off'}
        disabled={disabled}
        options={[
          { value: 'on', label: 'Sí' },
          { value: 'off', label: 'No' },
        ]}
        onChange={(v) => onChange({ collisions: v === 'on' })}
      />

      <label>Máx. jugadores</label>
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
  return (
    <div className="screen form-screen">
      <div className="panel form-card">
        <div className="form-head">
          <button className="icon-btn" onClick={() => set({ screen: 'menu', error: null })} aria-label="Volver">
            ←
          </button>
          <h2>Crear sala</h2>
        </div>
        <SettingsFields s={settings} onChange={(p) => setSettings((s) => ({ ...s, ...p }))} />
        <div className="form-grid">
          <label>Contraseña (opcional)</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Sin contraseña" maxLength={32} autoComplete="off" />
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn primary big wide" onClick={() => createRoom(settings, password)}>
          Crear y entrar
        </button>
      </div>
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
          <button className="icon-btn" onClick={() => set({ screen: 'menu', error: null, invite: null })} aria-label="Volver">
            ←
          </button>
          <h2>Unirse a una sala</h2>
        </div>
        {invite && (
          <p className="invite-note">
            <BallIcon id={ball} size={22} /> Te invitaron a <b>{invite.code}</b>. Elegí tu nombre y entrá.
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
              <label>Tu nombre</label>
              <NameInline />
            </>
          )}
          <label>Código</label>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="GOLF-XXXXX" maxLength={14} autoFocus={!invite} spellCheck={false} className="code-input" />
          <label>Contraseña</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Si la sala tiene" maxLength={32} autoComplete="off" />
          <span />
          <button className="btn primary big" type="submit">
            Entrar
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
  return <input value={name} maxLength={16} placeholder="Tu nombre" onChange={(e) => setProfile({ name: e.target.value })} autoFocus />;
}
