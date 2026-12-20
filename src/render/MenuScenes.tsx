// Fondos animados del menú: un hoyo real de cada mapa con cuatro "bots" jugando de verdad
// (misma simulación Rapier que la partida) y una cámara que orbita lento.
// Se arman durante la pantalla de carga y quedan guardados en el canvas: cambiar de uno a otro es
// sólo prender y apagar. Si cambian los gráficos, el que se ve se rearma en el lugar y los demás
// se sueltan: cada uno se vuelve a armar cuando le toca, detrás del fundido.

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { BALL_STYLES } from '../game/balls';
import { getCourse } from '../game/levels/courses';
import { buildGeometry, type HoleGeometry } from '../game/levels/geometry';
import { getCell, parseHole, type HoleLayout } from '../game/levels/layout';
import { distanceToCup, neighbors } from '../game/levels/pathfind';
import type { CourseId } from '../game/levels/types';
import type { BallView } from '../game/match/ClientController';
import type { PlayerPublic } from '../game/match/protocol';
import { loadRapier, type Rapier } from '../game/sim/rapier';
import { Simulation } from '../game/sim/Simulation';
import { isTouchDevice, useApp } from '../state/store';
import { t } from '../i18n';
import { courseText } from '../i18n/game';
import { splash } from '../ui/splash';
import { SceneSlot, useFrame, type Pending } from './active';
import { themeAssets } from './assets';
import { Balls, type BallSource } from './Balls';
import { fx } from './Effects';
import type { Quality } from './quality';
import { THEMES } from './theme';
import { World, type NextLevel } from './World';
import { powerFor } from '../game/power';

/** Hoyos que se lucen de fondo (índices dentro de cada curso; se sortea uno por mapa). */
const SHOWCASE: Record<string, number[]> = {
  valle: [4, 13],
  orbita: [6, 17],
  bosque: [6, 13, 0],
  desierto: [2, 10, 7],
  cumbres: [0, 13],
  volcan: [12, 1, 0],
};

/** Cada cuánto cambia el fondo (ms) y cuánto dura el fundido. */
const ROTATE = 30000;
const FADE = 450;

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const BOTS = ['Ruli', 'Pocha', 'Tano', 'Mecha'];

class Demo implements BallSource {
  sim: Simulation;
  layout: HoleLayout;
  geo: HoleGeometry;
  players: PlayerPublic[];
  private dist: Int32Array;
  private acc = 0;
  private nextShot = new Map<string, number>();
  private holedAt = new Map<string, number>();

  readonly course: CourseId;
  readonly id = Math.random().toString(36).slice(2);
  /** Ya se dibujó entera una vez: mostrarla no tiene costo. */
  warm = false;

  constructor(R: Rapier, course: CourseId) {
    this.course = course;
    const { holes } = getCourse(course);
    const show = SHOWCASE[course] ?? [0];
    const def = holes[show[Math.floor(Math.random() * show.length)]] ?? holes[0];
    this.layout = parseHole(def);
    this.geo = buildGeometry(this.layout);
    this.sim = new Simulation(R, this.layout, { ballCollisions: true }, this.geo);
    this.dist = distanceToCup(this.layout);
    const styles = [...BALL_STYLES].sort(() => Math.random() - 0.5);
    this.players = BOTS.map((name, i) => ({ id: 'bot' + i, slot: i, name, ball: styles[i].id, isHost: false }));
    this.players.forEach((p, i) => {
      this.sim.addBall(p.id);
      this.nextShot.set(p.id, 0.8 + i * 1.3);
    });
  }

  time = () => this.sim.time;

  renderTime() {
    return this.sim.time;
  }

  ballAt(slot: number): BallView | null {
    if (this.disposed) return null;
    const s = this.sim.snapshot('bot' + slot);
    return s ? { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, status: s.status, tp: s.tp } : null;
  }

  private aim(id: string) {
    const s = this.sim.snapshot(id);
    if (!s) return;
    const L = this.layout;
    let c = getCell(L, Math.floor(s.x), Math.floor(s.z));
    if (!c) return;
    const idx = (cc: { x: number; z: number }) => cc.z * L.w + cc.x;
    // seguir el gradiente del campo de distancias unas celdas (solo pasos contiguos)
    let steps = 0;
    const maxSteps = 3 + Math.floor(Math.random() * 6);
    while (steps < maxSteps) {
      const here = this.dist[idx(c)];
      if (here <= 0) break;
      let best = null;
      for (const n of neighbors(L, c)) {
        const d = this.dist[idx(n)];
        if (d >= 0 && d < here && (!best || d < this.dist[idx(best)])) best = n;
      }
      if (!best) break;
      const contiguous = Math.abs(best.x - c.x) <= 1 && Math.abs(best.z - c.z) <= 1;
      c = best;
      steps++;
      if (!contiguous) break;
    }
    let tx = c.x + 0.5;
    let tz = c.z + 0.5;
    if (this.dist[idx(c)] === 0) {
      tx = L.cup.x;
      tz = L.cup.z;
    }
    const dx = tx - s.x;
    const dz = tz - s.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const jitter = (Math.random() - 0.5) * 0.18;
    const cs = Math.cos(jitter);
    const sn = Math.sin(jitter);
    const p = Math.min(1, powerFor(d + 0.6) * (0.92 + Math.random() * 0.2));
    this.sim.shoot(id, (dx * cs - dz * sn) / d, (dx * sn + dz * cs) / d, p);
  }

  update(dt: number) {
    if (this.disposed) return;
    this.acc += Math.min(dt, 0.1);
    const step = 1 / 120;
    while (this.acc >= step) {
      this.acc -= step;
      for (const e of this.sim.step()) {
        if (e.type === 'holed') {
          this.holedAt.set(e.id, this.sim.time);
          fx.confetti(this.layout.cup.x, this.layout.cup.y, this.layout.cup.z, 40);
        }
      }
    }
    const t = this.sim.time;
    for (const p of this.players) {
      const st = this.sim.status(p.id);
      const h = this.holedAt.get(p.id);
      if (st === 'holed' && h !== undefined && t - h > 2.5) {
        this.sim.removeBall(p.id);
        this.sim.addBall(p.id);
        this.holedAt.delete(p.id);
        this.nextShot.set(p.id, t + 1 + Math.random() * 2);
        continue;
      }
      if (st === 'rest' && t >= (this.nextShot.get(p.id) ?? 0)) {
        this.aim(p.id);
        this.nextShot.set(p.id, t + 1.2 + Math.random() * 2.2);
      }
    }
  }

  private disposed = false;

  dispose() {
    this.disposed = true;
    this.sim.dispose();
  }
}

/** Dibuja la escena completa unos cuadros (también lo que la cámara no ve) para que texturas,
 *  sombras y shaders ya estén en la placa cuando haga falta mostrarla. */
function Warm({ pending, group, onReady }: { pending: Pending; group: RefObject<THREE.Group | null>; onReady: () => void }) {
  const s = useRef({ calm: 0, frames: 0, off: [] as THREE.Object3D[], done: false });
  useFrame(() => {
    const w = s.current;
    if (w.done) return;
    if (!w.frames) {
      w.calm = pending.n ? 0 : w.calm + 1;
      if (w.calm < 2) return;
      group.current?.traverse((o) => {
        if (!o.frustumCulled) return;
        o.frustumCulled = false;
        w.off.push(o);
      });
      fx.dust(0, -60, 0); // las partículas compilan recién cuando hay alguna
    }
    if (++w.frames < 4) return;
    w.done = true;
    for (const o of w.off) o.frustumCulled = true;
    w.off = [];
    onReady();
  });
  return null;
}

const DemoScene = memo(function DemoScene({ demo, q, next, active, onReady }: { demo: Demo; q: Quality; next: NextLevel | null; active: boolean; onReady: (d: Demo) => void }) {
  const theme = THEMES[getCourse(demo.course).theme];
  const L = demo.layout;
  const pending = useMemo<Pending>(() => ({ n: 0 }), []);
  const group = useRef<THREE.Group | null>(null);
  return (
    <SceneSlot active={active} pending={pending} groupRef={(g) => { group.current = g; }}>
      <DemoCamera demo={demo} />
      <World layout={L} geo={demo.geo} theme={theme} getTime={demo.time} q={q} next={next} />
      <Balls client={demo} players={demo.players} selfId="" cup={L.cup} />
      <Warm pending={pending} group={group} onReady={() => onReady(demo)} />
    </SceneSlot>
  );
});

function DemoCamera({ demo }: { demo: Demo }) {
  const L = demo.layout;
  const center = useMemo(() => new THREE.Vector3(L.w / 2, (L.minY + L.maxY) / 2, L.d / 2), [L]);
  const r = Math.max(L.w, L.d) * 0.62 + 6;
  const onMenu = useApp((s) => s.screen === 'menu');
  const shift = useRef(0);
  useFrame((state, dt) => {
    demo.update(dt);
    const a = state.clock.elapsedTime * 0.07;
    const cam = state.camera as THREE.PerspectiveCamera;
    cam.position.set(center.x + Math.cos(a) * r, center.y + r * 0.55, center.z + Math.sin(a) * r);
    cam.lookAt(center.x, center.y - 1, center.z);
    // en el menú principal la barra lateral tapa la izquierda: corremos la imagen a la derecha
    const { width: w, height: h } = state.size;
    const want = onMenu && w > 760 ? Math.min(250, w * 0.17) : 0;
    shift.current += (want - shift.current) * Math.min(1, dt * 3);
    if (shift.current > 0.5) cam.setViewOffset(w, h, -shift.current, 0, w, h);
    else if (cam.view) cam.clearViewOffset();
  });
  return null;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const COURSES = Object.keys(SHOWCASE) as CourseId[];
/** Celulares y calidad baja: menos mapas a la vez para no llenar la memoria. */
const capacity = (q: Quality) => (isTouchDevice || q.id === 'low' ? 3 : COURSES.length);
const assetsOf = (course: CourseId, q: Quality) => themeAssets(getCourse(course).theme, q);

/** Un fondo armado y con qué nivel gráfico. */
interface Slot {
  demo: Demo;
  q: Quality;
}

/**
 * Arma los fondos de a uno (avisando el avance a la pantalla de carga) y después los alterna.
 * `active` = no se está jugando. `preview` = mapa elegido en la sala: se muestra ese de fondo.
 */
export function MenuScenes({ q, next, active, preview, fade, onTheme }: {
  q: Quality;
  next: NextLevel | null;
  active: boolean;
  preview: CourseId | null;
  fade: RefObject<HTMLDivElement | null>;
  onTheme: (course: CourseId | null) => void;
}) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState<Demo | null>(null);
  const [, setWarm] = useState(0);
  // lo último, para lo que sigue corriendo después de un `await`
  const now = useRef({ q, active, slots, shown });
  useLayoutEffect(() => {
    now.current = { q, active, slots, shown };
  });
  const warmed = useRef(new Map<Demo, () => void>());
  const onWarm = useCallback((d: Demo) => {
    d.warm = true;
    warmed.current.get(d)?.();
    warmed.current.delete(d);
    setWarm((n) => n + 1);
  }, []);

  /** Arma el fondo de un mapa y lo muestra; si no entran más, suelta el más viejo. */
  const build = useCallback((R: Rapier, course: CourseId): Demo => {
    const demo = new Demo(R, course);
    setSlots((list) => [...list.slice(-Math.max(0, capacity(now.current.q) - 1)), { demo, q: now.current.q }]);
    setShown(demo);
    return demo;
  }, []);

  // cuando un fondo sale de la lista se libera su simulación
  const alive = useRef(new Set<Demo>());
  useEffect(() => {
    const keep = new Set(slots.map((s) => s.demo));
    for (const d of alive.current) if (!keep.has(d)) d.dispose();
    alive.current = keep;
  }, [slots]);
  useEffect(() => () => alive.current.forEach((d) => d.dispose()), []);

  // primera carga, con la pantalla de carga encima
  useEffect(() => {
    let live = true;
    const idle = async () => {
      while (live && !now.current.active) await sleep(250); // durante una partida no se arma nada
    };
    void (async () => {
      await idle();
      if (!live) return;
      splash.show();
      const list = shuffle([...COURSES]).slice(0, capacity(now.current.q));
      const assets = list.map((id) => assetsOf(id, now.current.q)).flat();
      let done = 0;
      const tick = () => {
        done++;
        if (live) splash.progress(0.08 + 0.42 * (done / (assets.length + 1)), t('Cortando el pasto…', 'Mowing the greens…'));
      };
      const R = await loadRapier();
      tick();
      await Promise.race([Promise.allSettled(assets.map((p) => p.then(tick, tick))), splash.skipped]);
      for (const [i, id] of list.entries()) {
        await idle();
        // si eligió entrar igual alcanza con uno: el resto se arma cuando le toque
        if (!live || (splash.wasSkipped() && i)) break;
        splash.progress(0.5 + 0.5 * (i / list.length), t(`Armando ${courseText(getCourse(id)).name}…`, `Building ${courseText(getCourse(id)).name}…`));
        await sleep(30); // que el avance llegue a dibujarse antes de ocupar el procesador
        if (!live) break;
        const demo = build(R, id);
        await Promise.race([new Promise<void>((r) => warmed.current.set(demo, r)), splash.skipped]);
      }
      if (!live) return;
      setReady(true);
      fx.clear();
      splash.finish();
    })().catch((err) => {
      // sin fondo 3D igual se puede jugar
      console.error(err);
      splash.finish();
    });
    return () => {
      live = false;
    };
  }, [build]);

  // otro nivel gráfico: queda sólo el que se está viendo (ya redibujado con el nuevo)
  useEffect(() => {
    setSlots((list) => {
      if (list.every((s) => s.q === q)) return list;
      const { active: on, shown: cur } = now.current;
      return list.flatMap((s) => (s.q === q ? [s] : on && s.demo === cur ? [{ ...s, q }] : []));
    });
  }, [q]);

  // alternar mapas: el que eligieron en la sala o, en el menú, uno distinto cada medio minuto
  const current = slots.some((s) => s.demo === shown) ? shown : null;
  useEffect(() => {
    if (!ready || !active) return;
    const asked = preview && preview in SHOWCASE ? preview : null;
    if (current && asked === current.course) return;
    const el = fade.current;
    const target = asked ?? pickNext(now.current.slots, current, capacity(q));
    const wait = asked || !current ? 0 : ROTATE;
    let live = true;
    let swapped = false;
    void (async () => {
      await sleep(wait);
      if (!live) return;
      const have = now.current.slots.find((s) => s.demo.course === target)?.demo;
      const assets = have ? null : Promise.allSettled(assetsOf(target, q));
      if (wait) await assets; // sin apuro: se apaga recién cuando ya bajó todo
      if (!live) return;
      el?.classList.add('on');
      await Promise.all([sleep(FADE), assets]);
      const R = have ? null : await loadRapier();
      if (!live) return;
      swapped = true;
      fx.clear();
      if (have) setShown(have);
      else build(R!, target);
    })().catch((err) => console.error(err));
    return () => {
      live = false;
      if (!swapped) el?.classList.remove('on');
    };
  }, [ready, active, preview, current, q, fade, build]);

  // se prende la luz recién cuando la escena nueva ya se dibujó un par de veces
  const lit = ready && !!current?.warm;
  useEffect(() => {
    if (!lit) return;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => fade.current?.classList.remove('on'));
    });
    return () => cancelAnimationFrame(id);
  }, [current, lit, fade]);

  const course = current?.course ?? null;
  useEffect(() => onTheme(course), [course, onTheme]);

  return (
    <>
      {slots.map(({ demo, q: was }) => {
        const on = active && demo === shown;
        // los guardados con otro nivel no se redibujan: se sueltan en el efecto de arriba
        return on || was === q ? <DemoScene key={demo.id} demo={demo} q={q} next={on ? next : null} active={on} onReady={onWarm} /> : null;
      })}
    </>
  );
}

/** El que sigue: uno que falte armar si todavía hay lugar; si no, los guardados en ronda. */
function pickNext(slots: Slot[], current: Demo | null, max: number): CourseId {
  if (slots.length >= max) return slots[(slots.findIndex((s) => s.demo === current) + 1) % slots.length].demo.course;
  const missing = COURSES.filter((c) => !slots.some((s) => s.demo.course === c));
  return missing[Math.floor(Math.random() * missing.length)];
}
