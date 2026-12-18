// Tutorial guiado: un hoyo (courses/tutorial.ts) con una estación por cosa a aprender.
// La guía mira la pelota propia y avanza sola cuando llega a la zona de cada estación; la luz
// verde (render/TutorialBeacon) marca a dónde ir. Los textos cambian según se juegue con mouse,
// pantalla táctil o joystick.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { play } from '../audio/sfx';
import { TUTORIAL_ZONES } from '../game/levels/courses/tutorial';
import { DEFAULT_SETTINGS } from '../game/match/protocol';
import type { Session } from '../net/session';
import { strokesText, t, tr, type Bi } from '../i18n';
import { view } from '../render/viewState';
import { useApp, type InputKind } from '../state/store';
import { createRoom, leaveRoom, startTutorial } from './actions';
import { Icon, type IconName } from './icons';

type Check = 'start' | 'look' | 'overview' | 'holed';

interface Step {
  title: Bi;
  /** Texto (o uno por dispositivo). `[[X]]` se dibuja como tecla, `**x**` en negrita. */
  text: Bi | Record<InputKind, Bi>;
  zone?: keyof typeof TUTORIAL_ZONES;
  check?: Check;
}

const safeSpot = (key: string): Bi => [
  `En el **hielo** la pelota casi no frena: tirá suave. Si quedás en un mal lugar, mantené ${key} para volver al último lugar seguro (suma +1).`,
  `On **ice** the ball barely slows down: shoot softly. If you end up in a bad spot, hold ${key} to go back to the last safe one (adds +1).`,
];
const overviewText = (key: string): Bi => [
  `Usá ${key} para ver el hoyo entero desde arriba. De nuevo para volver.`,
  `Use ${key} to see the whole hole from above. Again to go back.`,
];

export const TUTORIAL_STEPS: Step[] = [
  {
    title: ['¡Bienvenido!', 'Welcome!'],
    text: [
      'Vas a recorrer un hoyo con todo lo que hay en el juego. Seguí la **luz verde**: cada estación te enseña algo. Acá no hay reloj ni límite de golpes.',
      'You are going to play a hole with everything in the game. Follow the **green light**: each station teaches you something. There is no clock and no stroke limit here.',
    ],
    check: 'start',
  },
  {
    title: ['Mirá alrededor', 'Look around'],
    text: {
      mouse: [
        'Girá la cámara con [[A]] [[D]] o las flechas, o mantené [[Click derecho]] y arrastrá. Con la [[Rueda]] acercás y alejás.',
        'Turn the camera with [[A]] [[D]] or the arrow keys, or hold [[Right click]] and drag. Use the [[Wheel]] to zoom.',
      ],
      touch: [
        'Arrastrá con **dos dedos** para girar la cámara y pellizcá para acercar. Los botones [[⟲]] [[⟳]] también giran.',
        'Drag with **two fingers** to turn the camera and pinch to zoom. The buttons [[⟲]] [[⟳]] turn it too.',
      ],
      pad: [
        'Con el **stick izquierdo** apuntás y con el **derecho** movés la cámara. [[▲]] [[▼]] en la cruceta acercan y alejan.',
        'Aim with the **left stick** and move the camera with the **right** one. [[▲]] [[▼]] on the D-pad zoom.',
      ],
    },
    check: 'look',
  },
  {
    title: ['Tu primer tiro', 'Your first shot'],
    text: {
      mouse: [
        'Mantené [[Click]], **arrastrá hacia atrás** (más lejos = más fuerte) y soltá. También podés mantener [[Espacio]], regular la fuerza con [[W]] y [[S]], y soltar para tirar.',
        'Hold [[Click]], **drag back** (further = harder) and release. You can also hold [[Space]], set the power with [[W]] and [[S]], and release to shoot.',
      ],
      touch: [
        'Apoyá **un dedo**, arrastrá hacia atrás (más lejos = más fuerte) y soltá. Para cancelar, volvé el dedo al punto de partida.',
        'Put **one finger** down, drag back (further = harder) and release. To cancel, move your finger back to where it started.',
      ],
      pad: [
        'Mantené [[A]], regulá la fuerza con el **stick izquierdo** o [[▲]] [[▼]] y soltá para tirar. Con [[RT]] la fuerza es lo que apretás el gatillo. [[B]] cancela.',
        'Hold [[A]], set the power with the **left stick** or [[▲]] [[▼]] and release to shoot. With [[RT]] the power is how hard you press. [[B]] cancels.',
      ],
    },
    zone: 'A',
  },
  {
    title: ['Rampas', 'Ramps'],
    text: [
      'Para subir una **rampa** hace falta más fuerza: si te quedás corto, la pelota vuelve a bajar.',
      'Climbing a **ramp** takes more power: if you come up short, the ball rolls back down.',
    ],
    zone: 'B',
  },
  {
    title: ['Arena', 'Sand'],
    text: ['La **arena** frena muchísimo. Pegale fuerte para cruzarla de una.', '**Sand** slows you down a lot. Hit it hard to cross it in one go.'],
    zone: 'C',
  },
  {
    title: ['Rebotes', 'Bank shots'],
    text: [
      'Las paredes y barandas **rebotan**. Para doblar la curva apuntá a la pared del fondo y dejá que la pelota rebote hacia el otro carril.',
      'Walls and rails **bounce**. To take the turn, aim at the back wall and let the ball bounce into the other lane.',
    ],
    zone: 'D',
  },
  { title: ['Hielo', 'Ice'], text: { mouse: safeSpot('[[R]]'), touch: safeSpot('[[↺]]'), pad: safeSpot('[[X]]') }, zone: 'E' },
  {
    title: ['Flechas', 'Arrows'],
    text: [
      'Las **flechas** empujan la pelota hacia donde apuntan. Pasá por arriba y dejá que te lleven rampa abajo.',
      '**Arrows** push the ball in their direction. Roll over them and let them take you down the ramp.',
    ],
    zone: 'F',
  },
  {
    title: ['Hongos', 'Mushrooms'],
    text: [
      'Los **hongos** (y los cactus del desierto) rebotan fuerte. Usalos para cambiar de dirección o esquivalos.',
      '**Mushrooms** (and the cacti in the desert) bounce hard. Use them to change direction or avoid them.',
    ],
    zone: 'G',
  },
  {
    title: ['Agua', 'Water'],
    text: [
      'Cruzá por el puente. Si caés al **agua** o al vacío **no suma golpe**: la pelota vuelve al último lugar donde estaba quieta.',
      'Cross by the bridge. Falling into **water** or the void has **no penalty**: the ball goes back to the last place it stood still.',
    ],
    zone: 'H',
  },
  {
    title: ['Trampolín', 'Trampoline'],
    text: [
      'El **trampolín** hace saltar la pelota. Pasá por arriba con fuerza media para cruzar la quebrada.',
      'The **trampoline** makes the ball jump. Roll over it at medium power to clear the ravine.',
    ],
    zone: 'I',
  },
  {
    title: ['Portales', 'Portals'],
    text: ['Entrá al **portal**: salís por su pareja, del otro lado de la pared.', 'Go into the **portal**: you come out of its pair, on the other side of the wall.'],
    zone: 'J',
  },
  {
    title: ['Molinetes', 'Windmills'],
    text: ['El **molinete** gira sin parar: esperá el hueco y tirá en el momento justo.', 'The **windmill** never stops: wait for the gap and shoot at the right moment.'],
    zone: 'K',
  },
  {
    title: ['Vista aérea', 'Top view'],
    text: { mouse: overviewText('[[F]]'), touch: overviewText('[[👁]]'), pad: overviewText('[[Y]]') },
    check: 'overview',
  },
  {
    title: ['¡A embocar!', 'Sink it!'],
    text: [
      'El hoyo está al final del carril. Cerca del hoyo tirá suave: si la pelota va muy rápido, pasa de largo.',
      'The hole is at the end of the lane. Shoot softly near it: if the ball goes too fast, it flies past.',
    ],
    check: 'holed',
  },
];

const ZONE_ORDER = TUTORIAL_STEPS.map((s) => s.zone).filter(Boolean) as string[];

function inZone(x: number, z: number, k: string): boolean {
  const r = TUTORIAL_ZONES[k];
  return !!r && x >= r[0] && x < r[2] + 1 && z >= r[1] && z < r[3] + 1;
}

/** `[[X]]` → tecla, `**x**` → negrita. */
/** Botones de la pantalla táctil: en los textos se escriben con su glifo y se dibujan con el ícono. */
const GLYPH_ICONS: Record<string, IconName> = { '⟲': 'rotL', '⟳': 'rotR', '👁': 'eye', '↺': 'undo', '▤': 'list', '☰': 'menu', '‹': 'left', '›': 'right' };

export function RichText({ text }: { text: string }) {
  const parts = text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i): ReactNode => {
        if (p.startsWith('[[')) {
          const k = p.slice(2, -2);
          const icon = GLYPH_ICONS[k];
          return (
            <kbd key={i} className={icon ? 'kbd-icon' : undefined} aria-label={icon ? k : undefined}>
              {icon ? <Icon name={icon} size={14} /> : k}
            </kbd>
          );
        }
        if (p.startsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>;
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

interface Progress {
  step: number;
  started: boolean;
  /** Índice (en ZONE_ORDER) de la zona más avanzada a la que llegó la pelota. */
  zone: number;
  look: boolean;
  overview: boolean;
}

function stepDone(i: number, p: Progress, holed: boolean): boolean {
  const s = TUTORIAL_STEPS[i];
  // llegar a una estación más adelante completa todo lo anterior
  const nextZone = TUTORIAL_STEPS.slice(i + 1).find((x) => x.zone)?.zone;
  const later = nextZone ? p.zone >= ZONE_ORDER.indexOf(nextZone) : false;
  if (holed) return true;
  if (s.zone) return p.zone >= ZONE_ORDER.indexOf(s.zone);
  switch (s.check) {
    case 'start':
      return p.started;
    case 'look':
      return p.look || later;
    case 'overview':
      return p.overview;
    default:
      return false;
  }
}

/** Tarjeta de la guía (arriba a la izquierda) + aviso cuando la pelota cae al agua. */
export function TutorialGuide({ session }: { session: Session }) {
  const input = useApp((s) => s.input);
  const [p, setP] = useState<Progress>({ step: 0, started: false, zone: -1, look: false, overview: false });
  const [splash, setSplash] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const ref = useRef(p);
  ref.current = p;

  useEffect(() => {
    view.yawTravel = 0;
    view.usedOverview = false;
    let lastYaw = view.yaw;
    let lastStatus = '';
    let splashTimer: ReturnType<typeof setTimeout> | null = null;
    const id = setInterval(() => {
      const client = session.client;
      const me = client.me;
      const room = client.room;
      if (!me || !room) return;
      const cur = { ...ref.current };
      // cámara: cuánto se giró
      const d = view.yaw - lastYaw;
      lastYaw = view.yaw;
      if (Math.abs(d) < 1) view.yawTravel += Math.abs(d);
      if (view.yawTravel > 1.1) cur.look = true;
      if (view.overview) view.usedOverview = true;
      // la vista aérea solo cuenta si se usó en ese paso o después
      if (TUTORIAL_STEPS[cur.step]?.check === 'overview' && view.usedOverview) cur.overview = true;
      const b = client.latestBall(me.slot);
      if (b) {
        for (let k = ZONE_ORDER.length - 1; k > cur.zone; k--) {
          if (inZone(b.x, b.z, ZONE_ORDER[k])) {
            cur.zone = k;
            break;
          }
        }
        if (b.status === 'oob' && lastStatus !== 'oob') {
          setSplash(true);
          if (splashTimer) clearTimeout(splashTimer);
          splashTimer = setTimeout(() => setSplash(false), 4200);
        }
        lastStatus = b.status;
      }
      const holed = !!room.cur[me.id]?.holed;
      let step = cur.step;
      while (step < TUTORIAL_STEPS.length && stepDone(step, cur, holed)) step++;
      if (step !== cur.step) {
        play(step >= TUTORIAL_STEPS.length ? 'cheer' : 'join', 0.6);
        if (TUTORIAL_STEPS[step]?.check === 'overview') view.usedOverview = view.overview;
        cur.step = step;
        setCollapsed(false);
      }
      // luz guía
      const s = TUTORIAL_STEPS[step];
      const zone = s?.zone ? TUTORIAL_ZONES[s.zone] : null;
      const layout = client.hole?.layout;
      view.beacon = zone
        ? { x: (zone[0] + zone[2] + 1) / 2, z: (zone[1] + zone[3] + 1) / 2 }
        : s?.check === 'holed' && layout
          ? { x: layout.cup.x, z: layout.cup.z }
          : null;
      if (cur.step !== ref.current.step || cur.zone !== ref.current.zone || cur.look !== ref.current.look || cur.overview !== ref.current.overview) setP(cur);
    }, 100);
    return () => {
      clearInterval(id);
      if (splashTimer) clearTimeout(splashTimer);
      view.beacon = null;
    };
  }, [session]);

  const step = TUTORIAL_STEPS[p.step];
  if (!step) return null;
  const text = tr('mouse' in step.text ? step.text[input] : step.text);
  const total = TUTORIAL_STEPS.length;
  return (
    <>
      <div className={'tut-card' + (collapsed ? ' collapsed' : '')} role="status" aria-live="polite">
        <div className="tut-top">
          <span className="label">
            Tutorial · {t('paso', 'step')} {p.step + 1} {t('de', 'of')} {total}
          </span>
          <button className="tut-min" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? t('Mostrar la guía', 'Show the guide') : t('Achicar la guía', 'Minimize the guide')}>
            {collapsed ? '+' : '–'}
          </button>
        </div>
        <h3 key={p.step}>{tr(step.title)}</h3>
        {!collapsed && (
          <>
            <p key={'t' + p.step}>
              <RichText text={text} />
            </p>
            {step.check === 'start' && (
              <button
                className="btn primary"
                onClick={() => {
                  play('go', 0.6);
                  setP({ ...p, started: true });
                }}
              >
                <Icon name="play" size={16} /> {t('Empezar', 'Start')}
              </button>
            )}
          </>
        )}
        <div className="tut-dots" aria-hidden="true">
          {TUTORIAL_STEPS.map((_, i) => (
            <span key={i} className={i < p.step ? 'done' : i === p.step ? 'on' : ''} />
          ))}
        </div>
      </div>
      {splash && (
        <div className="tut-bubble">
          <b>{t('¡Al agua!', 'Splash!')}</b> {t('Mirá el contador: no sumó golpe. La pelota vuelve al último lugar donde estaba quieta.', 'Look at the counter: no penalty. The ball goes back to the last place it stood still.')}
        </div>
      )}
    </>
  );
}

/** Pantalla final del tutorial (reemplaza resultados y podio). */
export function TutorialComplete({ session }: { session: Session }) {
  const room = useApp((s) => s.room);
  const me = session.client.me;
  const strokes = me && room ? (room.cur[me.id]?.strokes ?? room.scores[me.id]?.[0] ?? 0) : 0;
  return (
    <div className="final">
      <div className="panel tut-done">
        <div className="tut-done-icon">
          <Icon name="flag" size={34} />
        </div>
        <h2>{t('¡Tutorial completo!', 'Tutorial complete!')}</h2>
        <p className="muted">{t(`Embocaste en ${strokesText(strokes)}. Ya sabés todo lo que hay en el juego.`, `You finished in ${strokesText(strokes)}. Now you know everything in the game.`)}</p>
        <ul className="tut-recap">
          <li><RichText text={t('En una partida todos juegan el hoyo **al mismo tiempo**, con reloj y un máximo de golpes.', 'In a match everyone plays the hole **at the same time**, with a clock and a stroke limit.')} /></li>
          <li><RichText text={t('Gana quien termine el recorrido con **menos golpes**.', 'Whoever finishes the course with the **fewest strokes** wins.')} /></li>
          <li><RichText text={t('Mantené [[Tab]] (o el botón de puntajes) para ver cómo va cada uno.', 'Hold [[Tab]] (or the scores button) to see how everyone is doing.')} /></li>
        </ul>
        <div className="final-actions">
          <button className="btn ghost" onClick={leaveRoom}>
            {t('Volver al menú', 'Back to menu')}
          </button>
          <button
            className="btn"
            onClick={() => {
              leaveRoom();
              setTimeout(startTutorial, 50);
            }}
          >
            {t('Repetir tutorial', 'Repeat tutorial')}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              leaveRoom();
              setTimeout(() => createRoom({ ...DEFAULT_SETTINGS }, '', 'offline'), 50);
            }}
          >
            <Icon name="flag" size={16} /> {t('Jugar práctica', 'Play practice')}
          </button>
        </div>
      </div>
    </div>
  );
}
