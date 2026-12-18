// Ventana de Ajustes: tres secciones (General, Gráficos, Controles). Cada ajuste es una fila con
// su explicación a la izquierda y el control a la derecha; todo se aplica y se guarda al tocarlo.

import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { play, setVolume } from '../audio/sfx';
import { detectLang, t, type LangPref } from '../i18n';
import { QUALITY, QUALITY_ORDER, useQuality, type Quality, type QualityId, type QualityPref } from '../render/quality';
import { useApp, type Prefs } from '../state/store';
import { Modal, Segmented } from './common';
import { Icon, type IconName } from './icons';

type Section = 'general' | 'graphics' | 'controls';
/** Se recuerda la última sección abierta mientras la página siga abierta. */
let lastSection: Section = 'general';

function Row({ title, hint, children, stack }: { title: string; hint?: ReactNode; children: ReactNode; stack?: boolean }) {
  return (
    <div className={'set-row' + (stack ? ' stack' : '')}>
      <div className="set-text">
        <strong>{title}</strong>
        {hint && <p>{hint}</p>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

function Slider({ label, value, min, max, step, format, onChange, onDone }: {
  label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void; onDone?: () => void;
}) {
  return (
    <div className="set-slider">
      <input
        type="range" aria-label={label} min={min} max={max} step={step} value={value} aria-valuetext={format(value)}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onDone} onKeyUp={onDone}
      />
      <output>{format(value)}</output>
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={'switch' + (checked ? ' on' : '')} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

/** Tarjeta para elegir una opción que necesita explicación. */
function Choice({ on, title, text, onClick, icon }: { on: boolean; title: string; text?: string; onClick: () => void; icon?: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={'choice' + (on ? ' on' : '')} onClick={onClick}>
      {icon}
      <strong>{title}</strong>
      {text && <span>{text}</span>}
    </button>
  );
}

const langName = (l: 'es' | 'en') => (l === 'es' ? 'Español' : 'English');

function General({ prefs, setPrefs }: { prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }) {
  const detected = langName(detectLang());
  return (
    <>
      <Row
        title={t('Idioma', 'Language')}
        hint={t(`En automático usa el del navegador (${detected}).`, `Automatic uses your browser's language (${detected}).`)}
      >
        <Segmented<LangPref>
          value={prefs.lang}
          options={[
            { value: 'auto', label: t('Automático', 'Automatic') },
            { value: 'es', label: 'Español' },
            { value: 'en', label: 'English' },
          ]}
          onChange={(lang) => setPrefs({ lang })}
        />
      </Row>
      <Row title={t('Volumen', 'Volume')} hint={t('Golpes, rebotes y avisos.', 'Hits, bounces and alerts.')}>
        <Slider
          label={t('Volumen', 'Volume')} value={prefs.volume} min={0} max={1} step={0.05}
          format={(v) => (v === 0 ? t('Mudo', 'Muted') : `${Math.round(v * 100)}%`)}
          onChange={(volume) => {
            setPrefs({ volume });
            setVolume(volume);
          }}
          onDone={() => play('hit', 0.6)}
        />
      </Row>
    </>
  );
}

const qualityName = (id: QualityId) => ({ low: t('Baja', 'Low'), medium: t('Media', 'Medium'), high: t('Alta', 'High'), ultra: 'Ultra' })[id];

/** Barritas con el nivel (0 = automática). */
function Level({ n }: { n: number }) {
  return (
    <span className="level" aria-hidden="true">
      {n === 0 ? <b>A</b> : [1, 2, 3, 4].map((k) => <i key={k} className={k <= n ? 'on' : ''} />)}
    </span>
  );
}

/** Qué prende cada nivel, leído de la misma tabla que usa el render. */
function details(q: Quality): [string, string][] {
  const none = t('No', 'Off');
  return [
    [t('Sombras', 'Shadows'), q.shadowMap === 0 ? t('Suaves, fijas', 'Soft, baked') : q.shadowMap <= 1024 ? t('Normales', 'Normal') : q.shadowMap <= 2048 ? t('Nítidas', 'Sharp') : t('Muy nítidas', 'Very sharp')],
    [t('Pasto de la cancha', 'Course grass'), q.turfShells === 0 ? t('Textura', 'Texture') : q.turfShells < 10 ? t('En 3D', '3D blades') : t('En 3D, tupido', 'Dense 3D blades')],
    [t('Árboles y flores', 'Trees and flowers'), q.meadow < 0.3 ? t('Pocos', 'Few') : q.meadow < 1 ? t('Algunos', 'Some') : q.meadow < 2 ? t('Muchos', 'Many') : t('Muchísimos', 'Lots')],
    [t('Texturas', 'Textures'), q.normals ? (q.texSize >= 1024 ? t('Nítidas con relieve', 'Sharp with relief') : t('Con relieve', 'With relief')) : t('Simples', 'Simple')],
    [t('Brillos y color de cine', 'Glow and color grading'), q.post ? t('Sí', 'On') : none],
    [t('Sombra de contacto', 'Contact shadows'), q.ao ? t('Sí', 'On') : none],
  ];
}

function Graphics({ prefs, setPrefs }: { prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }) {
  const q = useQuality();
  const texts: Record<QualityPref, string> = {
    auto: t('Elige según tu compu', 'Picks for your device'),
    low: t('Celulares y notebooks viejas', 'Phones and old laptops'),
    medium: t('Notebooks sin placa de video', 'Laptops without a GPU'),
    high: t('Compus con placa de video', 'Computers with a GPU'),
    ultra: t('Placas de video potentes', 'Powerful GPUs'),
  };
  return (
    <>
      <Row
        stack title={t('Calidad', 'Quality')}
        hint={
          prefs.quality === 'auto'
            ? t(`Ahora usa ${qualityName(q.id)}. Si el juego se traba, baja un nivel sola.`, `Now using ${qualityName(q.id)}. If the game stutters, it drops one level by itself.`)
            : t('Si el juego se traba, bajá un nivel o volvé a Automática.', 'If the game stutters, drop one level or go back to Automatic.')
        }
      >
        <div className="choices quality" role="radiogroup" aria-label={t('Calidad', 'Quality')}>
          {(['auto', ...QUALITY_ORDER] as QualityPref[]).map((id, i) => (
            <Choice key={id} on={prefs.quality === id} icon={<Level n={i} />} title={id === 'auto' ? t('Automática', 'Automatic') : qualityName(id)} text={texts[id]} onClick={() => setPrefs({ quality: id })} />
          ))}
        </div>
        <dl className="set-details">
          {details(QUALITY[q.id]).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Row>
      <Row title={t('Resolución', 'Resolution')} hint={t('Más baja se ve menos nítida, pero corre mucho más fluida.', 'Lower looks less sharp but runs much smoother.')}>
        <Slider label={t('Resolución', 'Resolution')} value={prefs.renderScale} min={0.5} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(renderScale) => setPrefs({ renderScale })} />
      </Row>
      <Row title={t('Mostrar cuadros por segundo', 'Show frames per second')} hint={t('60 o más es fluido.', '60 or more is smooth.')}>
        <Switch label={t('Mostrar cuadros por segundo', 'Show frames per second')} checked={prefs.showFps} onChange={(showFps) => setPrefs({ showFps })} />
      </Row>
    </>
  );
}

function Controls({ prefs, setPrefs }: { prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }) {
  return (
    <>
      <Row stack title={t('Tiro con el mouse', 'Mouse shot')} hint={t('Con Espacio y W / S se puede tirar siempre, en los dos modos.', 'Space with W / S always works, in both modes.')}>
        <div className="choices" role="radiogroup" aria-label={t('Tiro con el mouse', 'Mouse shot')}>
          <Choice
            on={prefs.controlMode === 'drag'} title={t('Arrastrar', 'Drag')} onClick={() => setPrefs({ controlMode: 'drag' })}
            text={t('Mantené click, llevá hacia atrás y soltá. Más lejos = más fuerte.', 'Hold click, pull back and release. Further = harder.')}
          />
          <Choice
            on={prefs.controlMode === 'swing'} title="Swing" onClick={() => setPrefs({ controlMode: 'swing' })}
            text={t('Mantené click, llevá hacia atrás y empujá hacia adelante. Más rápido = más fuerte.', 'Hold click, pull back and push forward. Faster = harder.')}
          />
        </div>
      </Row>
      <Row title={t('Sensibilidad de la cámara', 'Camera sensitivity')} hint={t('Qué tan rápido gira la vista.', 'How fast the view turns.')}>
        <Slider label={t('Sensibilidad de la cámara', 'Camera sensitivity')} value={prefs.sensitivity} min={0.3} max={2.5} step={0.1} format={(v) => `${v.toFixed(1)}×`} onChange={(sensitivity) => setPrefs({ sensitivity })} />
      </Row>
      <Row title={t('Todos los controles', 'All controls')} hint={t('Mouse y teclado, táctil y joystick.', 'Mouse and keyboard, touch and controller.')}>
        <button type="button" className="btn small" onClick={() => useApp.getState().set({ settingsOpen: false, helpOpen: true })}>
          {t('Ver lista', 'See list')}
        </button>
      </Row>
    </>
  );
}

const DEFAULTS: Record<Section, Partial<Prefs>> = {
  general: { lang: 'auto', volume: 0.7 },
  graphics: { quality: 'auto', renderScale: 1, showFps: false },
  controls: { controlMode: 'drag', sensitivity: 1 },
};

export function SettingsModal() {
  const prefs = useApp((s) => s.prefs);
  const setPrefs = useApp((s) => s.setPrefs);
  const [section, setSection] = useState<Section>(lastSection);
  const panel = useId();
  const close = () => useApp.getState().set({ settingsOpen: false });
  const tabs: [Section, IconName, string][] = [
    ['general', 'gear', t('General', 'General')],
    ['graphics', 'screen', t('Gráficos', 'Graphics')],
    ['controls', 'mouse', t('Controles', 'Controls')],
  ];
  const changed = Object.entries(DEFAULTS[section]).some(([k, v]) => prefs[k as keyof Prefs] !== v);
  return (
    <Modal title={t('Ajustes', 'Settings')} onClose={close} wide>
      <div className="settings">
        <div className="set-tabs tabs" role="tablist" aria-label={t('Secciones', 'Sections')}>
          {tabs.map(([id, icon, label]) => (
            <button
              key={id} type="button" role="tab" aria-selected={section === id} aria-controls={panel} className={section === id ? 'on' : ''}
              onClick={() => {
                lastSection = id;
                setSection(id);
              }}
            >
              <Icon name={icon} size={19} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="set-panel" id={panel} role="tabpanel">
          {section === 'general' && <General prefs={prefs} setPrefs={setPrefs} />}
          {section === 'graphics' && <Graphics prefs={prefs} setPrefs={setPrefs} />}
          {section === 'controls' && <Controls prefs={prefs} setPrefs={setPrefs} />}
          <button
            type="button" className="set-reset" disabled={!changed}
            onClick={() => {
              setPrefs(DEFAULTS[section]);
              if (DEFAULTS[section].volume !== undefined) setVolume(DEFAULTS[section].volume!);
            }}
          >
            {t('Volver a los valores de fábrica', 'Restore defaults')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
