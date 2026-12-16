// Fondo animado del menú: un hoyo real de cada mapa con cuatro "bots" jugando de verdad
// (misma simulación Rapier que la partida) y una cámara que orbita lento. Cambia de hoyo
// cada ~30 s alternando los mapas.

import { Canvas, useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { useApp } from '../state/store';
import { Balls, type BallSource } from './Balls';
import { Particles, fx } from './Effects';
import { THEMES } from './theme';
import { World } from './World';
import { powerFor } from '../game/power';

/** Hoyos que se lucen de fondo (índices dentro de cada curso; si no existen se usa el 0). */
const SHOWCASE: { course: CourseId; hole: number }[] = [
  { course: 'bosque', hole: 6 },
  { course: 'valle', hole: 4 },
  { course: 'cumbres', hole: 0 },
  { course: 'desierto', hole: 2 },
  { course: 'orbita', hole: 6 },
  { course: 'bosque', hole: 13 },
  { course: 'desierto', hole: 10 },
  { course: 'valle', hole: 13 },
  { course: 'orbita', hole: 17 },
  { course: 'cumbres', hole: 13 },
  { course: 'bosque', hole: 0 },
  { course: 'desierto', hole: 7 },
];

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

  constructor(R: Rapier, course: CourseId, holeIdx: number) {
    this.course = course;
    const holes = getCourse(course).holes;
    const def = holes[holeIdx] ?? holes[0];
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

function DemoScene({ demo, high }: { demo: Demo; high: boolean }) {
  const theme = THEMES[getCourse(demo.course).theme];
  const L = demo.layout;
  const center = useMemo(() => new THREE.Vector3(L.w / 2, (L.minY + L.maxY) / 2, L.d / 2), [L]);
  const r = Math.max(L.w, L.d) * 0.62 + 6;
  const onMenu = useApp((s) => s.screen === 'menu');
  const shift = useRef(0);
  useFrame((state, dt) => {
    demo.update(dt);
    const t = state.clock.elapsedTime * 0.07;
    state.camera.position.set(center.x + Math.cos(t) * r, center.y + r * 0.55, center.z + Math.sin(t) * r);
    state.camera.lookAt(center.x, center.y - 1, center.z);
    // en el menú principal la barra lateral tapa la izquierda: corremos la imagen a la derecha
    const { width: w, height: h } = state.size;
    const want = onMenu && w > 760 ? Math.min(250, w * 0.17) : 0;
    shift.current += (want - shift.current) * Math.min(1, dt * 3);
    const cam = state.camera as THREE.PerspectiveCamera;
    if (shift.current > 0.5) cam.setViewOffset(w, h, -shift.current, 0, w, h);
    else if (cam.view) cam.clearViewOffset();
  });
  return (
    <>
      <World layout={L} geo={demo.geo} theme={theme} getTime={() => demo.sim.time} high={high} />
      <Balls client={demo} players={demo.players} selfId="" cup={L.cup} />
      <Particles />
      {high && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={theme.bloom} luminanceThreshold={0.82} luminanceSmoothing={0.2} mipmapBlur />
        </EffectComposer>
      )}
    </>
  );
}

export function MenuBackdrop() {
  const [R, setR] = useState<Rapier | null>(null);
  const [i, setI] = useState(() => Math.floor(Math.random() * SHOWCASE.length));
  const [fade, setFade] = useState(true);
  const high = useApp((s) => s.prefs.quality) === 'high';

  useEffect(() => {
    let alive = true;
    loadRapier().then((r) => alive && setR(r));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const t1 = setTimeout(() => setFade(false), 400);
    const t2 = setTimeout(() => setFade(true), 29000);
    const t3 = setTimeout(() => setI((k) => (k + 1) % SHOWCASE.length), 30000);
    return () => [t1, t2, t3].forEach(clearTimeout);
  }, [i]);

  const [demo, setDemo] = useState<Demo | null>(null);
  useEffect(() => {
    if (!R) return;
    const pick = SHOWCASE[i];
    const d = new Demo(R, pick.course, pick.hole);
    setDemo(d);
    return () => d.dispose();
  }, [R, i]);

  return (
    <div className="menu-backdrop">
      <Canvas shadows={high ? 'percentage' : false} dpr={high ? [1, 1.5] : [0.6, 1]} camera={{ fov: 45, near: 0.1, far: 900 }} gl={{ antialias: !high }}>
        {demo && <DemoScene key={demo.id} demo={demo} high={high} />}
      </Canvas>
      <div className={'menu-backdrop-fade' + (fade || !demo ? ' on' : '')} />
    </div>
  );
}
