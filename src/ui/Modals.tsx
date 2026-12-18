// "Cómo jugar" y Changelog (los ajustes están en Settings.tsx).

import { useState } from 'react';
import { t } from '../i18n';
import { useApp, type InputKind } from '../state/store';
import { startTutorial } from './actions';
import { Icon } from './icons';
import { RichText } from './Tutorial';
import { fmtDate, releases } from './changelog';
import { Modal, Segmented } from './common';

type HelpTab = 'controles' | 'reglas' | 'obstaculos';

function controls(device: InputKind): [string, string][] {
  const shoot = t('Tirar', 'Shoot');
  const aim = t('Apuntar', 'Aim');
  const cancel = t('Cancelar el tiro', 'Cancel the shot');
  const top = t('Vista aérea', 'Top view');
  const safe = t('Volver al lugar seguro (+1)', 'Back to the last safe spot (+1)');
  const scores = t('Puntajes', 'Scores');
  const watch = t('Cambiar a quién mirás', 'Change who you watch');
  const menu = t('Menú', 'Menu');
  const hold = t('Mantener', 'Hold');
  switch (device) {
    case 'mouse':
      return [
        [shoot, t('[[Click]] y arrastrar hacia atrás: más lejos = más fuerte. Soltar para tirar', '[[Click]] and drag back: further = harder. Release to shoot')],
        [t('Tirar con el teclado', 'Shoot with the keyboard'), t('Mantener [[Espacio]]: [[W]] sube la fuerza y [[S]] la baja. Soltar [[Espacio]] para tirar', 'Hold [[Space]]: [[W]] raises the power and [[S]] lowers it. Release [[Space]] to shoot')],
        [cancel, t('Dejar la fuerza en 0 y soltar', 'Leave the power at 0 and release')],
        [aim, t('[[A]] [[D]] o [[←]] [[→]]', '[[A]] [[D]] or [[←]] [[→]]')],
        [t('Girar la cámara', 'Turn the camera'), t('[[Click derecho]] y arrastrar · [[W]] [[S]] inclinan', '[[Right click]] and drag · [[W]] [[S]] tilt')],
        [t('Zoom', 'Zoom'), t('[[Rueda]]', '[[Wheel]]')],
        [top, '[[F]]'],
        [safe, `${hold} [[R]]`],
        [scores, `${hold} [[Tab]]`],
        [watch, '[[Q]] [[E]]'],
        [menu, '[[Esc]]'],
      ];
    case 'touch':
      return [
        [shoot, t('**Un dedo**: arrastrar hacia atrás y soltar', '**One finger**: drag back and release')],
        [cancel, t('Volver el dedo al punto de partida', 'Move your finger back to where it started')],
        [t('Girar la cámara', 'Turn the camera'), t('**Dos dedos** o los botones [[⟲]] [[⟳]]', '**Two fingers** or the buttons [[⟲]] [[⟳]]')],
        ['Zoom', t('Pellizcar con dos dedos', 'Pinch with two fingers')],
        [top, '[[👁]]'],
        [safe, `${hold} [[↺]]`],
        [scores, `${hold} [[▤]]`],
        [watch, '[[‹]] [[›]]'],
        [menu, '[[☰]]'],
      ];
    case 'pad':
      return [
        [shoot, t('Mantener [[A]]: el **stick izquierdo** o [[▲]] [[▼]] suben y bajan la fuerza. Soltar [[A]] para tirar', 'Hold [[A]]: the **left stick** or [[▲]] [[▼]] raise and lower the power. Release [[A]] to shoot')],
        [t('Tirar con el gatillo', 'Shoot with the trigger'), t('[[RT]]: la fuerza es lo que apretás. Soltá para tirar', '[[RT]]: the power is how hard you press. Release to shoot')],
        [cancel, '[[B]]'],
        [aim, t('**Stick izquierdo** · [[LB]] [[RB]] para el ajuste fino', '**Left stick** · [[LB]] [[RB]] for fine aim')],
        [t('Cámara', 'Camera'), t('**Stick derecho** · [[▲]] [[▼]] zoom', '**Right stick** · [[▲]] [[▼]] zoom')],
        [top, '[[Y]]'],
        [safe, `${hold} [[X]]`],
        [scores, `${hold} [[Select]]`],
        [watch, '[[LB]] [[RB]]'],
        [menu, '[[Start]]'],
        [t('En los menús', 'In the menus'), t('Cruceta o stick para moverte, [[A]] elegir, [[B]] volver', 'D-pad or stick to move, [[A]] select, [[B]] back')],
      ];
  }
}

const obstacles = (): [string, string, string][] => [
  ['sand', t('Arena', 'Sand'), t('Frena muchísimo: pegale fuerte.', 'Slows you down a lot: hit it hard.')],
  ['ice', t('Hielo', 'Ice'), t('Casi no frena: tirá suave.', 'Barely slows you down: shoot softly.')],
  ['water', t('Agua, lava y vacío', 'Water, lava and void'), t('Volvés al último lugar seguro, sin golpe de castigo.', 'You go back to the last safe spot, with no penalty.')],
  ['ramp', t('Rampas', 'Ramps'), t('Para subir hace falta fuerza; si no, la pelota vuelve.', 'You need power to climb, or the ball rolls back.')],
  ['boost', t('Flechas', 'Arrows'), t('Aceleran la pelota hacia donde apuntan.', 'They speed up the ball in their direction.')],
  ['jump', t('Trampolín', 'Trampoline'), t('Hace saltar la pelota sobre huecos y paredes.', 'Makes the ball jump over gaps and walls.')],
  ['portal', t('Portales', 'Portals'), t('Entrás por uno y salís por su pareja.', 'Go in through one and out through its pair.')],
  ['bumper', t('Hongos y cactus', 'Mushrooms and cacti'), t('Rebotan fuerte para cualquier lado.', 'They bounce hard in any direction.')],
  ['spinner', t('Molinetes', 'Windmills'), t('Giran sin parar: esperá el hueco.', 'They never stop spinning: wait for the gap.')],
  ['slider', t('Bloques móviles', 'Moving blocks'), t('Van y vienen: medí el tiempo.', 'They slide back and forth: time it right.')],
  ['wind', t('Viento, cintas y vapor', 'Wind, belts and steam'), t('Empujan la pelota mientras está encima. El vapor sale de a ratos.', 'They push the ball while it is on them. Steam comes in bursts.')],
  ['cannon', t('Cañón', 'Cannon'), t('Entrá rodando: la mecha se prende sola y te tira hasta el aro blanco.', 'Roll in: the fuse lights itself and fires you to the white ring.')],
  ['flume', t('Tobogán', 'Slide'), t('La pelota baja sola hasta la otra punta.', 'The ball rides it all the way to the other end.')],
  ['geyser', t('Géiser', 'Geyser'), t('Burbujea y escupe. Con aro de color te lleva a otro lado; sin aro, te corre.', 'It bubbles, then blows. With a coloured ring it carries you somewhere; without one it just throws you off.')],
  ['pendulum', t('Péndulo', 'Pendulum'), t('Una roca colgada que barre el paso: cruzá cuando se aleja.', 'A hanging rock that sweeps the path: cross as it swings away.')],
  ['boulder', t('Rocas que ruedan', 'Rolling boulders'), t('Salen de una cueva y entran en otra, siempre al mismo ritmo.', 'They leave one cave and enter another, always on the same beat.')],
  ['columns', t('Columnas de basalto', 'Basalt columns'), t('Suben y bajan. Se pasa cuando están al ras del piso.', 'They rise and fall. Cross while they are level with the ground.')],
  ['disc', t('Disco giratorio', 'Spinning disc'), t('Arrastra la pelota para el lado que gira.', 'It drags the ball the way it spins.')],
  ['bombs', t('Bombas de lava', 'Lava bombs'), t('Caen donde se prende el círculo rojo y empujan todo lo que esté cerca.', 'They land where the red ring lights up and push everything nearby.')],
];

const rules = (): [string, string][] => [
  [
    t('Todos juegan el hoyo al mismo tiempo.', 'Everyone plays the hole at the same time.'),
    t('Embocá con la menor cantidad de golpes antes de que se acabe el reloj (el tiempo lo elige el anfitrión).', 'Sink the ball in as few strokes as you can before time runs out (the host picks the time).'),
  ],
  [
    t('Máximo 12 golpes por hoyo', 'Up to 12 strokes per hole'),
    t('(un poco más en los hoyos de par alto). Si se acaba el tiempo sin embocar: tus golpes + 2, como mínimo par + 2.', '(a few more on high par holes). If time runs out before you finish: your strokes + 2, at least par + 2.'),
  ],
  [
    t('Caer al agua, a la lava o al vacío no suma golpes de castigo:', 'Falling into water, lava or the void has no penalty:'),
    t('la pelota vuelve al último lugar donde estaba quieta. Volver a mano con R suma +1.', 'the ball goes back to the last place it stood still. Going back by hand with R adds +1.'),
  ],
  [
    t('Cuando embocás pasás a espectador', 'Once you finish you become a spectator'),
    t('y mirás a los que siguen jugando. El hoyo termina cuando embocan todos o se acaba el tiempo.', 'and watch the others play. The hole ends when everyone finishes or time runs out.'),
  ],
  [t('Gana quien tenga menos golpes', 'The fewest strokes wins'), t('al final del recorrido.', 'at the end of the course.')],
];

export function HelpModal() {
  const close = () => useApp.getState().set({ helpOpen: false });
  const inRoom = useApp((s) => !!s.session);
  const input = useApp((s) => s.input);
  const [tab, setTab] = useState<HelpTab>('controles');
  const [device, setDevice] = useState<InputKind>(input);
  return (
    <Modal title={t('Cómo jugar', 'How to play')} onClose={close} wide>
      <div className="help">
        <div className="tut-hero">
          <div className="tut-hero-art" aria-hidden="true">
            <span className="hero-ball" />
            <span className="hero-flag" />
          </div>
          <div className="tut-hero-body">
            <h3>{t('Aprendé jugando', 'Learn by playing')}</h3>
            <p>
              {t(
                'Un hoyo guiado con lo básico del juego: tiros, rampas, arena, hielo, flechas, hongos, agua, trampolín, portales y molinetes. Te lleva unos 5 minutos.',
                'A guided hole with the basics of the game: shots, ramps, sand, ice, arrows, mushrooms, water, a trampoline, portals and windmills. It takes about 5 minutes.',
              )}
            </p>
            <div className="tut-hero-actions">
              <button className="btn primary big" onClick={() => void startTutorial()} disabled={inRoom}>
                <Icon name="play" size={18} /> {t('Jugar tutorial', 'Play tutorial')}
              </button>
              {inRoom && <span className="hint">{t('Salí de la sala para jugarlo.', 'Leave the room to play it.')}</span>}
            </div>
          </div>
        </div>

        <div className="help-tabs">
          <Segmented
            value={tab}
            options={[
              { value: 'controles', label: t('Controles', 'Controls') },
              { value: 'reglas', label: t('Reglas', 'Rules') },
              { value: 'obstaculos', label: t('Obstáculos', 'Obstacles') },
            ]}
            onChange={setTab}
          />
          {tab === 'controles' && (
            <div className="device-switch" role="radiogroup" aria-label={t('Dispositivo', 'Device')}>
              {(
                [
                  ['mouse', t('Mouse y teclado', 'Mouse and keyboard'), 'mouse'],
                  ['touch', t('Táctil', 'Touch'), 'touch'],
                  ['pad', t('Joystick', 'Controller'), 'pad'],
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
            {controls(device).map(([what, how]) => (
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
            {rules().map(([head, rest]) => (
              <li key={head}>
                <b>{head}</b> {rest}
              </li>
            ))}
          </ol>
        )}

        {tab === 'obstaculos' && (
          <ul className="obstacles">
            {obstacles().map(([k, name, desc]) => (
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
  added: 'add', changed: 'change', fixed: 'fix', removed: 'remove', security: 'security', deprecated: 'remove',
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
                {current && <span className="tag me">{t('Esta versión', 'This version')}</span>}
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
