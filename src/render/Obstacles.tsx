// Obstáculos con reloj propio (ver `game/levels/obstacles.ts`): géiseres, péndulos, rocas que
// ruedan, cañones, toboganes, columnas, discos giratorios, vapor y bombas de lava. Cada uno se
// ubica en cada frame con la misma fórmula que usa la física, a partir de `getTime()`.

import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { DIR_VEC, getCell, type HoleLayout } from '../game/levels/layout';
import {
  BOMB, bombClock, boulderPos, CANNON, cannonVelocity, COLUMN, columnK, GEYSER, geyserClock, pendulumAngle, pulseK,
  type BoulderDef, type CannonDef, type FlumeDef, type P3, type PendulumDef,
} from '../game/levels/obstacles';
import { useFrame } from './active';
import { modelParts, useModel } from './assets';
import { hotRock, type Surfs } from './CourseView';
import { fx } from './Effects';
import { boulderGeometry, rockGeometry } from './meshUtils';
import type { Quality } from './quality';
import { mergeGeos } from './scenery/util';
import { since } from './signals';
import { steamCone, steamMaterial } from './steam';
import { surfaceMaterial } from './surface';
import { ringTexture } from './textures';
import type { ThemePalette } from './theme';

interface Props {
  layout: HoleLayout;
  theme: ThemePalette;
  getTime: () => number;
  surfs: Surfs;
  q: Quality;
}
type Part<T> = Props & { items: T[] };

export function Obstacles(p: Props) {
  const L = p.layout;
  return (
    <>
      {L.geysers.length > 0 && <Geysers {...p} items={L.geysers} />}
      {L.pendulums.length > 0 && <Pendulums {...p} items={L.pendulums} />}
      {L.boulders.length > 0 && <Boulders {...p} items={L.boulders} />}
      {L.cannons.length > 0 && <Cannons {...p} items={L.cannons} />}
      {L.flumes.length > 0 && <Flumes {...p} items={L.flumes} />}
      {L.columns.length > 0 && <Columns {...p} items={L.columns} />}
      {L.turntables.length > 0 && <Turntables {...p} items={L.turntables} />}
      {L.bombs.length > 0 && <Bombs {...p} items={L.bombs} />}
      {L.forces.some((f) => f.pulse) && <SteamJets {...p} />}
    </>
  );
}

const FLAT = -Math.PI / 2;

/** Aro pintado en el piso: adonde hay que ir, o dónde se cae. */
function Ring({ at, r, color, opacity = 0.9, pulse = false }: { at: P3; r: number; color: string; opacity?: number; pulse?: boolean }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color, map: ringTexture(), transparent: true, depthWrite: false, opacity, toneMapped: false }), [color, opacity]);
  useFrame(({ clock }) => {
    if (pulse) mat.opacity = opacity * (0.6 + 0.4 * Math.sin(clock.elapsedTime * 4));
  });
  return (
    <mesh position={[at.x, at.y + 0.03, at.z]} rotation-x={FLAT} material={mat} renderOrder={3}>
      <planeGeometry args={[r * 2, r * 2]} />
    </mesh>
  );
}

// ------------------------------------------------------------------ géiseres
function Geysers({ items, theme, getTime, surfs, q }: Part<HoleLayout['geysers'][number]>) {
  const shadows = q.shadowMap > 0;
  const built = useMemo(() => {
    const stones = [1, 2, 3].map((k) => rockGeometry(k + 20, 3));
    return {
      stones,
      rock: surfaceMaterial({ surf: surfs.basalt, scale: 1.4, mode: 'tri', tint: '#6f6055', tintMix: 1, macro: 0.4 }, q),
      mud: new THREE.MeshStandardMaterial({ color: '#3c4a4c', roughness: 0.08, metalness: 0, envMapIntensity: 1.2 }),
      cone: steamCone(0.3, 0.95, 3.6),
      core: steamCone(0.2, 0.34, 2.7),
      jets: items.map(() => ({
        steam: steamMaterial({ color: '#ffffff', base: '#dfeef0', opacity: 0.8, speed: 1.9 }),
        water: steamMaterial({ color: '#f4fcff', base: '#a9dbe6', opacity: 1.5, speed: 3.4, grain: [4, 1.6] }),
      })),
    };
  }, [items, surfs, q]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((_, dt) => {
    const t = getTime();
    items.forEach((g, i) => {
      const u = geyserClock(g, t);
      const left = g.period - u;
      const { steam, water } = built.jets[i];
      // sale de golpe, se apaga de a poco y antes de salir de nuevo burbujea
      const on = u < GEYSER.on ? 1 : Math.exp(-(u - GEYSER.on) * 3.2);
      const warn = left < GEYSER.warn ? 1 - left / GEYSER.warn : 0;
      steam.uniforms.uK.value = Math.max(0.16, on, warn * 0.5);
      water.uniforms.uK.value = on;
      steam.uniforms.uT.value += dt;
      water.uniforms.uT.value += dt;
      const o = refs.current[i];
      if (!o) return;
      o.children[0].scale.set(1, 0.28 + 0.72 * Math.max(on, warn * 0.22), 1);
      o.children[1].scale.y = Math.max(0.01, on);
      o.children[1].visible = on > 0.02;
      for (let k = 2; k < o.children.length; k++) {
        const b = o.children[k];
        const ph = (t * (1.2 + warn * 4) + k * 0.37) % 1;
        b.scale.setScalar((0.35 + warn * 0.9) * Math.sin(ph * Math.PI) + 0.001);
      }
    });
  });
  return (
    <>
      {items.map((g, i) => (
        <group key={i} position={[g.x, g.y, g.z]}>
          <mesh rotation-x={FLAT} position-y={0.022} material={built.mud} receiveShadow={shadows}>
            <circleGeometry args={[g.r * 0.62, 28]} />
          </mesh>
          {Array.from({ length: 15 }, (_, k) => {
            const a = (k / 15) * Math.PI * 2 + i;
            const s = 0.11 + ((k * 7 + i * 3) % 5) * 0.022;
            return <mesh key={k} geometry={built.stones[k % 3]} material={built.rock} position={[Math.cos(a) * g.r * 0.74, 0.012, Math.sin(a) * g.r * 0.74]} rotation-y={k * 2.1} scale={[s * 1.25, s * 0.55, s]} castShadow={shadows} receiveShadow={shadows} />;
          })}
          <group ref={(o) => { refs.current[i] = o; }}>
            <mesh geometry={built.cone} material={built.jets[i].steam} renderOrder={6} />
            <mesh geometry={built.core} material={built.jets[i].water} renderOrder={5} />
            {[0, 1, 2, 3, 4].map((k) => (
              <mesh key={k} position={[Math.cos(k * 2.4) * 0.26 * g.r, 0.03, Math.sin(k * 2.4) * 0.26 * g.r]} material={built.mud}>
                <sphereGeometry args={[0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
              </mesh>
            ))}
          </group>
          {g.target && <Ring at={{ x: 0, y: 0, z: 0 }} r={g.r * 1.3} color={theme.jump} pulse />}
        </group>
      ))}
      {items.map((g, i) => g.target && <Ring key={i} at={g.target} r={1.1} color="#ffffff" opacity={0.45} />)}
    </>
  );
}

// ------------------------------------------------------------------ péndulos
function Pendulums(p: Part<PendulumDef>) {
  return p.items.map((d, i) => <Pendulum key={i} d={d} {...p} />);
}

function Pendulum({ d, getTime, surfs, q, layout }: Props & { d: PendulumDef }) {
  const shadows = q.shadowMap > 0;
  const swing = useRef<THREE.Group>(null);
  const pivot = d.r + 0.06 + d.length;
  const built = useMemo(() => {
    const pole = (r: number, h: number) => new THREE.CylinderGeometry(r, r * 1.12, h, 12);
    const half = d.span / 2;
    // patas en A apoyadas más abajo que la cancha, viga y riostras
    const top = pivot + 0.18;
    const deep = Math.min(2.2, d.y - layout.minY + 2.2);
    const wood: THREE.BufferGeometry[] = [];
    const strut = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const len = a.distanceTo(b);
      const g = pole(r, len);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      wood.push(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
    };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const ties: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      strut(V(half * s, -deep, 0.42), V(half * s, top + 0.22, -0.07), 0.115);
      strut(V(half * s, -deep, -0.42), V(half * s, top + 0.22, 0.07), 0.115);
      strut(V(half * s, pivot * 0.42, -0.24), V(half * s, pivot * 0.42, 0.24), 0.07);
      strut(V(half * s, pivot * 0.74, 0), V(half * s * 0.62, top, 0), 0.07);
      for (let k = 0; k < 4; k++) ties.push(new THREE.TorusGeometry(0.17, 0.028, 6, 14).rotateX(Math.PI / 2 + 0.25 * (k % 2 ? 1 : -1)).translate(half * s, top - 0.1 + k * 0.05, 0));
    }
    strut(V(-half - 0.35, top, 0), V(half + 0.35, top, 0), 0.13);
    const drum = new THREE.CylinderGeometry(0.19, 0.19, 0.7, 14).rotateZ(Math.PI / 2).translate(0, top, 0);
    const ropes = [-1, 1].map((s) => {
      const a = V(0.24 * s, 0.1, 0);
      const b = V(d.r * 0.5 * s, -d.length + d.r * 0.62, 0);
      const g = new THREE.CylinderGeometry(0.035, 0.035, a.distanceTo(b), 8);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), a.clone().sub(b).normalize()));
      return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, 0);
    });
    return {
      wood: mergeGeos([...wood, drum]), ties: mergeGeos([...ties, ...[-0.28, 0.28].map((x) => new THREE.TorusGeometry(0.2, 0.03, 6, 16).rotateY(Math.PI / 2).translate(x, top, 0))]),
      ropes: mergeGeos(ropes),
      band: mergeGeos([0, 1].map((k) => new THREE.TorusGeometry(d.r * 1.01, 0.035, 8, 36).rotateY(k * (Math.PI / 2)))),
      rock: boulderGeometry(Math.round(d.x * 7 + d.z), q.cliffDetail > 1 ? 14 : 8),
      mats: {
        wood: surfaceMaterial({ surf: surfs.bark, scale: 1.3, mode: 'tri', tint: '#8a6a48', tintMix: 0.7, macro: 0.5 }, q),
        rope: new THREE.MeshStandardMaterial({ color: '#b59a6a', roughness: 0.95 }),
        iron: new THREE.MeshStandardMaterial({ color: '#5b5754', metalness: 0.9, roughness: 0.5 }),
        rock: surfaceMaterial({ surf: surfs.basalt, scale: 1.5, mode: 'tri', space: 'object', tint: '#7a6a5e', tintMix: 1, macro: 0.4 }, q),
      },
    };
  }, [d, pivot, surfs, q, layout]);
  useFrame(() => {
    if (swing.current) swing.current.rotation.z = pendulumAngle(d, getTime());
  });
  return (
    // el grupo se gira para que el balanceo en Z sea el mismo caso que en X
    <group position={[d.x, d.y, d.z]} rotation-y={d.ax === 'x' ? 0 : FLAT}>
      <mesh geometry={built.wood} material={built.mats.wood} castShadow={shadows} receiveShadow={shadows} />
      <mesh geometry={built.ties} material={built.mats.rope} castShadow={shadows} />
      <group ref={swing} position-y={pivot}>
        <mesh geometry={built.ropes} material={built.mats.rope} castShadow={shadows} />
        <group position-y={-d.length}>
          <mesh geometry={built.rock} material={built.mats.rock} scale={d.r} castShadow={shadows} receiveShadow={shadows} />
          <mesh geometry={built.band} material={built.mats.iron} castShadow={shadows} />
        </group>
      </group>
    </group>
  );
}

// ------------------------------------------------------------------ rocas que ruedan
function Boulders({ items, getTime, surfs, q }: Part<BoulderDef>) {
  const shadows = q.shadowMap > 0;
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const list = useMemo(() => items.flatMap((def) => Array.from({ length: def.count }, (_, i) => ({ def, i }))), [items]);
  const built = useMemo(
    () => ({
      geos: [3, 5, 8].map((k) => boulderGeometry(k, q.cliffDetail > 1 ? 16 : 8)),
      rock: surfaceMaterial({ surf: surfs.basalt, scale: 1.5, mode: 'tri', space: 'object', tint: '#84705f', tintMix: 1, macro: 0.45 }, q),
    }),
    [surfs, q],
  );
  const axis = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const t = getTime();
    list.forEach(({ def, i }, n) => {
      const m = refs.current[n];
      if (!m) return;
      const p = boulderPos(def, i, t);
      const len = Math.hypot(def.bx - def.ax, def.bz - def.az);
      m.position.set(p.x, p.y, p.z);
      axis.set((def.bz - def.az) / len, 0, -(def.bx - def.ax) / len);
      m.quaternion.setFromAxisAngle(axis, (p.k * len) / def.r);
    });
  });
  return (
    <>
      {list.map(({ def }, n) => (
        <mesh key={n} ref={(m) => { refs.current[n] = m; }} geometry={built.geos[n % 3]} material={built.rock} scale={def.r} castShadow={shadows} receiveShadow={shadows} />
      ))}
      {items.map((def, i) => {
        const a = Math.atan2(def.bx - def.ax, def.bz - def.az);
        return (
          <group key={i}>
            <Cave at={[def.ax, def.ys[0], def.az]} rot={a} r={def.r + 0.3} seed={i * 2 + 1} surfs={surfs} q={q} />
            <Cave at={[def.bx, def.ys[def.ys.length - 1], def.bz]} rot={a + Math.PI} r={def.r + 0.3} seed={i * 2 + 2} surfs={surfs} q={q} />
          </group>
        );
      })}
    </>
  );
}

/** Boca de cueva: un montículo de roca con un arco de piedras y el interior negro, mirando a +Z. */
function Cave({ at, rot, r, seed, surfs, q }: { at: [number, number, number]; rot: number; r: number; seed: number; surfs: Surfs; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const built = useMemo(() => {
    const parts = [rockGeometry(seed + 40, q.cliffDetail > 1 ? 10 : 5).scale(r * 1.45, r * 1.75, r * 1.15).translate(0, r * 0.1, -r * 0.35)];
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI;
      const s = r * (0.24 + ((k * 5 + seed) % 4) * 0.025);
      parts.push(rockGeometry(seed * 9 + k, 3).scale(s * 1.2, s, s).rotateZ(a).translate(Math.cos(a) * r * 0.98, Math.sin(a) * r * 1.12 + 0.05, r * 0.82));
    }
    return {
      rock: mergeGeos(parts),
      mat: surfaceMaterial({ surf: surfs.basalt, scale: 2.2, mode: 'tri', tint: '#5d5046', tintMix: 1, macro: 0.4, grounded: [at[1] - 0.1, 0.8] }, q),
      dark: new THREE.MeshBasicMaterial({ color: '#060403' }),
    };
  }, [at, r, seed, surfs, q]);
  return (
    <group position={at} rotation-y={rot}>
      <mesh geometry={built.rock} material={built.mat} castShadow={shadows} receiveShadow={shadows} />
      <mesh material={built.dark} position-z={r * 0.8} scale={[1, 1.14, 1]}>
        <circleGeometry args={[r * 0.95, 28, 0, Math.PI]} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------------ cañones
function Cannons(p: Part<CannonDef>) {
  return p.items.map((c, i) => <Cannon key={i} c={c} {...p} />);
}

function Cannon({ c, theme, q }: Props & { c: CannonDef }) {
  const shadows = q.shadowMap > 0;
  const gltf = useModel('cannon');
  const S = 1.06;
  const built = useMemo(() => {
    const parts = modelParts(gltf).map((p) => {
      p.geometry.computeBoundingBox();
      return { ...p, barrel: p.geometry.boundingBox!.max.z > 1.2 };
    });
    const barrel = parts.find((p) => p.barrel)!;
    barrel.geometry.translate(0, -0.6, 0);
    return {
      barrel, carriage: parts.find((p) => !p.barrel)!,
      smoke: steamMaterial({ color: '#8d8580', base: '#ffb25a', opacity: 1.2, speed: 1.4 }),
      flash: steamMaterial({ color: '#ff8a2a', base: '#fff3c0', opacity: 2.4, speed: 5, additive: true }),
      cone: steamCone(0.16, 0.8, 2.6),
    };
  }, [gltf]);
  const yaw = Math.atan2(c.target.x - c.x, c.target.z - c.z);
  const v = cannonVelocity(c);
  const up = Math.atan2(v.y, Math.hypot(v.x, v.z));
  const gun = useRef<THREE.Group>(null);
  const tube = useRef<THREE.Group>(null);
  const spark = useRef<THREE.Mesh>(null);
  const fired = useRef(0);
  useFrame((_, dt) => {
    const shot = since('fire', c.x, c.z);
    const load = since('load', c.x, c.z);
    const { smoke, flash } = built;
    smoke.uniforms.uT.value += dt;
    flash.uniforms.uT.value += dt;
    smoke.uniforms.uK.value = shot < 1.6 ? Math.exp(-shot * 1.8) : 0;
    flash.uniforms.uK.value = shot < 0.3 ? 1 - shot / 0.3 : 0;
    // retroceso: se va para atrás de golpe y vuelve despacio
    const kick = shot < 1.2 ? Math.exp(-shot * 4) * Math.min(1, shot / 0.04) : 0;
    if (gun.current) gun.current.position.z = -0.34 * kick;
    if (tube.current) tube.current.rotation.x = -up - 0.12 * kick;
    if (spark.current) {
      const on = load < CANNON.fuse;
      spark.current.visible = on;
      if (on) {
        spark.current.scale.setScalar(0.6 + Math.random() * 0.8);
        if (Math.random() < 0.5) {
          const p = spark.current.getWorldPosition(tmp);
          fx.sparks(p.x, p.y, p.z, '#ffcf5a', 2, 1.4);
        }
      }
    }
    if (shot < 0.1 && performance.now() - fired.current > 500) {
      fired.current = performance.now();
      const m = built.barrel ? tube.current!.localToWorld(tmp.set(0, 0, 1.62)) : tmp;
      fx.sparks(m.x, m.y, m.z, '#ffa63d', 34, 5);
    }
  });
  return (
    <>
      <group position={[c.x, c.y, c.z]} rotation-y={yaw}>
        <group ref={gun} scale={S}>
          <mesh geometry={built.carriage.geometry} material={built.carriage.material} castShadow={shadows} receiveShadow={shadows} />
          <group ref={tube} position-y={0.6} rotation-x={-up}>
            <mesh geometry={built.barrel.geometry} material={built.barrel.material} castShadow={shadows} receiveShadow={shadows} />
            <mesh ref={spark} position={[0, 0.2, -0.42]} visible={false}>
              <sphereGeometry args={[0.05, 8, 6]} />
              <meshBasicMaterial color="#ffe08a" toneMapped={false} />
            </mesh>
            <group position-z={1.55} rotation-x={Math.PI / 2}>
              <mesh geometry={built.cone} material={built.smoke} renderOrder={6} />
              <mesh geometry={built.cone} material={built.flash} scale={[0.8, 0.55, 0.8]} renderOrder={7} />
            </group>
          </group>
        </group>
      </group>
      <Ring at={c} r={1.15} color={theme.jump} pulse />
      <Ring at={c.target} r={1.3} color="#ffffff" opacity={0.5} />
    </>
  );
}

const tmp = new THREE.Vector3();

// ------------------------------------------------------------------ toboganes
function Flumes(p: Part<FlumeDef>) {
  return p.items.map((f, i) => <Flume key={i} f={f} {...p} />);
}

function Flume({ f, layout, theme, surfs, q }: Props & { f: FlumeDef }) {
  const shadows = q.shadowMap > 0;
  const built = useMemo(() => {
    const ground = layout.minY - (theme.groundDepth ?? 3) - 0.4;
    const R = 0.46;
    const T = 0.06;
    const arc = (200 * Math.PI) / 180;
    const seg = q.cliffDetail > 1 ? 14 : 8;
    // perfil: media caña por adentro y por afuera
    const prof: [number, number][] = [];
    for (let k = 0; k <= seg; k++) {
      const a = -Math.PI / 2 - arc / 2 + (arc * k) / seg;
      prof.push([Math.cos(a) * R, Math.sin(a) * R + R - 0.03]);
    }
    for (let k = seg; k >= 0; k--) {
      const a = -Math.PI / 2 - arc / 2 + (arc * k) / seg;
      prof.push([Math.cos(a) * (R + T), Math.sin(a) * (R + T) + R - 0.03]);
    }
    const pos: number[] = [];
    const idx: number[] = [];
    const wPos: number[] = [];
    const wUv: number[] = [];
    const wIdx: number[] = [];
    const n = f.pts.length;
    const M = prof.length;
    const side = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const up = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = f.pts[Math.max(0, i - 1)];
      const b = f.pts[Math.min(n - 1, i + 1)];
      dir.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
      // peralte: en las curvas el canal se inclina hacia adentro
      const c0 = f.pts[Math.max(0, i - 4)];
      const c1 = f.pts[Math.min(n - 1, i + 4)];
      const turn = Math.max(-0.5, Math.min(0.5, ((b.x - f.pts[i].x) * (f.pts[i].z - c0.z) - (b.z - f.pts[i].z) * (f.pts[i].x - c0.x) + (c1.x - b.x) * 0) * 2.2));
      side.set(-dir.z, 0, dir.x).normalize();
      up.crossVectors(side, dir).normalize();
      if (up.y < 0) up.negate();
      side.applyAxisAngle(dir, turn);
      up.applyAxisAngle(dir, turn);
      const p = f.pts[i];
      for (const [u, v] of prof) pos.push(p.x + side.x * u + up.x * v, p.y + side.y * u + up.y * v, p.z + side.z * u + up.z * v);
      for (const u of [-0.3, 0, 0.3]) {
        const v = u === 0 ? 0.035 : 0.07;
        wPos.push(p.x + side.x * u + up.x * v, p.y + side.y * u + up.y * v, p.z + side.z * u + up.z * v);
        wUv.push(u / 0.6 + 0.5, i * f.step);
      }
      if (i < n - 1) {
        for (let k = 0; k < M; k++) {
          const a0 = i * M + k;
          const a1 = i * M + ((k + 1) % M);
          idx.push(a0, a0 + M, a1, a1, a0 + M, a1 + M);
        }
        for (let k = 0; k < 2; k++) {
          const o = i * 3 + k;
          wIdx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3);
        }
      }
    }
    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    raw.setIndex(idx);
    raw.computeVertexNormals();
    const water = new THREE.BufferGeometry();
    water.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    water.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
    water.setIndex(wIdx);
    water.computeVertexNormals();
    // caballetes de caña, salteando los que caerían sobre la cancha
    const legs: THREE.BufferGeometry[] = [];
    const tied: THREE.BufferGeometry[] = [];
    for (let i = 8; i < n - 6; i += 13) {
      const p = f.pts[i];
      const a = f.pts[i - 1];
      const b = f.pts[i + 1];
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const sx = Math.cos(yaw);
      const sz = -Math.sin(yaw);
      const free = [-1, 1].every((s) => {
        const c = getCell(layout, Math.floor(p.x + sx * 0.9 * s), Math.floor(p.z + sz * 0.9 * s));
        return !c || c.kind === 'void' || c.kind === 'drop';
      });
      tied.push(new THREE.TorusGeometry(R + T + 0.02, 0.04, 6, 18, arc).rotateZ(-Math.PI / 2 - arc / 2).translate(0, R - 0.03, 0).rotateY(yaw).translate(p.x, p.y, p.z));
      if (!free) continue;
      const h = p.y - ground + 0.5;
      for (const s of [-1, 1]) {
        const g = new THREE.CylinderGeometry(0.075, 0.1, h + 0.1, 9);
        g.translate(0, h / 2, 0).rotateZ(s * 0.12).translate(s * (0.5 + h * 0.12), 0, 0).rotateY(yaw).translate(p.x, ground, p.z);
        legs.push(g);
      }
      legs.push(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8).rotateZ(Math.PI / 2).rotateY(yaw).translate(p.x, p.y - 0.12, p.z));
      if (h > 4) legs.push(new THREE.CylinderGeometry(0.05, 0.05, 1.5 + h * 0.12, 8).rotateZ(Math.PI / 2).rotateY(yaw).translate(p.x, ground + h * 0.5, p.z));
    }
    const time = { value: 0 };
    const stream = new THREE.MeshStandardMaterial({ color: '#8fd2d6', roughness: 0.12, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
    stream.onBeforeCompile = (s) => {
      s.uniforms.uT = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFU = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vFU; uniform float uT;
          float fh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(fh(i), fh(i+vec2(1,0)), f.x), mix(fh(i+vec2(0,1)), fh(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `
          float foam = fn(vec2(vFU.x * 7., vFU.y * 1.6 - uT * 7.)) * .6 + fn(vec2(vFU.x * 15., vFU.y * 3.4 - uT * 11.)) * .4;
          foam = smoothstep(.5, .85, foam + abs(vFU.x - .5) * .5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95), foam);
          diffuseColor.a = mix(diffuseColor.a * .7, .95, foam);`);
    };
    return {
      tube: raw.toNonIndexed(), water, legs: legs.length ? mergeGeos(legs) : null, ties: tied.length ? mergeGeos(tied) : null, stream, time,
      wood: surfaceMaterial({ surf: surfs.bamboo, scale: 1.6, mode: 'tri', tint: '#b98f52', tintMix: 0.7, macro: 0.5, side: THREE.DoubleSide }, q),
      pole: surfaceMaterial({ surf: surfs.bark, scale: 1.3, mode: 'tri', tint: '#8a6a48', tintMix: 0.7, macro: 0.5 }, q),
      rope: new THREE.MeshStandardMaterial({ color: '#8f7448', roughness: 0.95 }),
    };
  }, [f, layout, theme, surfs, q]);
  useEffect(() => () => [built.tube, built.water, built.legs, built.ties].forEach((g) => g?.dispose()), [built]);
  useFrame((_, dt) => {
    built.time.value += Math.min(dt, 0.1);
  });
  return (
    <>
      <mesh geometry={built.tube} material={built.wood} castShadow={shadows} receiveShadow={shadows} />
      <mesh geometry={built.water} material={built.stream} renderOrder={3} />
      {built.legs && <mesh geometry={built.legs} material={built.pole} castShadow={shadows} receiveShadow={shadows} />}
      {built.ties && <mesh geometry={built.ties} material={built.rope} castShadow={shadows} />}
      <Ring at={f.from} r={1.05} color={theme.boost} pulse />
    </>
  );
}

// ------------------------------------------------------------------ columnas
function Columns({ items, getTime, surfs, q }: Part<HoleLayout['columns'][number]>) {
  const shadows = q.shadowMap > 0;
  const ref = useRef<THREE.InstancedMesh>(null);
  const built = useMemo(() => {
    const r = COLUMN.r;
    const body = new THREE.CylinderGeometry(r, r, 1.3, 6, 1, true).rotateY(Math.PI / 2).translate(0, -0.65, 0);
    const tip = new THREE.ConeGeometry(r, 0.16, 6, 1, true).rotateY(Math.PI / 2).translate(0, 0.08, 0);
    const geometry = mergeGeos([body, tip]);
    geometry.deleteAttribute('normal');
    geometry.computeVertexNormals(); // caras planas: prisma de basalto
    const hole = new THREE.CircleGeometry(r * 1.07, 6).rotateX(-Math.PI / 2);
    const lip = new THREE.RingGeometry(r * 0.98, r * 1.16, 6).rotateX(-Math.PI / 2);
    const at = (g: THREE.BufferGeometry, lift: number) => mergeGeos(items.map((c) => g.clone().translate(c.x, c.y + lift, c.z)));
    return {
      geometry,
      stone: surfaceMaterial({ surf: surfs.basalt, scale: 1.6, mode: 'tri', space: 'object', tint: '#8a7a6d', tintMix: 1, macro: 0.5 }, q),
      holes: at(hole, 0.016),
      lips: at(lip, 0.02),
      dark: new THREE.MeshBasicMaterial({ color: '#0d0907' }),
      edge: surfaceMaterial({ surf: surfs.basalt, scale: 1.2, tint: '#5a4d44', tintMix: 1 }, q),
    };
  }, [items, surfs, q]);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const t = getTime();
    items.forEach((c, i) => {
      const k = columnK(c, t);
      m4.makeTranslation(c.x, c.y - 0.2 + k * (COLUMN.up + 0.2), c.z);
      m.setMatrixAt(i, m4);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={ref} args={[built.geometry, built.stone, items.length]} castShadow={shadows} receiveShadow={shadows} frustumCulled={false} />
      <mesh geometry={built.holes} material={built.dark} />
      <mesh geometry={built.lips} material={built.edge} receiveShadow={shadows} />
    </>
  );
}

// ------------------------------------------------------------------ discos giratorios
let discTex: THREE.CanvasTexture | null = null;
/** Rueda de piedra tallada: anillos, gajos y flechas curvas que muestran para dónde gira. */
function discTexture(): THREE.CanvasTexture {
  if (discTex) return discTex;
  const N = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, N, N);
  g.translate(N / 2, N / 2);
  const R = N / 2;
  const carve = (draw: () => void, w: number) => {
    // surco: sombra de un lado y filo claro del otro
    for (const [o, col, ww] of [[3, 'rgba(255,236,210,0.35)', w], [0, 'rgba(10,6,4,0.85)', w]] as const) {
      g.save();
      g.translate(o, o);
      g.strokeStyle = col;
      g.lineWidth = ww;
      g.beginPath();
      draw();
      g.stroke();
      g.restore();
    }
  };
  for (const k of [0.96, 0.84, 0.4, 0.2]) carve(() => g.arc(0, 0, R * k, 0, Math.PI * 2), k > 0.9 ? 16 : 9);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    carve(() => {
      g.moveTo(Math.cos(a) * R * 0.84, Math.sin(a) * R * 0.84);
      g.lineTo(Math.cos(a) * R * 0.96, Math.sin(a) * R * 0.96);
    }, 8);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    // flecha en espiral
    g.save();
    g.rotate(a);
    carve(() => g.arc(0, 0, R * 0.62, 0, 0.62), 26);
    g.fillStyle = 'rgba(10,6,4,0.85)';
    g.beginPath();
    const tip = 0.86;
    g.moveTo(Math.cos(tip) * R * 0.62, Math.sin(tip) * R * 0.62);
    g.lineTo(Math.cos(0.6) * R * 0.72, Math.sin(0.6) * R * 0.72);
    g.lineTo(Math.cos(0.6) * R * 0.52, Math.sin(0.6) * R * 0.52);
    g.fill();
    g.restore();
    carve(() => {
      g.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2);
      g.lineTo(Math.cos(a) * R * 0.4, Math.sin(a) * R * 0.4);
    }, 8);
  }
  discTex = new THREE.CanvasTexture(c);
  discTex.colorSpace = THREE.SRGBColorSpace;
  discTex.anisotropy = 8;
  return discTex;
}

function Turntables({ items, getTime, surfs, q }: Part<HoleLayout['turntables'][number]>) {
  const shadows = q.shadowMap > 0;
  const refs = useRef<(THREE.Group | null)[]>([]);
  const built = useMemo(
    () => ({
      stone: surfaceMaterial({ surf: surfs.lavaWall, scale: 2.2, mode: 'tri', space: 'object', tint: '#9a8672', tintMix: 0.9, macro: 0.4 }, q),
      rim: surfaceMaterial({ surf: surfs.basalt, scale: 1.2, mode: 'tri', tint: '#5a4d44', tintMix: 1 }, q),
      carved: new THREE.MeshStandardMaterial({ map: discTexture(), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    }),
    [surfs, q],
  );
  useFrame(() => {
    const t = getTime();
    items.forEach((d, i) => {
      const g = refs.current[i];
      if (g) g.rotation.y = d.speed * t;
    });
  });
  return (
    <>
      {items.map((d, i) => (
        <group key={i} position={[d.x, d.y, d.z]}>
          <mesh material={built.rim} receiveShadow={shadows} position-y={0.012} rotation-x={FLAT}>
            <ringGeometry args={[d.r - 0.02, d.r + 0.16, 56]} />
          </mesh>
          <group ref={(g) => { refs.current[i] = g; }}>
            <mesh material={built.stone} receiveShadow={shadows} position-y={-0.005}>
              <cylinderGeometry args={[d.r, d.r, 0.07, 56]} />
            </mesh>
            {/* el giro positivo en Y va en sentido contrario al del dibujo: se espeja según la velocidad */}
            <mesh material={built.carved} receiveShadow={shadows} position-y={0.034} rotation-x={FLAT} scale-y={d.speed > 0 ? -1 : 1} renderOrder={1}>
              <circleGeometry args={[d.r, 56]} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ bombas de lava
function Bombs({ items, getTime, surfs, q }: Part<HoleLayout['bombs'][number]>) {
  const shadows = q.shadowMap > 0;
  const list = useMemo(() => items.flatMap((def) => def.targets.map((c, i) => ({ def, c, i }))), [items]);
  const built = useMemo(
    () => ({
      geo: boulderGeometry(77, 8),
      rock: hotRock(surfs, q, 3, 'object'),
      tail: list.map(() => steamMaterial({ color: '#5b4a44', base: '#ff9a3a', opacity: 1.5, speed: 2.6 })),
      cone: steamCone(0.34, 0.1, 3.2),
      warn: list.map(() => new THREE.MeshBasicMaterial({ color: '#ff3a1a', map: ringTexture(), transparent: true, depthWrite: false, toneMapped: false })),
      fill: list.map(() => new THREE.MeshBasicMaterial({ color: '#ff5a1a', transparent: true, opacity: 0, depthWrite: false })),
      scorch: new THREE.MeshBasicMaterial({ color: '#120a06', map: scorchTexture(), transparent: true, depthWrite: false, opacity: 0.75 }),
      glow: list.map(() => new THREE.MeshBasicMaterial({ color: '#ff7a2a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })),
    }),
    [list, surfs, q],
  );
  const refs = useRef<(THREE.Group | null)[]>([]);
  const last = useRef<number[]>([]);
  useFrame((_, dt) => {
    const t = getTime();
    list.forEach(({ def, c, i }, n) => {
      const g = refs.current[n];
      if (!g) return;
      const u = bombClock(def, i, t);
      const left = def.period - u;
      const k = left < BOMB.fall ? 1 - left / BOMB.fall : 0;
      const rock = g.children[0] as THREE.Group;
      rock.visible = k > 0;
      if (k > 0) {
        // cae en arco desde el lado del volcán
        const h = (1 - k * k) * 17;
        rock.position.set((1 - k) * 2.4, h + 0.3, -(1 - k) * 9);
        rock.children[0].rotation.set(t * 5 + i, t * 3.4, 0);
      }
      built.tail[n].uniforms.uK.value = k > 0 ? 1 : 0;
      built.tail[n].uniforms.uT.value += dt;
      built.warn[n].opacity = k > 0 ? 0.35 + 0.65 * Math.abs(Math.sin(k * k * 16)) : 0;
      built.fill[n].opacity = k * k * 0.34;
      const boom = g.children[4];
      boom.visible = u < 0.28;
      if (boom.visible) boom.scale.setScalar(0.3 + (u / 0.28) * def.r);
      built.glow[n].opacity = u < 0.28 ? (1 - u / 0.28) * 0.9 : 0;
      const prev = last.current[n];
      last.current[n] = u;
      if (prev !== undefined && u < prev && prev - u > def.period * 0.5) {
        fx.sparks(c.x, c.y + 0.1, c.z, '#ff7a22', 40, 5.5);
        fx.sparks(c.x, c.y + 0.1, c.z, '#4a3a34', 26, 4);
      }
    });
  });
  return (
    <>
      {list.map(({ def, c }, n) => (
        <group key={n}>
          <mesh rotation-x={FLAT} position={[c.x, c.y + 0.018, c.z]} material={built.scorch} rotation-z={n * 1.3}>
            <planeGeometry args={[def.r * 2.1, def.r * 2.1]} />
          </mesh>
          <group ref={(g) => { refs.current[n] = g; }} position={[c.x, c.y, c.z]}>
            <group visible={false}>
              <mesh geometry={built.geo} material={built.rock} scale={0.42} castShadow={shadows} />
              <mesh geometry={built.cone} material={built.tail[n]} rotation-x={-0.48} renderOrder={5} />
            </group>
            <mesh rotation-x={FLAT} position-y={0.028} material={built.warn[n]} renderOrder={4}>
              <planeGeometry args={[def.r * 2, def.r * 2]} />
            </mesh>
            <mesh rotation-x={FLAT} position-y={0.024} material={built.fill[n]} renderOrder={3}>
              <circleGeometry args={[def.r * 0.9, 36]} />
            </mesh>
            <group />
            <mesh material={built.glow[n]} visible={false} position-y={0.2} renderOrder={8}>
              <sphereGeometry args={[1, 18, 12]} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}

let scorchTex: THREE.CanvasTexture | null = null;
/** Mancha quemada con rayos irregulares. */
function scorchTexture(): THREE.CanvasTexture {
  if (scorchTex) return scorchTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  let s = 5;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.translate(128, 128);
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const len = 40 + r() * 80;
    const grd = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
    grd.addColorStop(0, 'rgba(255,255,255,0.35)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = grd;
    g.lineWidth = 4 + r() * 16;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    g.stroke();
  }
  scorchTex = new THREE.CanvasTexture(c);
  return scorchTex;
}

// ------------------------------------------------------------------ chorros de vapor
function SteamJets({ layout, getTime, surfs, q }: Props): ReactNode {
  const built = useMemo(() => {
    const zones = layout.forces.flatMap((f, idx) => {
      if (!f.pulse) return [];
      const cells = layout.cells.filter((c) => c.force === idx);
      const [dx, dz] = DIR_VEC[f.dir];
      // una boca por fila, en el borde de donde sopla
      const along = (c: { x: number; z: number }) => c.x * dx + c.z * dz;
      const lane = (c: { x: number; z: number }) => (dx ? c.z : c.x);
      const rows = [...new Set(cells.map(lane))].map((l) => {
        const row = cells.filter((c) => lane(c) === l).sort((a, b) => along(a) - along(b));
        const a = row[0];
        return { x: a.x + 0.5 - dx * 0.62, z: a.z + 0.5 - dz * 0.62, y: (a.corners[0] + a.corners[2]) / 2, len: along(row[row.length - 1]) - along(a) + 1.6 };
      });
      return [{ f, rows, yaw: Math.atan2(dx, dz), mat: steamMaterial({ color: '#ffffff', base: '#e8eff0', opacity: 0.95, speed: 2.8, grain: [4, 2] }) }];
    });
    return {
      zones,
      cone: steamCone(0.13, 0.62, 1).rotateX(Math.PI / 2),
      vent: rockGeometry(61, 4),
      rock: surfaceMaterial({ surf: surfs.basalt, scale: 1.3, mode: 'tri', tint: '#5d5046', tintMix: 1, macro: 0.4 }, q),
    };
  }, [layout, surfs, q]);
  useFrame((_, dt) => {
    const t = getTime();
    for (const z of built.zones) {
      const k = pulseK(z.f.pulse, t);
      const p = z.f.pulse!;
      const left = p.period - (((t + p.phase) % p.period) + p.period) % p.period;
      // antes de soltar el chorro asoma un hilito de vapor
      z.mat.uniforms.uK.value = Math.max(k, left < 0.6 ? 0.35 * (1 - left / 0.6) : 0.07);
      z.mat.uniforms.uT.value += dt;
    }
  });
  const shadows = q.shadowMap > 0;
  return built.zones.map((z, i) => (
    <group key={i}>
      {z.rows.map((r, n) => (
        <group key={n} position={[r.x, r.y, r.z]} rotation-y={z.yaw}>
          <mesh geometry={built.vent} material={built.rock} position={[0, -0.02, -0.12]} scale={[0.36, 0.5, 0.3]} rotation-y={n * 1.9} castShadow={shadows} receiveShadow={shadows} />
          <mesh position={[0, 0.26, 0.14]}>
            <circleGeometry args={[0.1, 14]} />
            <meshBasicMaterial color="#060403" />
          </mesh>
          <mesh geometry={built.cone} material={z.mat} position={[0, 0.28, 0.12]} scale={[1, 1, r.len]} renderOrder={6} />
        </group>
      ))}
    </group>
  ));
}
