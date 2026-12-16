// Ajustes y "Cómo jugar".

import { useState } from 'react';
import { setVolume } from '../audio/sfx';
import { useApp, type InputKind } from '../state/store';
import { startTutorial } from './actions';
import { Icon } from './icons';
import { RichText } from './Tutorial';
import { fmtDate, releases } from './changelog';
import { Modal, Segmented } from './common';

export function SettingsModal() {
  const prefs = useApp((s) => s.prefs);
  const setPrefs = useApp((s) => s.setPrefs);
  const close = () => useApp.getState().set({ settingsOpen: false });
  return (
    <Modal title="Ajustes" onClose={close}>
      <div className="form-grid">
        <label>Volumen</label>
        <div className="row">
          <input
            type="range" min={0} max={1} step={0.05} value={prefs.volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setPrefs({ volume: v });
              setVolume(v);
            }}
          />
          <span className="num">{Math.round(prefs.volume * 100)}%</span>
        </div>

        <label>Modo de tiro</label>
        <div>
          <Segmented
            value={prefs.controlMode}
            options={[
              { value: 'drag', label: 'Arrastrar' },
              { value: 'swing', label: 'Swing' },
            ]}
            onChange={(v) => setPrefs({ controlMode: v })}
          />
          <p className="hint">
            {prefs.controlMode === 'drag'
              ? 'Mantené click y arrastrá hacia atrás: la distancia define la fuerza. Soltá para tirar.'
              : 'Mantené click, llevá el mouse hacia atrás y empujalo hacia adelante: la velocidad del empuje define la fuerza.'}
          </p>
        </div>

        <label>Sensibilidad de cámara</label>
        <div className="row">
          <input type="range" min={0.3} max={2.5} step={0.1} value={prefs.sensitivity} onChange={(e) => setPrefs({ sensitivity: Number(e.target.value) })} />
          <span className="num">{prefs.sensitivity.toFixed(1)}×</span>
        </div>

        <label>Calidad gráfica</label>
        <div>
          <Segmented
            value={prefs.quality}
            options={[
              { value: 'high', label: 'Alta' },
              { value: 'low', label: 'Liviana' },
            ]}
            onChange={(v) => setPrefs({ quality: v })}
          />
          <p className="hint">Liviana desactiva sombras, reflejos y brillo (bloom). Ideal para notebooks sin placa de video.</p>
        </div>
      </div>
    </Modal>
  );
}

type HelpTab = 'controles' | 'reglas' | 'obstaculos';

const CONTROLS: Record<InputKind, [string, string][]> = {
  mouse: [
    ['Tirar', '[[Click]] y arrastrar hacia atrás: más lejos = más fuerte. Soltar para tirar'],
    ['Tirar con medidor', 'Mantener [[Espacio]] y soltar'],
    ['Apuntar', '[[A]] [[D]] o [[←]] [[→]]'],
    ['Girar la cámara', '[[Click derecho]] y arrastrar · [[W]] [[S]] inclinan'],
    ['Zoom', '[[Rueda]]'],
    ['Vista aérea', '[[F]]'],
    ['Volver al lugar seguro (+1)', 'Mantener [[R]]'],
    ['Puntajes', 'Mantener [[Tab]]'],
    ['Cambiar a quién mirás', '[[Q]] [[E]]'],
    ['Menú', '[[Esc]]'],
  ],
  touch: [
    ['Tirar', '**Un dedo**: arrastrar hacia atrás y soltar'],
    ['Cancelar el tiro', 'Volver el dedo al punto de partida'],
    ['Girar la cámara', '**Dos dedos** o los botones [[⟲]] [[⟳]]'],
    ['Zoom', 'Pellizcar con dos dedos'],
    ['Vista aérea', '[[👁]]'],
    ['Volver al lugar seguro (+1)', 'Mantener [[↺]]'],
    ['Puntajes', 'Mantener [[▤]]'],
    ['Cambiar a quién mirás', '[[‹]] [[›]]'],
    ['Menú', '[[☰]]'],
  ],
  pad: [
    ['Tirar con medidor', 'Mantener [[A]] y soltar'],
    ['Tirar con gatillo', '[[RT]]: la fuerza es lo que apretás. Soltá para tirar'],
    ['Cancelar el tiro', '[[B]]'],
    ['Apuntar', '**Stick izquierdo** · [[LB]] [[RB]] para el ajuste fino'],
    ['Cámara', '**Stick derecho** · [[▲]] [[▼]] zoom'],
    ['Vista aérea', '[[Y]]'],
    ['Volver al lugar seguro (+1)', 'Mantener [[X]]'],
    ['Puntajes', 'Mantener [[Select]]'],
    ['Cambiar a quién mirás', '[[LB]] [[RB]]'],
    ['Menú', '[[Start]]'],
    ['En los menús', 'Cruceta o stick para moverte, [[A]] elegir, [[B]] volver'],
  ],
};

const OBSTACLES: [string, string, string][] = [
  ['sand', 'Arena', 'Frena muchísimo: pegale fuerte.'],
  ['ice', 'Hielo', 'Casi no frena: tirá suave.'],
  ['water', 'Agua y vacío', 'Volvés al último lugar seguro, sin golpe de castigo.'],
  ['ramp', 'Rampas', 'Para subir hace falta fuerza; si no, la pelota vuelve.'],
  ['boost', 'Flechas', 'Aceleran la pelota hacia donde apuntan.'],
  ['jump', 'Trampolín', 'Hace saltar la pelota sobre huecos y paredes.'],
  ['portal', 'Portales', 'Entrás por uno y salís por su pareja.'],
  ['bumper', 'Hongos y cactus', 'Rebotan fuerte para cualquier lado.'],
  ['spinner', 'Molinetes', 'Giran sin parar: esperá el hueco.'],
  ['slider', 'Bloques móviles', 'Van y vienen: medí el tiempo.'],
  ['wind', 'Viento y cintas', 'Empujan la pelota mientras está encima.'],
];

export function HelpModal() {
  const close = () => useApp.getState().set({ helpOpen: false });
  const inRoom = useApp((s) => !!s.session);
  const input = useApp((s) => s.input);
  const [tab, setTab] = useState<HelpTab>('controles');
  const [device, setDevice] = useState<InputKind>(input);
  return (
    <Modal title="Cómo jugar" onClose={close} wide>
      <div className="help">
        <div className="tut-hero">
          <div className="tut-hero-art" aria-hidden="true">
            <span className="hero-ball" />
            <span className="hero-flag" />
          </div>
          <div className="tut-hero-body">
            <h3>Aprendé jugando</h3>
            <p>
              Un hoyo guiado con todo lo que hay en el juego: tiros, rampas, arena, hielo, flechas, hongos, agua, trampolín,
              portales y molinetes. Te lleva unos 5 minutos.
            </p>
            <div className="tut-hero-actions">
              <button className="btn primary big" onClick={() => void startTutorial()} disabled={inRoom}>
                <Icon name="play" size={18} /> Jugar tutorial
              </button>
              {inRoom && <span className="hint">Salí de la sala para jugarlo.</span>}
            </div>
          </div>
        </div>

        <div className="help-tabs">
          <Segmented
            value={tab}
            options={[
              { value: 'controles', label: 'Controles' },
              { value: 'reglas', label: 'Reglas' },
              { value: 'obstaculos', label: 'Obstáculos' },
            ]}
            onChange={setTab}
          />
          {tab === 'controles' && (
            <div className="device-switch" role="radiogroup" aria-label="Dispositivo">
              {(
                [
                  ['mouse', 'Mouse y teclado', 'mouse'],
                  ['touch', 'Táctil', 'touch'],
                  ['pad', 'Joystick', 'pad'],
                ] as const
              ).map(([k, label, icon]) => (
                <button key={k} type="button" role="radio" aria-checked={device === k} className={device === k ? 'on' : ''} onClick={() => setDevice(k)} title={label}>
                  <Icon name={icon} size={18} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'controles' && (
          <dl className="controls-table">
            {CONTROLS[device].map(([what, how]) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>
                  <RichText text={how} />
                </dd>
              </div>
            ))}
          </dl>
        )}

        {tab === 'reglas' && (
          <ol className="rules">
            <li>
              <b>Todos juegan el hoyo al mismo tiempo.</b> Embocá con la menor cantidad de golpes antes de que se acabe el reloj (1:30 por defecto; los hoyos más largos tienen más tiempo).
            </li>
            <li>
              <b>Máximo 12 golpes por hoyo</b> (un poco más en los hoyos de par alto). Si se acaba el tiempo sin embocar: tus golpes + 2, como mínimo par + 2.
            </li>
            <li>
              <b>Caer al agua o al vacío no suma golpes de castigo:</b> la pelota vuelve al último lugar donde estaba quieta. Volver a mano con R suma +1.
            </li>
            <li>
              <b>Cuando embocás pasás a espectador</b> y mirás a los que siguen jugando. El hoyo termina cuando embocan todos o se acaba el tiempo.
            </li>
            <li>
              <b>Gana quien tenga menos golpes</b> al final del recorrido.
            </li>
          </ol>
        )}

        {tab === 'obstaculos' && (
          <ul className="obstacles">
            {OBSTACLES.map(([k, name, desc]) => (
              <li key={k}>
                <span className={'ob-swatch ' + k} aria-hidden="true" />
                <div>
                  <b>{name}</b>
                  <span>{desc}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** **negrita** y `código` sin usar innerHTML. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>;
        if (p.startsWith('`')) return <code key={i}>{p.slice(1, -1)}</code>;
        const link = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(p);
        if (link) return <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

const GROUP_CLASS: Record<string, string> = {
  agregado: 'add', cambiado: 'change', arreglado: 'fix', corregido: 'fix', quitado: 'remove', eliminado: 'remove', seguridad: 'security', obsoleto: 'remove',
};

export function ChangelogModal({ onClose }: { onClose: () => void }) {
  const list = releases();
  return (
    <Modal title="Changelog" onClose={onClose} wide>
      <div className="changelog">
        {list.map((r) => {
          const current = r.version === __APP_VERSION__;
          return (
            <section key={r.version} className={'release' + (current ? ' current' : '')}>
              <header>
                <h3>{/^\d/.test(r.version) ? 'v' + r.version : r.version}</h3>
                {current && <span className="tag me">Esta versión</span>}
                {r.date && <time dateTime={r.date}>{fmtDate(r.date)}</time>}
              </header>
              {r.intro.map((p, i) => (
                <p key={i} className="release-intro">
                  <Inline text={p} />
                </p>
              ))}
              {r.groups.map((g) => (
                <div key={g.title} className={'release-group ' + (GROUP_CLASS[g.title.toLowerCase()] ?? 'change')}>
                  <h4>{g.title}</h4>
                  <ul>
                    {g.items.map((it, i) => (
                      <li key={i}>
                        <Inline text={it.text} />
                        {it.sub.length > 0 && (
                          <ul>
                            {it.sub.map((sub, k) => (
                              <li key={k}>
                                <Inline text={sub} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
