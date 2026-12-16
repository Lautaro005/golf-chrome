// Tutorial guiado: un hoyo (courses/tutorial.ts) con una estación por cosa a aprender.
// La guía mira la pelota propia y avanza sola cuando llega a la zona de cada estación; la luz
// verde (render/TutorialBeacon) marca a dónde ir. Los textos cambian según se juegue con mouse,
// pantalla táctil o joystick.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { play } from '../audio/sfx';
import { TUTORIAL_ZONES } from '../game/levels/courses/tutorial';
import { DEFAULT_SETTINGS } from '../game/match/protocol';
import type { Session } from '../net/session';
import { view } from '../render/viewState';
import { useApp, type InputKind } from '../state/store';
import { createRoom, leaveRoom, startTutorial } from './actions';
import { Icon, type IconName } from './icons';

type Check = 'start' | 'look' | 'overview' | 'holed';

interface Step {
  title: string;
  /** Texto (o uno por dispositivo). `[[X]]` se dibuja como tecla, `**x**` en negrita. */
  text: string | Record<InputKind, string>;
  zone?: keyof typeof TUTORIAL_ZONES;
  check?: Check;
}

export const TUTORIAL_STEPS: Step[] = [
  {
    title: '¡Bienvenido!',
    text: 'Vas a recorrer un hoyo con todo lo que hay en el juego. Seguí la **luz verde**: cada estación te enseña algo. Acá no hay reloj ni límite de golpes.',
    check: 'start',
  },
  {
    title: 'Mirá alrededor',
    text: {
      mouse: 'Girá la cámara con [[A]] [[D]] o las flechas, o mantené [[Click derecho]] y arrastrá. Con la [[Rueda]] acercás y alejás.',
      touch: 'Arrastrá con **dos dedos** para girar la cámara y pellizcá para acercar. Los botones [[⟲]] [[⟳]] también giran.',
      pad: 'Con el **stick izquierdo** apuntás y con el **derecho** movés la cámara. [[▲]] [[▼]] en la cruceta acercan y alejan.',
    },
    check: 'look',
  },
  {
    title: 'Tu primer tiro',
    text: {
      mouse: 'Mantené [[Click]], **arrastrá hacia atrás** (más lejos = más fuerte) y soltá. La flecha muestra hacia dónde va. También podés mantener [[Espacio]] y soltar con el medidor.',
      touch: 'Apoyá **un dedo**, arrastrá hacia atrás (más lejos = más fuerte) y soltá. Para cancelar, volvé el dedo al punto de partida.',
      pad: 'Mantené [[A]]: la barra sube y baja; soltá con la fuerza que quieras. Con [[RT]] la fuerza es lo que apretás el gatillo. [[B]] cancela.',
    },
    zone: 'A',
  },
  {
    title: 'Rampas',
    text: 'Para subir una **rampa** hace falta más fuerza: si te quedás corto, la pelota vuelve a bajar.',
    zone: 'B',
  },
  {
    title: 'Arena',
    text: 'La **arena** frena muchísimo. Pegale fuerte para cruzarla de una.',
    zone: 'C',
  },
  {
    title: 'Rebotes',
    text: 'Las paredes y barandas **rebotan**. Para doblar la curva apuntá a la pared del fondo y dejá que la pelota rebote hacia el otro carril.',
    zone: 'D',
  },
  {
    title: 'Hielo',
    text: {
      mouse: 'En el **hielo** la pelota casi no frena: tirá suave. Si quedás en un mal lugar, mantené [[R]] para volver al último lugar seguro (suma +1).',
      touch: 'En el **hielo** la pelota casi no frena: tirá suave. Si quedás en un mal lugar, mantené el botón [[↺]] para volver al último lugar seguro (suma +1).',
      pad: 'En el **hielo** la pelota casi no frena: tirá suave. Si quedás en un mal lugar, mantené [[X]] para volver al último lugar seguro (suma +1).',
    },
    zone: 'E',
  },
  {
    title: 'Flechas',
    text: 'Las **flechas** empujan la pelota hacia donde apuntan. Pasá por arriba y dejá que te lleven rampa abajo.',
    zone: 'F',
  },
  {
    title: 'Hongos',
    text: 'Los **hongos** (y los cactus del desierto) rebotan fuerte. Usalos para cambiar de dirección o esquivalos.',
    zone: 'G',
  },
  {
    title: 'Agua',
    text: 'Cruzá por el puente. Si caés al **agua** o al vacío **no suma golpe**: la pelota vuelve al último lugar donde estaba quieta.',
    zone: 'H',
  },
  {
    title: 'Trampolín',
    text: 'El **trampolín** hace saltar la pelota. Pasá por arriba con fuerza media para cruzar la quebrada.',
    zone: 'I',
  },
  {
    title: 'Portales',
    text: 'Entrá al **portal**: salís por su pareja, del otro lado de la pared.',
    zone: 'J',
  },
  {
    title: 'Molinetes',
    text: 'El **molinete** gira sin parar: esperá el hueco y tirá en el momento justo.',
    zone: 'K',
  },
  {
    title: 'Vista aérea',
    text: {
      mouse: 'Apretá [[F]] para ver el hoyo entero desde arriba. Apretá de nuevo para volver.',
      touch: 'Tocá el botón [[👁]] para ver el hoyo entero desde arriba. Tocalo de nuevo para volver.',
      pad: 'Apretá [[Y]] para ver el hoyo entero desde arriba. Apretá de nuevo para volver.',
    },
    check: 'overview',
  },
  {
    title: '¡A embocar!',
    text: 'El hoyo está al final del carril. Cerca del hoyo tirá suave: si la pelota va muy rápido, pasa de largo.',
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
  const text = typeof step.text === 'string' ? step.text : step.text[input];
  const total = TUTORIAL_STEPS.length;
  return (
    <>
      <div className={'tut-card' + (collapsed ? ' collapsed' : '')} role="status" aria-live="polite">
        <div className="tut-top">
          <span className="label">
            Tutorial · paso {p.step + 1} de {total}
          </span>
          <button className="tut-min" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? 'Mostrar la guía' : 'Achicar la guía'}>
            {collapsed ? '+' : '–'}
          </button>
        </div>
        <h3 key={p.step}>{step.title}</h3>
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
                <Icon name="play" size={16} /> Empezar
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
          <b>¡Al agua!</b> Mirá el contador: no sumó golpe. La pelota vuelve al último lugar donde estaba quieta.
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
        <h2>¡Tutorial completo!</h2>
        <p className="muted">Embocaste en {strokes} {strokes === 1 ? 'golpe' : 'golpes'}. Ya sabés todo lo que hay en el juego.</p>
        <ul className="tut-recap">
          <li>En una partida todos juegan el hoyo <b>al mismo tiempo</b>, con reloj y un máximo de golpes.</li>
          <li>Gana quien termine el recorrido con <b>menos golpes</b>.</li>
          <li>Mantené <kbd>Tab</kbd> (o el botón de puntajes) para ver cómo va cada uno.</li>
        </ul>
        <div className="final-actions">
          <button className="btn ghost" onClick={leaveRoom}>
            Volver al menú
          </button>
          <button
            className="btn"
            onClick={() => {
              leaveRoom();
              setTimeout(startTutorial, 50);
            }}
          >
            Repetir tutorial
          </button>
          <button
            className="btn primary"
            onClick={() => {
              leaveRoom();
              setTimeout(() => createRoom({ ...DEFAULT_SETTINGS }, '', 'offline'), 50);
            }}
          >
            <Icon name="flag" size={16} /> Jugar práctica
          </button>
        </div>
      </div>
    </div>
  );
}
