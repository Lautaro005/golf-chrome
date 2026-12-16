// Menú principal, crear sala y unirse a sala.

import { useState } from 'react';
import { play, unlockAudio } from '../audio/sfx';
import { RULES } from '../game/constants';
import { COURSE_LIST } from '../game/levels/courses';
import type { CourseId } from '../game/levels/types';
import { DEFAULT_SETTINGS, type RoomSettings } from '../game/match/protocol';
import { useApp } from '../state/store';
import { cancelConnecting, createRoom, joinRoom, netModeFromUrl } from './actions';
import { BallIcon, BallPicker, Segmented } from './common';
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
            <span>Tu pelota</span>
            <BallPicker value={profile.ball} onChange={(ball) => setProfile({ ball })} />
          </div>
          {error && <div className="error">{error}</div>}
          <div className="menu-actions">
            <button className="btn primary big" onClick={() => go('create')}>
              Crear sala
            </button>
            <button className="btn big" onClick={() => go('join')}>
              Unirse a una sala
            </button>
          </div>
          <div className="menu-secondary">
            <button
              className="btn ghost"
              onClick={() => {
                unlockAudio();
                if (!profile.name.trim()) setProfile({ name: 'Jugador' });
                createRoom({ ...DEFAULT_SETTINGS }, '', 'offline');
              }}
            >
              Práctica solo
            </button>
            <button className="btn ghost" onClick={() => set({ helpOpen: true })}>
              Cómo jugar
            </button>
            <button className="btn ghost" onClick={() => set({ settingsOpen: true })}>
              Ajustes
            </button>
          </div>
        </div>
        <footer className="menu-foot">
          P2P sin servidores · {netModeFromUrl() === 'local' ? 'modo LOCAL (pestañas del mismo navegador)' : 'online'} · v{__APP_VERSION__}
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

export function CourseCards({ value, onChange, disabled }: { value: CourseId; onChange: (c: CourseId) => void; disabled?: boolean }) {
  return (
    <div className="course-cards">
      {COURSE_LIST.map((c) => (
        <button key={c.id} type="button" disabled={disabled} className={`course-card ${c.id}${value === c.id ? ' selected' : ''}`} onClick={() => onChange(c.id)}>
          <div className="course-art" />
          <div className="course-info">
            <strong>{c.name}</strong>
            <span>{c.tagline}</span>
            <small>{c.holes.length} hoyos</small>
          </div>
        </button>
      ))}
    </div>
  );
}

export function SettingsFields({ s, onChange, disabled }: { s: RoomSettings; onChange: (p: Partial<RoomSettings>) => void; disabled?: boolean }) {
  const course = COURSE_LIST.find((c) => c.id === s.courseId)!;
  const maxHoles = Math.min(RULES.maxHoles, course.holes.length);
  const minHoles = Math.min(RULES.minHoles, maxHoles);
  return (
    <div className="form-grid">
      <label>Mapa</label>
      <CourseCards value={s.courseId} onChange={(courseId) => onChange({ courseId })} disabled={disabled} />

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
