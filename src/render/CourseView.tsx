// Dibuja un hoyo completo a partir de HoleLayout + HoleGeometry. Los obstáculos móviles se
// posicionan cada frame con `getTime()` (tiempo de simulación interpolado del host).

import { useFrame } from './active';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID } from '../game/constants';
import type { HoleGeometry, MeshData } from '../game/levels/geometry';
import { sliderPos, spinnerAngle, SPINNER_DIMS, type Cell, type HoleLayout, type Surface } from '../game/levels/layout';
import { useSurfs, type Surf, type SurfName } from './assets';
import { buildCourseMask } from './courseMask';
import { Cup } from './Cup';
import { Mushrooms } from './mushroom';
import { cellDecalGeometry, dirTurns, railsGeometry, rockGeometry, rockSkirt, toGeometry } from './meshUtils';
import type { Quality } from './quality';
import { barrelCactusGeometry, cactusTexture } from './scenery/flora';
import { mergeGeos } from './scenery/util';
import { surfaceMaterial, type SurfaceOptions } from './surface';
import {
  arrowsTexture, chevronTexture, glowEdgesTexture, glowStripeTexture, hazardTexture,
  ringTexture, swirlTexture,
} from './textures';
import { courseSurfs, type SurfaceLook, type ThemePalette } from './theme';
import { shellMaterial, TurfFringe, TurfShells } from './turf';
import { lavaMaterial } from './lava';
import { Obstacles } from './Obstacles';
import { waterMaterial } from './water';

interface Props {
  layout: HoleLayout;
  geo: HoleGeometry;
  theme: ThemePalette;
  getTime: () => number;
  q: Quality;
  seed?: number;
  /** Número que se dibuja en la bandera. */
  holeNumber?: number;
}

export type Surfs = Record<SurfName, Surf>;

/** Nieve sobre lo que mira hacia arriba, en los mapas de montaña. */
const SNOW_TOP: SurfaceOptions['snow'] = { up: [0.45, 0.75] };

function look(l: SurfaceLook, surfs: Surfs, extra: Partial<SurfaceOptions> = {}): SurfaceOptions {
  return {
    surf: surfs[l.surf], scale: l.scale, tint: l.tint, tintMix: l.tintMix, rough: l.rough, bump: l.bump,
    metal: l.metal, turn: l.turn, contrast: l.contrast, macro: l.macro, emissive: l.emissive, emissiveIntensity: l.emissiveIntensity, ...extra,
  };
}

/** Copia de una malla con los vértices que estaban en `from` bajados a `to`. */
function stretchDown(m: MeshData, from: number, to: number): MeshData {
  const positions = m.positions.slice();
  for (let i = 1; i < positions.length; i += 3) if (Math.abs(positions[i] - from) < 1e-4) positions[i] = to;
  return { ...m, positions };
}

const MOWN = new Set<Surface>(['grass', 'cup', 'tee', 'boost', 'jump', 'portal', 'force']);
/** Dónde crece el pasto 3D (no encima de las flechas y los trampolines). */
const BLADES: Surface[] = ['grass', 'cup', 'tee'];

export function CourseView({ layout, geo, theme, getTime, q, seed = 1, holeNumber }: Props) {
  const names = useMemo(() => [...courseSurfs(theme), ...(theme.style === 'natural' ? (['planks', 'bark', 'greyCliff'] as SurfName[]) : [])], [theme]);
  const surfs = useSurfs(names, q) as Surfs;
  const shadows = q.shadowMap > 0;
  const mask = useMemo(() => buildCourseMask(layout), [layout]);
  const built = useMemo(() => {
    const neon = theme.style === 'neon';
    const glow = (kind: 'edges' | 'stripe') => (neon ? { emissiveMap: kind === 'edges' ? glowEdgesTexture() : glowStripeTexture() } : {});
    const tops = (Object.entries(geo.tops) as [Surface, MeshData][]).map(([surface, mesh]) => {
      const l = theme.surfaces[surface];
      const material = surfaceMaterial(
        look(l, surfs, {
          mask,
          mow: !neon && MOWN.has(surface) && l.surf === 'turf' ? (surface === 'tee' ? 0.5 : 1) : 0,
          cup: surface === 'cup' ? { x: layout.cup.x, z: layout.cup.z } : undefined,
          ...(surface === 'wall' || surface === 'tee' ? glow('edges') : {}),
          ...(theme.alpine && surface === 'wall' ? { snow: SNOW_TOP } : {}),
        }),
        q,
      );
      return { surface, geometry: toGeometry(mesh), material };
    });
    const ground = theme.groundDepth ? layout.minY - theme.groundDepth : null;
    const side = (m: MeshData, l: SurfaceLook, extra: Partial<SurfaceOptions> = {}) =>
      m.indices.length ? { geometry: toGeometry(m), material: surfaceMaterial(look(l, surfs, { mode: 'tri', ...glow('stripe'), ...extra }), q) } : null;
    const cliffs = side(geo.cliffs, theme.cliff);
    const wallSides = side(ground === null ? geo.wallSides : stretchDown(geo.wallSides, geo.bottomY, ground - 0.3), theme.wallSide, theme.alpine ? { snow: SNOW_TOP } : {});
    // en los temas con suelo, los faldones bajan hasta el piso con relieve de roca: la cancha queda como una meseta
    const rock = ground === null ? null : rockSkirt(geo.skirts, layout.maxY, ground, q.cliffDetail, Math.min(0.55, theme.groundDepth! * 0.14));
    const skirts = rock
      ? { geometry: rock, material: surfaceMaterial(look(theme.skirt, surfs, { mode: 'tri', grounded: [ground! - 0.1, 1.4], ...(theme.alpine ? { snow: { up: [0.3, 0.6] as [number, number] } } : {}) }), q) }
      : side(geo.skirts, theme.skirt);
    const bottom = geo.bottom.indices.length && ground === null ? { geometry: toGeometry(geo.bottom), material: surfaceMaterial(look(theme.skirt, surfs, { emissive: undefined }), q) } : null;
    const rails = (['x', 'z'] as const).flatMap((axis) => {
      const geometry = railsGeometry(geo.rails, theme.railStyle, axis);
      if (!geometry) return [];
      const material = surfaceMaterial(
        look(theme.rail, surfs, {
          mode: axis === 'x' ? 'plankX' : 'plankZ',
          ...(theme.alpine ? { snow: { up: [0.75, 0.95] as [number, number] } } : {}),
        }),
        q,
      );
      return [{ geometry, material }];
    });
    const strips = neon ? railStrips(geo) : null;
    // agua: una lámina por celda
    const waterCells = layout.cells.filter((c) => c.kind === 'solid' && c.surface === 'water');
    const water = waterCells.length ? { geometry: cellDecalGeometry(waterCells, GRID.waterDepth + GRID.waterSurface, undefined, 0), ...(theme.lava ? lavaMaterial(surfs.lava, q, { scale: 3.6, melt: 0.62, mask }) : waterMaterial(theme, mask, q)) } : null;
    // pasto 3D: capas finas sobre las celdas de pasto
    let shells: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    if (q.turfShells && !neon)
      shells = BLADES.filter((k) => geo.tops[k]).map((k) => ({
        geometry: toGeometry(geo.tops[k]!),
        material: shellMaterial(
          surfaceMaterial(look(theme.surfaces[k], surfs, { mask, mow: k === 'tee' ? 0.5 : 1, cup: k === 'cup' ? { x: layout.cup.x, z: layout.cup.z } : undefined }), q),
          q.turfShells,
          layout.cup,
        ),
      }));
    const boosts = layout.cells.filter((c) => c.surface === 'boost');
    const jumps = layout.cells.filter((c) => c.surface === 'jump');
    const forces = layout.cells.filter((c) => c.force !== undefined);
    return { tops, parts: [cliffs, wallSides, skirts, bottom, ...rails].filter((p) => !!p), strips, water, shells, boosts, jumps, forces };
  }, [layout, geo, theme, surfs, mask, q]);

  // la memoria de video de un hoyo se libera al pasar al siguiente
  useEffect(
    () => () => {
      for (const p of [...built.tops, ...built.parts, ...built.shells]) {
        p.geometry.dispose();
        p.material.dispose();
      }
      mask.texture.dispose();
    },
    [built, mask],
  );

  return (
    <group>
      {built.tops.map((t) => (
        <mesh key={t.surface} geometry={t.geometry} material={t.material} receiveShadow={shadows} castShadow={shadows && t.surface === 'wall'} />
      ))}
      {built.parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} receiveShadow={shadows} castShadow={shadows} />
      ))}
      {built.shells.map((p, i) => (
        <TurfShells key={i} geometry={p.geometry} material={p.material} layers={q.turfShells} shadows={shadows} />
      ))}
      {q.fringe && theme.style === 'natural' && <TurfFringe layout={layout} q={q} seed={seed} color={theme.alpine ? '#c8d8b0' : undefined} />}
      {built.strips && <NeonStrips geometry={built.strips} theme={theme} />}
      <RailPosts points={geo.railPosts} theme={theme} surfs={surfs} q={q} />
      {built.water && <Water geometry={built.water.geometry} material={built.water.material} time={built.water.time} />}
      <Cup layout={layout} theme={theme} holeNumber={holeNumber} shadows={shadows} />
      <Bumpers layout={layout} theme={theme} surfs={surfs} q={q} />
      <Posts layout={layout} theme={theme} surfs={surfs} q={q} />
      {built.boosts.length > 0 && <BoostPads cells={built.boosts} theme={theme} />}
      {built.jumps.length > 0 && <JumpPads cells={built.jumps} theme={theme} />}
      {built.forces.length > 0 && <ForceZones cells={built.forces} layout={layout} theme={theme} />}
      <Portals layout={layout} theme={theme} />
      <Spinners layout={layout} theme={theme} getTime={getTime} surfs={surfs} q={q} />
      <Sliders layout={layout} theme={theme} getTime={getTime} surfs={surfs} q={q} />
      <Obstacles layout={layout} theme={theme} getTime={getTime} surfs={surfs} q={q} />
    </group>
  );
}

function Water({ geometry, material, time }: { geometry: THREE.BufferGeometry; material: THREE.Material; time: { value: number } }) {
  useFrame((_, dt) => {
    time.value += Math.min(dt, 0.1);
  });
  return <mesh geometry={geometry} material={material} renderOrder={2} receiveShadow />;
}

/** Tira de luz sobre las barandas metálicas (Órbita). */
function railStrips(geo: HoleGeometry): THREE.BufferGeometry | null {
  if (!geo.rails.length) return null;
  const boxes = geo.rails.map((r) => {
    const len = Math.hypot(r.bx - r.ax, r.by - r.ay, r.bz - r.az);
    const g = new THREE.BoxGeometry(0.045, 0.03, len);
    const a = new THREE.Vector3(r.ax + r.nx * GRID.railT * 0.5, r.ay + GRID.railH, r.az + r.nz * GRID.railT * 0.5);
    const b = new THREE.Vector3(r.bx + r.nx * GRID.railT * 0.5, r.by + GRID.railH, r.bz + r.nz * GRID.railT * 0.5);
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0));
    m.setPosition(a.add(b).multiplyScalar(0.5));
    return g.applyMatrix4(m);
  });
  return mergeGeos(boxes);
}

function NeonStrips({ geometry, theme }: { geometry: THREE.BufferGeometry; theme: ThemePalette }) {
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#05262b" emissive={theme.boost} emissiveIntensity={2.2} />
    </mesh>
  );
}

function RailPosts({ points, theme, surfs, q }: { points: [number, number, number][]; theme: ThemePalette; surfs: Surfs; q: Quality }) {
  const mesh = useMemo(() => {
    const seen = new Set<string>();
    const uniq = points.filter((p) => {
      const k = p.map((v) => v.toFixed(2)).join(',');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (!uniq.length) return null;
    const H = GRID.railH + 0.12;
    const round = theme.railStyle !== 'plank';
    const body = round ? new THREE.CylinderGeometry(0.125, 0.14, H, 12) : new THREE.BoxGeometry(0.23, H, 0.23);
    // remate: punta achatada para el poste de madera, tapa redonda para el resto
    const cap = round ? new THREE.SphereGeometry(0.125, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1) : new THREE.ConeGeometry(0.19, 0.07, 4).rotateY(Math.PI / 4);
    cap.translate(0, H / 2 + (round ? 0 : 0.035), 0);
    const geometry = mergeGeos([body, cap]);
    const material =
      theme.style === 'neon'
        ? new THREE.MeshStandardMaterial({ color: '#5c6796', roughness: 0.3, metalness: 0.9, emissive: theme.railPost, emissiveIntensity: 0.35 })
        : surfaceMaterial(
            { surf: surfs[theme.railStyle === 'log' ? 'bark' : theme.rail.surf], scale: 1.1, mode: 'tri', tint: theme.railPost, tintMix: 0.75, macro: 0.5, ...(theme.alpine ? { snow: SNOW_TOP } : {}) },
            q,
          );
    const m = new THREE.InstancedMesh(geometry, material, uniq.length);
    const o = new THREE.Object3D();
    uniq.forEach((p, i) => {
      o.position.set(p[0], p[1] + H / 2 - 0.05, p[2]);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.castShadow = m.receiveShadow = q.shadowMap > 0;
    m.frustumCulled = false;
    return m;
  }, [points, theme, surfs, q]);
  return mesh ? <primitive object={mesh} /> : null;
}

/** Topes que rebotan: hongos, cactus bola o rocas nevadas según el mapa. */
function Bumpers({ layout, theme, surfs, q }: { layout: HoleLayout; theme: ThemePalette; surfs: Surfs; q: Quality }) {
  if (!layout.bumpers.length) return null;
  if (theme.bumperStyle === 'mushroom') return <Mushrooms layout={layout} theme={theme} q={q} />;
  return theme.bumperStyle === 'rock' ? <RockBumpers layout={layout} theme={theme} surfs={surfs} q={q} /> : <CactusBumpers layout={layout} theme={theme} q={q} />;
}

/** Roca volcánica con grietas al rojo (los topes que rebotan en el volcán). */
export function hotRock(surfs: Surfs, q: Quality, glow = 1, space: 'world' | 'object' = 'world'): THREE.MeshStandardMaterial {
  const m = surfaceMaterial({ surf: surfs.basalt, scale: 1.7, mode: 'tri', space, tint: '#5a4b42', tintMix: 1, macro: 0.4, emissive: '#ff5a14', emissiveIntensity: glow }, q);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `{
        // grietas: donde dos capas de ruido se cruzan
        vec3 cp = vSP * 1.9;
        float a = abs(sFbm(cp.xz + cp.y * .7) - .5), b = abs(sFbm(cp.zy * 1.1 + cp.x * .6 + 5.) - .5);
        float crack = smoothstep(.045, .0, min(a, b)) * smoothstep(.2, .75, sNoise(cp.xy * .8 + cp.z) + .25);
        totalEmissiveRadiance *= crack * 2.6;
        diffuseColor.rgb *= 1. - crack * .7;
      }`,
    );
  };
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `hot|${key}`;
  return m;
}

function RockBumpers({ layout, theme, surfs, q }: { layout: HoleLayout; theme: ThemePalette; surfs: Surfs; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const rock = useMemo(
    () => ({
      geos: [1, 2, 3].map((k) => rockGeometry(k, q.cliffDetail > 1 ? 12 : 6)),
      mat: theme.lava
        ? hotRock(surfs, q)
        : surfaceMaterial({ surf: surfs.greyCliff, scale: 1.8, mode: 'tri', tint: '#7f8790', tintMix: 0.7, macro: 0.4, snow: { up: [0.35, 0.6] } }, q),
    }),
    [surfs, theme, q],
  );
  return (
    <>
      {layout.bumpers.map((b, i) => (
        <mesh
          key={i} geometry={rock.geos[i % 3]} material={rock.mat} rotation-y={i * 1.7}
          position={[b.x, b.y + b.r * 0.19, b.z]} scale={[b.r * 1.12, b.r * 0.95, b.r * 1.05]} castShadow={shadows} receiveShadow={shadows}
        />
      ))}
    </>
  );
}

function CactusBumpers({ layout, theme, q }: { layout: HoleLayout; theme: ThemePalette; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const built = useMemo(() => {
    // flor: pétalos en dos vueltas con el centro más oscuro
    const petals: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 14; i++) {
      const g = new THREE.SphereGeometry(1, 8, 6);
      const inner = i % 2;
      g.scale(0.035, 0.012, 0.075 - inner * 0.018);
      g.translate(0, 0, 0.065 - inner * 0.02);
      g.rotateX(-0.55 - inner * 0.4);
      g.rotateY((i / 14) * Math.PI * 2);
      petals.push(g);
    }
    return {
      body: barrelCactusGeometry(),
      flower: mergeGeos(petals),
      skin: new THREE.MeshStandardMaterial({ map: cactusTexture(), roughness: 0.75 }),
      petal: new THREE.MeshStandardMaterial({ color: theme.bumper[1], roughness: 0.6, side: THREE.DoubleSide }),
      core: new THREE.MeshStandardMaterial({ color: '#b8641c', roughness: 0.9 }),
    };
  }, [theme]);
  return (
    <>
      {layout.bumpers.map((b, i) => (
        <group key={i} position={[b.x, b.y, b.z]} rotation-y={i * 1.3}>
          <mesh geometry={built.body} scale={[b.r, 0.55, b.r]} position-y={-0.12} material={built.skin} castShadow={shadows} receiveShadow={shadows} />
          {[0, 1, 2, 3, 4].map((k) => (
            <group key={k} position={[Math.cos(k * 1.26) * b.r * 0.27, 0.6, Math.sin(k * 1.26) * b.r * 0.27]} rotation={[Math.sin(k * 1.26) * 0.4, k, -Math.cos(k * 1.26) * 0.4]}>
              <mesh geometry={built.flower} material={built.petal} castShadow={shadows} />
              <mesh material={built.core} position-y={0.02}>
                <sphereGeometry args={[0.026, 10, 8]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

function Posts({ layout, theme, surfs, q }: { layout: HoleLayout; theme: ThemePalette; surfs: Surfs; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const mats = useMemo(() => {
    if (theme.style === 'neon') {
      const m = new THREE.MeshStandardMaterial({ color: '#5c6796', metalness: 0.9, roughness: 0.3, emissive: '#7b5cff', emissiveIntensity: 1.6, emissiveMap: glowStripeTexture() });
      return { side: m, top: m };
    }
    return {
      side: surfaceMaterial({ surf: surfs.bark, scale: 1.4, mode: 'tri', tint: '#7d6149', tintMix: 0.6, macro: 0.5, grounded: [0, 0.35] }, q),
      top: new THREE.MeshStandardMaterial({ map: logEndTexture(), roughness: 0.9 }),
    };
  }, [theme, surfs, q]);
  const snow = useMemo(() => surfaceMaterial({ surf: surfs[theme.alpine ? 'snow' : theme.rail.surf], scale: 1.5, mode: 'top' }, q), [surfs, theme, q]);
  return (
    <>
      {layout.posts.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]} rotation-y={i * 2.3}>
          <mesh position-y={0.45} material={[mats.side, mats.top, mats.top]} castShadow={shadows} receiveShadow={shadows}>
            <cylinderGeometry args={[p.r * 1.02, p.r * 1.14, 0.9, 20]} />
          </mesh>
          {theme.alpine && (
            <mesh material={snow} position-y={0.88} scale={[p.r * 1.06, 0.13, p.r * 1.06]} castShadow={shadows} receiveShadow={shadows}>
              <sphereGeometry args={[1, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
            </mesh>
          )}
        </group>
      ))}
    </>
  );
}

let logEndTex: THREE.CanvasTexture | null = null;
/** Corte de un tronco: anillos de crecimiento, rajaduras y corteza. */
function logEndTexture(): THREE.CanvasTexture {
  if (logEndTex) return logEndTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#a98459';
  g.fillRect(0, 0, 256, 256);
  for (let r = 122; r > 2; r -= 2.2 + (Math.round(r) % 5) * 0.7) {
    g.strokeStyle = Math.round(r) % 2 ? 'rgba(84,54,28,0.5)' : 'rgba(128,86,46,0.35)';
    g.lineWidth = 1.3;
    g.beginPath();
    for (let a = 0; a <= 64; a++) {
      const t = (a / 64) * Math.PI * 2;
      const w = r * (1 + Math.sin(t * 3 + 1) * 0.018 + Math.sin(t * 5 + r * 0.05) * 0.012);
      g.lineTo(130 + Math.cos(t) * w, 126 + Math.sin(t) * w);
    }
    g.stroke();
  }
  g.strokeStyle = 'rgba(40,24,12,0.75)';
  for (const [a, l] of [[0.4, 100], [2.3, 70], [4.1, 112], [5.2, 50]]) {
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(130 + Math.cos(a) * (122 - l), 126 + Math.sin(a) * (122 - l));
    g.lineTo(130 + Math.cos(a + 0.05) * 60, 126 + Math.sin(a + 0.05) * 60);
    g.lineTo(130 + Math.cos(a) * 124, 126 + Math.sin(a) * 124);
    g.stroke();
  }
  g.strokeStyle = '#3d2a1a';
  g.lineWidth = 13;
  g.beginPath();
  g.arc(128, 128, 122, 0, Math.PI * 2);
  g.stroke();
  logEndTex = new THREE.CanvasTexture(c);
  logEndTex.colorSpace = THREE.SRGBColorSpace;
  logEndTex.anisotropy = 4;
  return logEndTex;
}

function BoostPads({ cells, theme }: { cells: Cell[]; theme: ThemePalette }) {
  const geo = useMemo(() => cellDecalGeometry(cells, 0.015, (c) => dirTurns(c.boostDir!), 0.08), [cells]);
  const mat = useMemo(() => {
    const t = chevronTexture().clone();
    t.needsUpdate = true;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshBasicMaterial({ color: theme.boost, map: t, transparent: true, depthWrite: false, toneMapped: false });
  }, [theme]);
  useFrame((_, dt) => {
    if (mat.map) mat.map.offset.y -= dt * 1.4;
  });
  return <mesh geometry={geo} material={mat} renderOrder={3} />;
}

function JumpPads({ cells, theme }: { cells: Cell[]; theme: ThemePalette }) {
  const geo = useMemo(() => cellDecalGeometry(cells, 0.016, undefined, 0.02), [cells]);
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: theme.jump, map: ringTexture(), transparent: true, depthWrite: false, toneMapped: false }),
    [theme],
  );
  useFrame(({ clock }) => {
    const s = 0.75 + Math.sin(clock.elapsedTime * 6) * 0.25;
    mat.color.set(theme.jump).multiplyScalar(0.7 + s * 0.6);
  });
  return <mesh geometry={geo} material={mat} renderOrder={3} />;
}

function ForceZones({ cells, layout, theme }: { cells: Cell[]; layout: HoleLayout; theme: ThemePalette }) {
  const groups = useMemo(() => {
    const by = new Map<number, Cell[]>();
    for (const c of cells) by.set(c.force!, [...(by.get(c.force!) ?? []), c]);
    return [...by.entries()].map(([i, cs]) => {
      const f = layout.forces[i];
      const geo = cellDecalGeometry(cs, 0.014, () => dirTurns(f.dir), 0.0);
      const t = arrowsTexture().clone();
      t.needsUpdate = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const mat = new THREE.MeshBasicMaterial({ color: theme.force, map: t, transparent: true, opacity: 0.55, depthWrite: false });
      return { geo, mat, speed: f.strength / 6 };
    });
  }, [cells, layout, theme]);
  useFrame((_, dt) => {
    for (const g of groups) if (g.mat.map) g.mat.map.offset.y -= dt * g.speed;
  });
  return (
    <>
      {groups.map((g, i) => (
        <mesh key={i} geometry={g.geo} material={g.mat} renderOrder={3} />
      ))}
    </>
  );
}

function Portals({ layout, theme }: { layout: HoleLayout; theme: ThemePalette }) {
  const items = useMemo(() => {
    const list: { x: number; y: number; z: number; out: boolean }[] = [];
    const outs = new Set<string>();
    for (const p of layout.portals) {
      list.push({ ...p.from, out: false });
      const k = `${p.to.x},${p.to.z}`;
      if (!outs.has(k)) {
        outs.add(k);
        list.push({ ...p.to, out: true });
      }
    }
    return list;
  }, [layout]);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const swirl = useMemo(() => swirlTexture(), []);
  useFrame((_, dt) => {
    refs.current.forEach((m, i) => {
      if (m) m.rotation.z += dt * (items[i]?.out ? -2 : 2.6);
    });
  });
  return (
    <>
      {items.map((p, i) => {
        const col = p.out ? theme.portal[1] : theme.portal[0];
        return (
          <group key={i} position={[p.x, p.y + 0.02, p.z]}>
            <mesh ref={(m) => (refs.current[i] = m)} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[0.46, 32]} />
              <meshBasicMaterial color={col} map={swirl} transparent depthWrite={false} toneMapped={false} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
              <torusGeometry args={[0.47, 0.05, 10, 36]} />
              <meshStandardMaterial color={col} emissive={col} emissiveIntensity={1.6} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

function Spinners({ layout, theme, getTime, surfs, q }: { layout: HoleLayout; theme: ThemePalette; getTime: () => number; surfs: Surfs; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const refs = useRef<(THREE.Group | null)[]>([]);
  const mats = useMemo(() => {
    if (theme.style === 'neon')
      return {
        arm: new THREE.MeshStandardMaterial({ color: theme.spinner, emissive: theme.spinner, emissiveIntensity: 1.8 }),
        hub: new THREE.MeshStandardMaterial({ color: '#5c6796', metalness: 0.9, roughness: 0.3 }),
      };
    const wood = theme.railStyle === 'log' ? 'bark' : 'planks';
    return {
      // aspas de madera sobre un eje de hierro
      arm: surfaceMaterial({ surf: surfs[wood], scale: 1.1, mode: 'plankX', turn: wood === 'bark', space: 'object', tint: theme.spinner, tintMix: 0.6, macro: 0.5 }, q),
      hub: new THREE.MeshStandardMaterial({ color: '#80858c', metalness: 1, roughness: 0.42 }),
    };
  }, [theme, surfs, q]);
  const snow = useMemo(() => (theme.alpine ? surfaceMaterial({ surf: surfs.snow, scale: 1.5, mode: 'top', space: 'object' }, q) : null), [surfs, theme, q]);
  useFrame(() => {
    const t = getTime();
    layout.spinners.forEach((s, i) => {
      const g = refs.current[i];
      if (g) g.rotation.y = spinnerAngle(s, t);
    });
  });
  const { thickness, height, lift, hubRadius } = SPINNER_DIMS;
  return (
    <>
      {layout.spinners.map((s, i) => (
        <group key={i} position={[s.x, s.y + lift + height / 2, s.z]} ref={(g) => (refs.current[i] = g)}>
          {Array.from({ length: s.arms }, (_, k) => (
            <mesh key={k} rotation-y={(k * Math.PI) / s.arms} material={mats.arm} castShadow={shadows} receiveShadow={shadows}>
              <boxGeometry args={[s.length, height, thickness]} />
            </mesh>
          ))}
          <mesh material={mats.hub} castShadow={shadows} receiveShadow={shadows}>
            <cylinderGeometry args={[hubRadius, hubRadius * 1.06, height + 0.1, 28]} />
          </mesh>
          <mesh material={mats.hub} position-y={height / 2 + 0.05} scale={[1, 0.45, 1]} castShadow={shadows}>
            <sphereGeometry args={[hubRadius * 0.62, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          {snow && (
            <mesh material={snow} position-y={height / 2 + 0.04} scale={[hubRadius * 1.04, 0.12, hubRadius * 1.04]}>
              <sphereGeometry args={[1, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
            </mesh>
          )}
        </group>
      ))}
    </>
  );
}

function Sliders({ layout, theme, getTime, surfs, q }: { layout: HoleLayout; theme: ThemePalette; getTime: () => number; surfs: Surfs; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const refs = useRef<(THREE.Object3D | null)[]>([]);
  const mats = useMemo(() => {
    if (theme.alpine)
      // bloque de hielo: macizo, con vetas, un poco traslúcido
      return {
        body: surfaceMaterial({ surf: surfs.ice, scale: 2.4, mode: 'tri', space: 'object', tint: theme.slider, tintMix: 1, contrast: 0.4, rough: 0.28, bump: 0.6, transparent: true, opacity: 0.93, emissive: '#3f93bd', emissiveIntensity: 0.08 }, q),
        trim: surfaceMaterial({ surf: surfs.snow, scale: 2, mode: 'top', space: 'object' }, q),
      };
    if (theme.style === 'neon')
      return {
        body: new THREE.MeshStandardMaterial({ map: hazardTexture(), metalness: 0.5, roughness: 0.45, emissive: '#ffcc00', emissiveIntensity: 0.18 }),
        trim: new THREE.MeshStandardMaterial({ color: '#5c6796', metalness: 0.9, roughness: 0.35 }),
      };
    return {
      body: surfaceMaterial({ surf: surfs.planks, scale: 1.5, mode: 'tri', space: 'object', tint: theme.slider, tintMix: 0.6, macro: 0.5 }, q),
      trim: new THREE.MeshStandardMaterial({ color: '#6f737a', metalness: 1, roughness: 0.5 }),
    };
  }, [theme, surfs, q]);
  useFrame(() => {
    const t = getTime();
    layout.sliders.forEach((s, i) => {
      const m = refs.current[i];
      if (!m) return;
      const p = sliderPos(s, t);
      m.position.set(p.x, s.y + s.size[1] / 2 + 0.02, p.z);
    });
  });
  return (
    <>
      {layout.sliders.map((s, i) => (
        <group key={i} ref={(m) => (refs.current[i] = m)}>
          <mesh material={mats.body} castShadow={shadows} receiveShadow={shadows}>
            <boxGeometry args={s.size} />
          </mesh>
          {theme.alpine ? (
            <mesh material={mats.trim} position-y={s.size[1] / 2 + 0.025} castShadow={shadows} receiveShadow={shadows}>
              <boxGeometry args={[s.size[0] * 0.97, 0.06, s.size[2] * 0.97]} />
            </mesh>
          ) : (
            // flejes de metal arriba y abajo
            [-0.36, 0.36].map((k) => (
              <mesh key={k} material={mats.trim} position-y={s.size[1] * k} castShadow={shadows} receiveShadow={shadows}>
                <boxGeometry args={[s.size[0] + 0.03, s.size[1] * 0.12, s.size[2] + 0.03]} />
              </mesh>
            ))
          )}
        </group>
      ))}
    </>
  );
}
