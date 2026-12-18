// Escenario "Isla del Volcán": isla tropical al atardecer. Selva de palmeras, playa de arena
// negra, mar alrededor, un río de lava que pasa al lado de la cancha y el volcán humeando atrás.

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID } from '../../game/constants';
import type { HoleLayout } from '../../game/levels/layout';
import { useFrame } from '../active';
import { useSurfs, type Surf } from '../assets';
import { lavaMaterial } from '../lava';
import { Meadow, Trees, WindClock, type Plant } from '../plants';
import type { Quality } from '../quality';
import { puffTexture, steamCone, steamMaterial } from '../steam';
import { GLSL_NOISE, surfaceMaterial, type SurfaceOptions } from '../surface';
import { waveNormals } from '../water';
import { Motes } from './common';
import { windSway } from './flora';
import { fbm2 } from './noise';
import { crown, frondTexture, palmCrown, palmTrunk, PALM_H } from './palms';
import { Instanced, ModelScatter, type Placement } from './parts';
import { Ground, meadowPlan, Terrain } from './terrain';
import { cameraFade, mergeGeos, rng } from './util';

const smooth = THREE.MathUtils.smoothstep;

/** Hacia dónde queda el volcán: enfrente del sol, así se lo ve iluminado. */
const DIR = { x: -0.62, z: -0.785 };
const CONE = { r: 108, h: 84, crater: 15 };
/** Cuánto más abajo que el suelo está el mar. */
const SEA = 1.7;

class Island extends Terrain {
  readonly vx: number;
  readonly vz: number;
  readonly seaY: number;
  /** Río de lava: recta que sale del volcán y pasa de costado, con meandros. */
  readonly off: number;
  readonly from: number;
  readonly to: number;
  private riverY: number[] = [];

  constructor(layout: HoleLayout, groundY: number, seed: number) {
    super(layout, groundY, { flat: 7, full: 40, hills: 6, size: 26, rise: 0.6, bumps: 0.3 }, seed);
    const far = this.size / 2 + 124;
    this.vx = this.cx + DIR.x * far;
    this.vz = this.cz + DIR.z * far;
    this.seaY = groundY - SEA;
    // medio ancho de la cancha visto desde el río
    const half = (Math.abs(DIR.z) * layout.w + Math.abs(DIR.x) * layout.d) / 2;
    this.off = (seed % 2 ? 1 : -1) * (half + 11);
    this.from = -far + CONE.r * 0.3;
    this.to = this.size / 2 + 100;
    // baja siempre: cada punto nunca más alto que el anterior
    let y = Infinity;
    for (let s = this.from; s <= this.to; s += 2) {
      const [x, z] = this.river(s);
      y = Math.min(y, this.base(x, z) - 0.35);
      this.riverY.push(Math.max(this.seaY - 0.12, y));
    }
  }
  /** Punto del río a `s` unidades de la cancha (negativo = hacia el volcán). */
  river(s: number): [number, number] {
    const k = smooth(s, this.from, this.from + 70);
    const lat = this.off * (0.25 + 0.75 * k) + (Math.sin(s * 0.07 + this.seed) * 3.2 + Math.sin(s * 0.19) * 1.1) * k;
    return [this.cx - DIR.x * s - DIR.z * lat, this.cz - DIR.z * s + DIR.x * lat];
  }
  riverLevel(s: number): number {
    const t = Math.min(this.riverY.length - 1.001, Math.max(0, (s - this.from) / 2));
    const i = Math.floor(t);
    return this.riverY[i] + (this.riverY[i + 1] - this.riverY[i]) * (t - i);
  }
  /** Distancia al río y posición a lo largo. */
  toRiver(x: number, z: number): { d: number; s: number } {
    const s = -((x - this.cx) * DIR.x + (z - this.cz) * DIR.z);
    if (s < this.from - 4 || s > this.to) return { d: 1e3, s };
    const [rx, rz] = this.river(s);
    return { d: Math.hypot(x - rx, z - rz), s };
  }
  /** Ladera del volcán sobre el suelo. */
  cone(x: number, z: number): number {
    const r = Math.hypot(x - this.vx, z - this.vz);
    if (r > CONE.r) return 0;
    const t = (r - CONE.crater) / (CONE.r - CONE.crater);
    if (t <= 0) return CONE.h - 11 * smooth(CONE.crater - r, 0, 8);
    return CONE.h * (1 - t) ** 2.1;
  }
  private base(x: number, z: number): number {
    const r = Math.hypot(x - this.vx, z - this.vz);
    const d = this.dist(x, z);
    const a = Math.atan2(z - this.cz, x - this.cx);
    const shore = 34 + 26 * fbm2(Math.cos(a) * 2.1 + this.seed * 3.7, Math.sin(a) * 2.1, 3);
    const sink = smooth(d, shore, shore + 30) * smooth(r, CONE.r * 0.86, CONE.r * 1.15);
    const land = super.height(x, z) + this.cone(x, z) * smooth(d, 4, 26);
    return land + (this.seaY - 5 - land) * sink;
  }
  height(x: number, z: number): number {
    const h = this.base(x, z);
    const { d, s } = this.toRiver(x, z);
    if (d > 11) return h;
    const y = this.riverLevel(s);
    // cauce hundido con un labio de lava vieja en la orilla
    const lip = y + 0.55 * Math.exp(-(((d - 4.3) / 1.1) ** 2));
    return THREE.MathUtils.lerp(lip - 1.1 * smooth(3.6 - d, 0, 1.6), h, smooth(d, 4.6, 11));
  }
  /** ¿Se puede plantar algo acá? */
  dry = (p: Plant) => p.y > this.seaY + 0.7 && this.toRiver(p.x, p.z).d > 5.2 && this.cone(p.x, p.z) < 10;
}

export function VolcanScenery({ layout, groundY, seed, q }: { layout: HoleLayout; groundY: number; seed: number; q: Quality }) {
  const surfs = useSurfs(['turf', 'bunkerSand', 'basalt', 'palmBark', 'bamboo', 'lava'] as const, q);
  const shadows = q.shadowMap > 0;
  const isle = useMemo(() => new Island(layout, groundY, seed), [layout, groundY, seed]);
  const plan = useMemo(() => {
    const r = rng(seed * 733 + 29);
    const k = q.scatter;
    const put = (n: number, min: number, max: number, sep: number, h: [number, number], extra?: (p: Plant) => void) => isle.scatter(r, n * k, min, max, sep, h, extra).filter(isle.dry);
    // nada que atraviese los toboganes
    const chutes = layout.flumes.flatMap((f) => f.pts.filter((_, i) => i % 5 === 0));
    const clear = (gap: number) => (p: Plant) => !chutes.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < gap);
    const tilt = (p: Placement) => { p.tilt = (r() - 0.5) * 0.16; };
    const props = put(16 / k, 1.4, 7, 5, [0.9, 1.2]);
    return {
      // lejos de la salida y sin copas sobre la cancha, para que no se metan delante de la cámara
      palms: [...put(16, 3.8, 9, 5, [0.8, 1.15], tilt), ...put(70, 8, 60, 4.6, [0.9, 1.55], tilt)].filter((p) => Math.hypot(p.x - layout.start.x, p.z - layout.start.z) > 9 && clear(3.8)(p)),
      young: put(60, 1.3, 40, 2.6, [0.28, 0.6]).filter(clear(2)),
      bush: put(80, 1.2, 46, 2.2, [0.8, 2.2]),
      ferns: put(80, 0.6, 18, 1.4, [0.9, 1.7]),
      rocks: put(30, 1, 50, 3.4, [0.6, 2.4], (p) => (p.y -= 0.15)),
      prisms: put(14, 2.2, 44, 8, [0.7, 1.5], (p) => (p.y -= 0.35)).filter(clear(2)),
      logs: put(5, 3, 26, 8, [0.8, 1.2]),
      barrels: props.filter((_, i) => i % 3 === 0).flatMap((p) => [p, { ...p, x: p.x + 0.85, z: p.z + 0.25, rot: p.rot + 2, y: isle.height(p.x + 0.85, p.z + 0.25) }]),
      chests: props.filter((_, i) => i % 3 === 1).map((p) => ({ ...p, h: p.h * 1.15, tilt: 0.08 })),
      guns: props.filter((_, i) => i % 6 === 2).map((p) => ({ ...p, h: 1.15 })),
      torches: isle.free.scatter(r, 16, 1.1, 2.4, 8, 6000).map(([x, z]) => ({ x, y: isle.height(x, z), z, h: 1, rot: 0 })).filter(isle.dry),
    };
  }, [isle, layout, seed, q]);
  const grass = useMemo(
    () =>
      [
        ...meadowPlan(isle, seed + 5, 2200 * q.meadow, 0.4, 18, [[0, 5, 0.35, 0.65], [1, 4, 0.5, 1], [5, 4, 0.5, 0.9], [6, 4, 0.25, 0.5], [21, 2, 0.5, 0.8], [25, 2, 0.5, 0.9]]),
        ...meadowPlan(isle, seed + 9, 1100 * q.meadow, 14, 44, [[1, 4, 0.8, 1.4], [5, 4, 0.8, 1.4], [0, 2, 0.5, 0.9]]),
      ].filter(isle.dry),
    [isle, seed, q],
  );
  const look = useMemo<SurfaceOptions>(
    () => ({
      surf: surfs.turf, scale: 5.5, tint: '#56752f', tintMix: 0.9, macro: 0.6, bump: 1.1,
      // tierra y arena volcánicas: en las pendientes, en manchones y en toda la playa
      over: { surf: surfs.bunkerSand, scale: 4, tint: '#3d342f', tintMix: 1, bump: 1.2, slope: [0.1, 0.26], patch: [0.56, 0.7], patchScale: 0.09, height: [isle.seaY + 2, isle.seaY + 0.9] },
    }),
    [surfs, isle],
  );
  // el suelo común se hunde debajo del cono: ahí va la malla fina del volcán
  const ground = useMemo(() => {
    const t = Object.create(isle) as Island;
    t.height = (x, z) => isle.height(x, z) - 7 * smooth(CONE.r * 0.84 - Math.hypot(x - isle.vx, z - isle.vz), 0, 8);
    return t;
  }, [isle]);
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, layout.minY, layout.d / 2], [layout]);
  const embersH = useMemo<[number, number]>(() => [-3, 8], []);
  return (
    <group>
      <WindClock />
      <Ground terrain={ground} look={look} q={q} radius={300} />
      <Cone isle={isle} surfs={surfs} q={q} />
      <Plume isle={isle} />
      <LavaRiver isle={isle} surf={surfs.lava} q={q} />
      <Sea isle={isle} q={q} />
      <Ship isle={isle} shadows={false} />
      <Palms items={plan.palms} young={plan.young} bark={surfs.palmBark} q={q} />
      <Trees plant="bush" items={plan.bush} q={q} color="#a9d070" gain={0.95} fade={[1.2, 3]} wind={0.05} />
      <ModelScatter name="fern" items={plan.ferns} shadows={false} sway={[0.05, 1]} tint="#d6f0a8" />
      <ModelScatter name="boulderA" items={plan.rocks.filter((_, i) => i % 2 === 0)} shadows={shadows} tint="#6b5f58" desat={0.8} />
      <ModelScatter name="boulderB" items={plan.rocks.filter((_, i) => i % 2 === 1)} shadows={shadows} tint="#6b5f58" desat={0.8} />
      <ModelScatter name="deadTreeTrunk" items={plan.logs} shadows={shadows} tint="#b9a48c" />
      <Prisms items={plan.prisms} surf={surfs.basalt} q={q} />
      <ModelScatter name="barrel" items={plan.barrels} shadows={shadows} fade={[1, 2.6]} />
      <ModelScatter name="chest" items={plan.chests} shadows={shadows} fade={[1, 2.6]} />
      <ModelScatter name="cannon" items={plan.guns} shadows={shadows} fade={[1, 2.6]} />
      <Torches items={plan.torches} bamboo={surfs.bamboo} q={q} />
      <Meadow items={grass} q={q} color="#c2dd86" far={[28, 56]} />
      <Motes center={center} spread={isle.size * 0.7 + 10} height={embersH} count={Math.round(90 * Math.min(1, q.scatter))} color="#ff8a3a" size={0.085} speed={2.4} blink seed={seed + 3} />
    </group>
  );
}

// ------------------------------------------------------------------ volcán
function Cone({ isle, surfs, q }: { isle: Island; surfs: Record<'turf' | 'basalt', Surf>; q: Quality }) {
  const geometry = useMemo(() => {
    const A = { low: 72, medium: 120, high: 200, ultra: 280 }[q.id];
    const R = { low: 22, medium: 34, high: 56, ultra: 76 }[q.id];
    const pos = new Float32Array((A + 1) * (R + 1) * 3);
    const idx: number[] = [];
    for (let j = 0; j <= R; j++) {
      const rad = (j / R) ** 1.25 * CONE.r * 0.86;
      for (let i = 0; i <= A; i++) {
        const a = ((i % A) / A) * Math.PI * 2;
        const x = isle.vx + Math.cos(a) * rad;
        const z = isle.vz + Math.sin(a) * rad;
        // barrancos radiales, más hondos a media ladera, y borde del cráter desparejo
        const t = rad / CONE.r;
        const g = fbm2(Math.cos(a) * 7 + 3, Math.sin(a) * 7 + t * 1.6, 4);
        const fine = fbm2(x * 0.16, z * 0.16, 3);
        const cut = (1 - Math.abs(g * 2 - 1)) ** 2 * 9 * smooth(t, 0.13, 0.3) * (1 - smooth(t, 0.62, 0.86));
        const rim = rad > CONE.crater * 0.8 ? (fbm2(Math.cos(a) * 2.2 + 8, Math.sin(a) * 2.2, 2) - 0.5) * 12 * (1 - smooth(t, 0.12, 0.34)) : 0;
        pos.set([x, isle.height(x, z) - cut + (fine - 0.5) * 3.4 * (1 - smooth(t, 0.7, 0.86)) + rim, z], (j * (A + 1) + i) * 3);
        if (i < A && j < R) {
          const k = j * (A + 1) + i;
          idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // en el centro y en la costura las caras no alcanzan para una normal
    const nor = g.getAttribute('normal') as THREE.BufferAttribute;
    const n = new THREE.Vector3();
    for (let j = 0; j <= R; j++) {
      const a = j * (A + 1);
      n.fromBufferAttribute(nor, a).add(new THREE.Vector3().fromBufferAttribute(nor, a + A));
      if (j === 0 || n.lengthSq() < 1e-6) n.set(0, 1, 0);
      n.normalize();
      if (j === 0) for (let i = 0; i <= A; i++) nor.setXYZ(i, 0, 1, 0);
      nor.setXYZ(a, n.x, n.y, n.z);
      nor.setXYZ(a + A, n.x, n.y, n.z);
    }
    return g;
  }, [isle, q.id]);
  const time = useMemo(() => ({ value: 0 }), []);
  const material = useMemo(() => {
    const m = surfaceMaterial({
      surf: surfs.turf, scale: 9, tint: '#4d6a2c', tintMix: 0.9, macro: 0.6,
      over: { surf: surfs.basalt, mode: 'tri', scale: 15, tint: '#473c38', tintMix: 1, bump: 1.5, height: [isle.groundY + 5, isle.groundY + 17] },
      emissive: '#ffffff', emissiveIntensity: 1, side: THREE.DoubleSide,
    }, q);
    // coladas: bajan del cráter por ángulos fijos, serpenteando
    const [rx, rz] = isle.river(isle.from);
    const main = Math.atan2(rz - isle.vz, rx - isle.vx);
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      prev.call(m, s, r);
      Object.assign(s.uniforms, { uLT: time, uVC: { value: new THREE.Vector3(isle.vx, isle.groundY + CONE.h, isle.vz) }, uMain: { value: main }, uRun: { value: Math.hypot(rx - isle.vx, rz - isle.vz) } });
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLT, uMain, uRun; uniform vec3 uVC;')
        .replace('#include <emissivemap_fragment>', `{
          vec2 d = vSP.xz - uVC.xz; float rr = length(d); float an = atan(d.y, d.x);
          float heat = 0., skin = 0.;
          for (int i = 0; i < 6; i++) {
            float fi = float(i);
            float a0 = uMain + fi * 1.13 + sin(fi * 3.7) * .25;
            // la primera llega hasta donde arranca el río; las demás se van enfriando
            float end = i == 0 ? uRun + 9. : 40. + 34. * fract(fi * .618 + .2);
            float wig = i == 0 ? 0. : (sNoise(vec2(rr * .09 + fi * 9., fi * 5.1)) - .5) * 9. * smoothstep(12., 30., rr);
            float side = mod(an - a0 + 3.14159, 6.28318) - 3.14159;
            float x = side * rr - wig;
            float w = (i == 0 ? 3.4 : 1.7) + (sNoise(vec2(rr * .24, fi * 3.)) - .5) * 1.8;
            float k = smoothstep(w, w * .55, abs(x)) * smoothstep(end, end - 22., rr) * step(abs(side), 1.3);
            if (k > heat) { heat = k; skin = sFbm(vec2(x * 1.1 + fi * 7., rr * .42 - uLT * .55)) - .12 * abs(x) / w; }
          }
          // lago del cráter y borde incandescente
          float lake = smoothstep(${(CONE.crater + 1).toFixed(1)}, ${(CONE.crater - 5).toFixed(1)}, rr);
          if (lake > heat) { heat = lake; skin = .3 + .5 * sFbm(d * .3 + uLT * .12); }
          // costra oscura que se abre y deja ver lo derretido
          float open = smoothstep(.36, .62, skin + heat * .12);
          totalEmissiveRadiance = heat * (vec3(.5, .03, .0) + vec3(1.5, .3, .02) * open + vec3(1.1, .62, .12) * smoothstep(.62, .85, skin + heat * .1));
          diffuseColor.rgb *= 1. - heat * .85;
        }`);
    };
    const key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => `volcano|${key}`;
    return m;
  }, [isle, surfs, q, time]);
  useFrame((_, dt) => {
    time.value += Math.min(dt, 0.1);
  });
  return <mesh geometry={geometry} material={material} />;
}

const PUFFS = 34;

/** Columna de humo del cráter, encendida de abajo, que el viento se lleva. */
function Plume({ isle }: { isle: Island }) {
  const built = useMemo(() => {
    const r = rng(isle.seed * 5 + 2);
    return Array.from({ length: PUFFS }, (_, i) => ({
      mat: new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false, opacity: 0 }),
      k0: i / PUFFS, dx: (r() - 0.5) * 16, dz: (r() - 0.5) * 16, spin: (r() - 0.5) * 0.12, s: 0.8 + r() * 0.5,
    }));
  }, [isle]);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const glow = useMemo(() => new THREE.SpriteMaterial({ map: puffTexture(), color: '#ff7a26', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }), []);
  const hot = useMemo(() => new THREE.Color('#e0744a'), []);
  const ash = useMemo(() => new THREE.Color('#4a3d44'), []);
  const top = isle.groundY + CONE.h - 5;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    built.forEach((p, i) => {
      const s = refs.current[i];
      if (!s) return;
      const k = (p.k0 + t / 46) % 1;
      const rise = 1 - (1 - k) ** 1.5;
      s.position.set(isle.vx + p.dx * (0.4 + k * 2.6) + k * k * 62, top + rise * 78, isle.vz + p.dz * (0.4 + k * 2.6) - k * k * 16);
      s.scale.setScalar((24 + k * 74) * p.s);
      p.mat.rotation = i * 1.7 + t * p.spin;
      p.mat.opacity = Math.min(1, k * 7) * (1 - k) ** 0.7;
      p.mat.color.copy(hot).lerp(ash, smooth(k, 0.02, 0.26));
    });
    glow.opacity = 0.5 + 0.12 * Math.sin(t * 1.9) + 0.07 * Math.sin(t * 5.3);
  });
  return (
    <group>
      <sprite material={glow} position={[isle.vx, top + 6, isle.vz]} scale={[62, 46, 1]} renderOrder={1} />
      {built.map((p, i) => (
        <sprite key={i} ref={(s) => { refs.current[i] = s; }} material={p.mat} renderOrder={2} />
      ))}
    </group>
  );
}

function LavaRiver({ isle, surf, q }: { isle: Island; surf: Surf; q: Quality }) {
  const geometry = useMemo(() => {
    const pos: number[] = [];
    const idx: number[] = [];
    const n = Math.floor((isle.to - isle.from) / 2);
    for (let i = 0; i <= n; i++) {
      const s = isle.from + i * 2;
      const [x, z] = isle.river(s);
      const [x1, z1] = isle.river(s + 1);
      const l = Math.hypot(x1 - x, z1 - z) || 1;
      const nx = -(z1 - z) / l;
      const nz = (x1 - x) / l;
      // arranca angosto y hundido: sale de la colada pintada en la ladera
      const k = smooth(i, 0, 9);
      for (const u of [-4.2, 0, 4.2]) pos.push(x + nx * u * (0.35 + 0.65 * k), isle.riverLevel(s) - 1.6 * (1 - k), z + nz * u * (0.35 + 0.65 * k));
      if (i < n) for (const k of [0, 1]) { const o = i * 3 + k; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [isle]);
  const lava = useMemo(() => lavaMaterial(surf, q, { scale: 6, flow: [-DIR.x * 0.8, -DIR.z * 0.8], melt: 0.6, glow: 1.1 }), [surf, q]);
  lava.material.side = THREE.DoubleSide;
  useFrame((_, dt) => {
    lava.time.value += Math.min(dt, 0.1);
  });
  return <mesh geometry={geometry} material={lava.material} />;
}

// ------------------------------------------------------------------ mar
function Sea({ isle, q }: { isle: Island; q: Quality }) {
  const time = useMemo(() => ({ value: 0 }), []);
  const geometry = useMemo(() => {
    const n = { low: 64, medium: 96, high: 140, ultra: 180 }[q.id];
    const near = isle.size * 0.5 + 90;
    const warp = (t: number) => Math.sign(t) * (Math.abs(t) * near + Math.abs(t) ** 4 * (900 - near));
    const pos = new Float32Array((n + 1) * (n + 1) * 3);
    const deep = new Float32Array((n + 1) * (n + 1));
    const idx: number[] = [];
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = isle.cx + warp((i / n) * 2 - 1);
        const z = isle.cz + warp((j / n) * 2 - 1);
        const k = j * (n + 1) + i;
        pos.set([x, isle.seaY, z], k * 3);
        deep[k] = isle.seaY - isle.height(x, z);
        if (i < n && j < n) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_v, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('aDeep', new THREE.BufferAttribute(deep, 1));
    g.setIndex(idx);
    return g;
  }, [isle, q.id]);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.14, transparent: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uT: time, tWave: { value: waveNormals() } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDeep; varying float vDeep; varying vec3 vWP;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz; vDeep = aDeep;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vDeep; varying vec3 vWP; uniform float uT; uniform sampler2D tWave;
          ${GLSL_NOISE}`)
        .replace('#include <map_fragment>', `
          vec2 wp = vWP.xz; float vFar = distance(cameraPosition, vWP);
          vec2 w1 = texture2D(tWave, wp * .035 + vec2(uT * .006, uT * .004)).xy * 2. - 1.;
          vec2 w2 = texture2D(tWave, wp * .11 - vec2(uT * .011, -uT * .013)).xy * 2. - 1.;
          vec2 slope = (w1 * .7 + w2 * .5) * .2 / (1. + vFar * .006);
          vec3 c = mix(vec3(.03, .2, .2), vec3(.006, .035, .06), smoothstep(.2, 4.2, vDeep));
          // olas que rompen: líneas de espuma que avanzan hacia la playa
          float wob = (sNoise(wp * .5 + uT * .12) - .5) * .6 + (sNoise(wp * 2.1) - .5) * .2;
          float ph = vDeep * 1.5 + wob + uT * .28;
          float line = smoothstep(.82, 1., fract(ph)) * smoothstep(2.4, .3, vDeep);
          float edge = smoothstep(.34, .02, vDeep + wob * .25 + sin(uT * .6 + wp.x * .05) * .08);
          float foam = clamp((line * .8 + edge) * smoothstep(.25, .62, sNoise(wp * 3.3 - uT * .2) * .7 + sNoise(wp * 8.) * .4), 0., 1.);
          diffuseColor.rgb = mix(c, vec3(.8, .74, .7), foam);
          diffuseColor.a = clamp(smoothstep(-.05, 1.1, vDeep) * .75 + .25 + foam, 0., 1.);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + foam * .7;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * normalize(vec3(slope.x, 1., slope.y)));');
    };
    m.customProgramCacheKey = () => 'sea';
    return m;
  }, [time]);
  useFrame((_, dt) => {
    time.value += Math.min(dt, 0.1);
  });
  return <mesh geometry={geometry} material={material} renderOrder={1} />;
}

/** Galeón fondeado cerca de la costa, meciéndose. */
function Ship({ isle, shadows }: { isle: Island; shadows: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const spot = useMemo(() => {
    // a 90° del volcán, del lado contrario al río
    const s = isle.off > 0 ? -1 : 1;
    const d = isle.size / 2 + 88;
    const x = isle.cx + (-DIR.z * s * 0.86 - DIR.x * 0.5) * d;
    const z = isle.cz + (DIR.x * s * 0.86 - DIR.z * 0.5) * d;
    return { x, z, rot: Math.atan2(isle.cx - x, isle.cz - z) + 1.25 };
  }, [isle]);
  const items = useMemo<Placement[]>(() => [{ x: 0, y: 0, z: 0, h: 0.92, rot: 0 }], []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current?.rotation.set(Math.sin(t * 0.5) * 0.018, spot.rot, Math.sin(t * 0.37 + 1) * 0.045);
  });
  return (
    <group ref={ref} position={[spot.x, isle.seaY, spot.z]} rotation-y={spot.rot}>
      <ModelScatter name="ship" items={items} shadows={shadows} />
    </group>
  );
}

// ------------------------------------------------------------------ plantas, rocas y antorchas
function Palms({ items, young, bark, q }: { items: Placement[]; young: Placement[]; bark: Surf; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const built = useMemo(() => {
    const fronds = new THREE.MeshStandardMaterial({ map: frondTexture(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.35, roughness: 0.62, envMapIntensity: 1.1 });
    // las hojas dejan pasar el sol: a contraluz se ven más claras
    fronds.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        // hojas finas: las del centro de la copa reciben la luz del cielo, no quedan como una pared en sombra
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + 1.1 * (viewMatrix * vec4(0., 1., 0., 0.)).xyz);')
        .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.), 3.) * .22 + diffuseColor.rgb * directionalLights[0].color * .035;
        #endif`,
      );
    };
    fronds.customProgramCacheKey = () => 'frond';
    return {
      trunks: [1, 2, 3].map(palmTrunk),
      crowns: [1, 2, 3].map(palmCrown),
      low: crown(9, 13, false).scale(1.35, 1.1, 1.35).translate(0, 0.2, 0),
      bark: cameraFade(windSway(surfaceMaterial({ surf: bark, scale: 1.1, mode: 'tri', tint: '#8d7a66', tintMix: 0.6, macro: 0.5 }, q), 0.035, PALM_H), 1.2, 3),
      fronds: cameraFade(windSway(fronds, 0.035, PALM_H), 1.6, 4.2),
    };
  }, [bark, q]);
  const groups = useMemo(() => [0, 1, 2].map((k) => items.filter((_, i) => i % 3 === k)), [items]);
  return (
    <group>
      {groups.map((g, i) => (
        <group key={i}>
          <Instanced geometry={built.trunks[i]} material={built.bark} items={g} shadows={shadows} />
          <Instanced geometry={built.crowns[i]} material={built.fronds} items={g} shadows={shadows} />
        </group>
      ))}
      <Instanced geometry={built.low} material={built.fronds} items={young} shadows={shadows} />
    </group>
  );
}

/** Columnas de basalto hexagonales amontonadas, como en las costas volcánicas. */
function Prisms({ items, surf, q }: { items: Placement[]; surf: Surf; q: Quality }) {
  const built = useMemo(() => {
    const cluster = (seed: number) => {
      const r = rng(seed * 19 + 7);
      const parts: THREE.BufferGeometry[] = [];
      const R = 0.34;
      for (let a = -3; a <= 3; a++)
        for (let b = -3; b <= 3; b++) {
          const x = R * 1.5 * a * 1.02;
          const z = R * Math.sqrt(3) * (b + a / 2) * 1.02;
          const d = Math.hypot(x, z * 1.25);
          if (d > 1.5 + r() * 0.5) continue;
          const h = Math.max(0.25, 2.5 - d * 1.15 + (r() - 0.5) * 0.9);
          const g = new THREE.CylinderGeometry(R, R, h, 6, 1).rotateY(Math.PI / 6).translate(x, h / 2, z).toNonIndexed();
          g.computeVertexNormals();
          parts.push(g);
        }
      return mergeGeos(parts).rotateZ(0.07);
    };
    return {
      geos: [cluster(1), cluster(2)],
      mat: cameraFade(surfaceMaterial({ surf, scale: 1.8, mode: 'tri', tint: '#6d6058', tintMix: 1, macro: 0.5 }, q), 1.2, 3),
    };
  }, [surf, q]);
  const shadows = q.shadowMap > 0;
  return (
    <>
      <Instanced geometry={built.geos[0]} material={built.mat} items={items.filter((_, i) => i % 2 === 0)} shadows={shadows} />
      <Instanced geometry={built.geos[1]} material={built.mat} items={items.filter((_, i) => i % 2 === 1)} shadows={shadows} />
    </>
  );
}

/** Antorchas de caña junto a la cancha. */
function Torches({ items, bamboo, q }: { items: Placement[]; bamboo: Surf; q: Quality }) {
  const H = (4.2 - GRID.railH) * 0.62 + 2.2;
  const built = useMemo(() => {
    const pole = mergeGeos([
      new THREE.CylinderGeometry(0.05, 0.065, H, 8).translate(0, H / 2, 0),
      new THREE.CylinderGeometry(0.17, 0.06, 0.36, 10).translate(0, H + 0.1, 0),
      ...[0.3, 0.55, 0.8].map((k) => new THREE.TorusGeometry(0.06, 0.016, 6, 12).rotateX(Math.PI / 2).translate(0, H * k, 0)),
    ]);
    const fire = (color: string, base: string, gain: number, speed: number) => {
      const m = steamMaterial({ color, base, opacity: 2.6, speed, grain: [3, 0.7], additive: true });
      m.uniforms.uK.value = 1;
      m.uniforms.uC.value.multiplyScalar(gain);
      m.uniforms.uB.value.multiplyScalar(gain);
      return m;
    };
    return {
      pole,
      outer: steamCone(0.2, 0.07, 1.25).translate(0, H + 0.2, 0),
      inner: steamCone(0.12, 0.03, 0.75).translate(0, H + 0.22, 0),
      fires: [fire('#ff4d0c', '#ffb04a', 1.8, 1.3), fire('#ffa636', '#fff0b8', 2.4, 1.9)],
      mat: cameraFade(surfaceMaterial({ surf: bamboo, scale: 0.9, mode: 'tri', tint: '#b98f52', tintMix: 0.6 }, q), 0.8, 2),
    };
  }, [bamboo, H, q]);
  useFrame((_, dt) => {
    for (const f of built.fires) f.uniforms.uT.value += Math.min(dt, 0.1);
  });
  return (
    <>
      <Instanced geometry={built.pole} material={built.mat} items={items} shadows={q.shadowMap > 0} />
      <Instanced geometry={built.outer} material={built.fires[0]} items={items} />
      <Instanced geometry={built.inner} material={built.fires[1]} items={items} />
    </>
  );
}
