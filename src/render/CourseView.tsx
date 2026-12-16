// Dibuja un hoyo completo a partir de HoleLayout + HoleGeometry. Los obstáculos móviles se
// posicionan cada frame con `getTime()` (tiempo de simulación interpolado del host).

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GRID } from '../game/constants';
import type { HoleGeometry, MeshData } from '../game/levels/geometry';
import { sliderPos, spinnerAngle, SPINNER_DIMS, type Cell, type HoleLayout, type Surface } from '../game/levels/layout';
import { cellDecalGeometry, dirTurns, railsGeometry, toGeometry } from './meshUtils';
import {
  arrowsTexture, chevronTexture, glowEdgesTexture, glowStripeTexture, hazardTexture, plankTexture,
  proceduralPair, ringTexture, stripesTexture, surfaceTexture, swirlTexture, waterTexture,
} from './textures';
import type { TexName } from './assets';
import { useTexSet } from './assets';
import { Cup, cupCutout } from './Cup';
import { barrelCactusGeometry, cactusTexture } from './scenery/flora';
import { desaturateMap, worldUv } from './scenery/util';
import type { SurfaceLook, ThemePalette } from './theme';

interface Props {
  layout: HoleLayout;
  geo: HoleGeometry;
  theme: ThemePalette;
  getTime: () => number;
  shadows?: boolean;
  /** Número que se dibuja en la bandera. */
  holeNumber?: number;
}

type TexPair = { map: THREE.Texture; normalMap?: THREE.Texture };

const PROC_NORMAL = { turf: 0.85, snow: 1.3, iceSheet: 0.5 } as const;

function lookMaterial(look: SurfaceLook, theme: ThemePalette, opts: { vertexColors?: boolean; glow?: 'edges' | 'stripe'; img?: TexPair } = {}) {
  const map = opts.img ? opts.img.map : surfaceTexture(look.tex);
  const ns = look.proc && !look.img ? PROC_NORMAL[look.proc] : 0.9;
  const m = new THREE.MeshStandardMaterial({
    ...(map ? { map } : {}),
    ...(opts.img?.normalMap ? { normalMap: opts.img.normalMap, normalScale: new THREE.Vector2(ns, ns) } : {}),
    color: opts.vertexColors ? '#ffffff' : look.color,
    vertexColors: !!opts.vertexColors,
    roughness: look.roughness,
    metalness: look.metalness,
  });
  if (look.desat && opts.img) desaturateMap(m, look.desat);
  if (look.emissive) {
    m.emissive = new THREE.Color(look.emissive);
    m.emissiveIntensity = look.emissiveIntensity ?? 0.5;
    if (theme.style === 'neon' && opts.glow) m.emissiveMap = opts.glow === 'edges' ? glowEdgesTexture() : glowStripeTexture();
  }
  return m;
}

/** Copia de una malla con los vértices que estaban en `from` bajados a `to`. */
function stretchDown(m: MeshData, from: number, to: number): MeshData {
  const positions = m.positions.slice();
  for (let i = 1; i < positions.length; i += 3) if (Math.abs(positions[i] - from) < 1e-4) positions[i] = to;
  return { ...m, positions };
}

/** Texturas reales que usa el tema en la cancha (se cargan con Suspense). */
function useThemeImages(theme: ThemePalette) {
  return useTexSet({
    ...Object.fromEntries((Object.keys(theme.surfaces) as Surface[]).map((k) => [k, theme.surfaces[k].img])),
    cliff: theme.cliff.img,
    wallSide: theme.wallSide.img,
    skirt: theme.skirt.img,
    rail: theme.rail.img,
  } as Record<string, TexName | undefined>);
}

export function CourseView({ layout, geo, theme, getTime, shadows = true, holeNumber }: Props) {
  const imgs = useThemeImages(theme);
  const built = useMemo(() => {
    const tops = (Object.entries(geo.tops) as [Surface, (typeof geo.tops)[Surface]][]).map(([surface, mesh]) => {
      const look = theme.surfaces[surface];
      const glow = theme.style === 'neon' && (surface === 'wall' || surface === 'tee') ? 'edges' : undefined;
      const img = imgs[surface] ?? (look.proc ? proceduralPair(look.proc) : undefined);
      const geometry = toGeometry(mesh!, look.color, look.color2);
      if (img) worldUv(geometry, look.imgScale ?? 2);
      const material = lookMaterial(look, theme, { vertexColors: true, glow, img });
      if (surface === 'cup') cupCutout(material, layout.cup);
      return { surface, geometry, material };
    });
    const side = (m: MeshData, look: SurfaceLook) => {
      if (!m.indices.length) return null;
      const g = toGeometry(m);
      if (look.img) worldUv(g, look.imgScale ?? 3);
      return g;
    };
    const cliffs = side(geo.cliffs, theme.cliff);
    const wallSides = side(geo.wallSides, theme.wallSide);
    // en los temas con suelo, los faldones bajan hasta el piso: la cancha queda como una meseta
    const ground = theme.groundDepth ? layout.minY - theme.groundDepth : null;
    const skirts = side(ground === null ? geo.skirts : stretchDown(geo.skirts, geo.bottomY, ground), theme.skirt);
    const bottom = geo.bottom.indices.length && ground === null ? toGeometry(geo.bottom) : null;
    const rails = geo.rails.length ? railsGeometry(geo.rails, theme.rail.img ? 1 / (theme.rail.imgScale ?? 1.4) : 1) : null;
    const mats = {
      cliff: lookMaterial(theme.cliff, theme, { glow: 'stripe', img: imgs.cliff }),
      wallSide: lookMaterial(theme.wallSide, theme, { glow: 'stripe', img: imgs.wallSide }),
      skirt: lookMaterial(theme.skirt, theme, { glow: 'stripe', img: imgs.skirt }),
      bottom: lookMaterial(theme.bottom, theme),
      rail: lookMaterial(theme.rail, theme, { img: imgs.rail }),
    };
    mats.rail.side = THREE.DoubleSide;
    if (theme.id === 'valle' && !imgs.cliff) {
      mats.cliff.map = stripesTexture('#ffffff', '#e2d6cc', 6);
      mats.skirt.map = stripesTexture('#ffffff', '#d9cbbf', 5);
    }
    // agua: superficie traslúcida por celda
    const waterCells = layout.cells.filter((c) => c.kind === 'solid' && c.surface === 'water');
    let water: THREE.BufferGeometry | null = null;
    if (waterCells.length) {
      const lift = GRID.waterDepth + GRID.waterSurface;
      water = cellDecalGeometry(waterCells, lift, undefined, 0);
    }
    const boosts = layout.cells.filter((c) => c.surface === 'boost');
    const jumps = layout.cells.filter((c) => c.surface === 'jump');
    const forces = layout.cells.filter((c) => c.force !== undefined);
    return { tops, cliffs, wallSides, skirts, bottom, rails, mats, water, waterCells, boosts, jumps, forces };
  }, [layout, geo, theme, imgs]);

  return (
    <group>
      {built.tops.map((t) => (
        <mesh key={t.surface} geometry={t.geometry} material={t.material} receiveShadow={shadows} castShadow={shadows && t.surface === 'wall'} />
      ))}
      {built.cliffs && <mesh geometry={built.cliffs} material={built.mats.cliff} receiveShadow={shadows} />}
      {built.wallSides && <mesh geometry={built.wallSides} material={built.mats.wallSide} castShadow={shadows} receiveShadow={shadows} />}
      {built.skirts && <mesh geometry={built.skirts} material={built.mats.skirt} receiveShadow={shadows} />}
      {built.bottom && <mesh geometry={built.bottom} material={built.mats.bottom} />}
      {built.rails && <mesh geometry={built.rails} material={built.mats.rail} castShadow={shadows} receiveShadow={shadows} />}
      <RailPosts points={geo.railPosts} theme={theme} />
      {built.water && <WaterSurface geometry={built.water} theme={theme} />}
      <Cup layout={layout} theme={theme} holeNumber={holeNumber} shadows={shadows} />
      <Bumpers layout={layout} theme={theme} shadows={shadows} rock={imgs.cliff} />
      <Posts layout={layout} theme={theme} shadows={shadows} bark={imgs.rail} />
      {built.boosts.length > 0 && <BoostPads cells={built.boosts} theme={theme} />}
      {built.jumps.length > 0 && <JumpPads cells={built.jumps} theme={theme} />}
      {built.forces.length > 0 && <ForceZones cells={built.forces} layout={layout} theme={theme} />}
      <Portals layout={layout} theme={theme} />
      <Spinners layout={layout} theme={theme} getTime={getTime} shadows={shadows} bark={imgs.rail} />
      <Sliders layout={layout} theme={theme} getTime={getTime} shadows={shadows} />
    </group>
  );
}

function RailPosts({ points, theme }: { points: [number, number, number][]; theme: ThemePalette }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const uniq = useMemo(() => {
    const seen = new Set<string>();
    return points.filter((p) => {
      const k = p.map((v) => v.toFixed(2)).join(',');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [points]);
  const mat = useMemo(() => lookMaterial(theme.railPost, theme), [theme]);
  useMemo(() => {
    requestAnimationFrame(() => {
      const m = ref.current;
      if (!m) return;
      const o = new THREE.Object3D();
      uniq.forEach((p, i) => {
        o.position.set(p[0], p[1] + GRID.railH / 2 + 0.03, p[2]);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }, [uniq]);
  if (!uniq.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, uniq.length]} material={mat} castShadow>
      <cylinderGeometry args={[0.13, 0.15, GRID.railH + 0.1, 10]} />
    </instancedMesh>
  );
}

function WaterSurface({ geometry, theme }: { geometry: THREE.BufferGeometry; theme: ThemePalette }) {
  const mat = useMemo(() => {
    const t = waterTexture().clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({
      color: theme.waterSurface.color,
      map: t,
      transparent: true,
      opacity: theme.waterSurface.opacity,
      emissive: theme.waterSurface.emissive,
      emissiveIntensity: theme.waterSurface.emissiveIntensity,
      roughness: 0.15,
      metalness: 0.1,
      depthWrite: false,
    });
  }, [theme]);
  useFrame((_, dt) => {
    if (mat.map) {
      mat.map.offset.x += dt * 0.05;
      mat.map.offset.y += dt * 0.03;
    }
  });
  return <mesh geometry={geometry} material={mat} renderOrder={2} />;
}

let mushroomTex: THREE.CanvasTexture | null = null;
/** Sombrero de hongo: rojo con lunares blancos (se mapea en la media esfera). */
function mushroomCapTexture(base: string, dot: string): THREE.CanvasTexture {
  if (mushroomTex) return mushroomTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, base);
  grd.addColorStop(1, '#7a1d14');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 128);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = r() * 256;
    const y = 10 + r() * 90;
    const rad = 5 + r() * 9;
    g.fillStyle = dot;
    for (const ox of [-256, 0, 256]) {
      g.beginPath();
      g.ellipse(x + ox, y, rad * 0.9, rad * (0.45 + y / 200), 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  mushroomTex = new THREE.CanvasTexture(c);
  mushroomTex.colorSpace = THREE.SRGBColorSpace;
  return mushroomTex;
}

/** Roca irregular: icosaedro con los vértices movidos por un ruido fijo y sombreado suave. */
function rockGeometry(seed: number): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 2);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const g = mergeVertices(base);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  const n = (x: number, y: number, z: number) => {
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 4.13) * 43758.5453;
    return h - Math.floor(h);
  };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // bultos grandes (seno) + un poco de ruido fino
    const k = 0.9 + Math.sin(v.x * 2.3 + seed) * Math.cos(v.z * 2.1 - seed) * 0.1 + (n(v.x, v.y, v.z) - 0.5) * 0.1;
    v.multiplyScalar(k);
    if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.3; // base chata, apoyada en el piso
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + pos.getZ(i)) * 0.6;
    uv[i * 2 + 1] = pos.getY(i) * 0.6;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Nieve sobre una roca: la parte de arriba de la roca (triángulos altos que miran hacia arriba), apenas inflada. */
function snowOnRock(rock: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = rock.getAttribute('position');
  const nor = rock.getAttribute('normal');
  const idx = rock.getIndex()!;
  const keep: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const ids = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    const cy = ids.reduce((acc, i) => acc + pos.getY(i), 0) / 3;
    const ny = ids.reduce((acc, i) => acc + nor.getY(i), 0) / 3;
    if (cy > 0.5 && ny > 0.35) keep.push(...ids);
  }
  const p = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    p[i * 3] = pos.getX(i) + nor.getX(i) * 0.06;
    p[i * 3 + 1] = pos.getY(i) + nor.getY(i) * 0.06;
    p[i * 3 + 2] = pos.getZ(i) + nor.getZ(i) * 0.06;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', nor.clone());
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) * 0.8;
    uv[i * 2 + 1] = pos.getZ(i) * 0.8;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(keep);
  return g;
}

/** Capa de nieve arriba de un objeto: media esfera aplastada. */
function snowCapGeometry(): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
}

function useSnowMaterial() {
  return useMemo(() => {
    const p = proceduralPair('snow');
    return new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), color: '#ffffff', roughness: 0.8 });
  }, []);
}

function Bumpers({ layout, theme, shadows, rock }: { layout: HoleLayout; theme: ThemePalette; shadows: boolean; rock?: TexPair }) {
  const snow = useSnowMaterial();
  const rockMat = useMemo(
    () => (rock ? desaturateMap(new THREE.MeshStandardMaterial({ map: rock.map, normalMap: rock.normalMap, color: '#b4bdca', roughness: 0.95 }), 0.8) : null),
    [rock],
  );
  const rocks = useMemo(() => [0, 1, 2].map((k) => rockGeometry(k + 1)), []);
  const snowTops = useMemo(() => rocks.map(snowOnRock), [rocks]);
  const mats = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({ map: stripesTexture(theme.bumper[0], theme.bumper[1], 6), roughness: 0.4 });
    const top = new THREE.MeshStandardMaterial({ color: theme.bumper[0], emissive: theme.bumper[0], emissiveIntensity: theme.style === 'neon' ? 1.5 : 0.35, roughness: 0.3 });
    const stem = new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.8 });
    const cap = new THREE.MeshStandardMaterial({ map: mushroomCapTexture(theme.bumper[0], theme.bumper[1]), roughness: 0.45, emissive: theme.bumper[0], emissiveIntensity: 0.08 });
    const gill = new THREE.MeshStandardMaterial({ color: '#d9c7a4', roughness: 1, side: THREE.DoubleSide });
    const cactus = new THREE.MeshStandardMaterial({ map: cactusTexture(), roughness: 0.7 });
    const flower = new THREE.MeshStandardMaterial({ color: theme.bumper[1], emissive: theme.bumper[1], emissiveIntensity: 0.25, roughness: 0.6 });
    return { body, top, stem, cap, gill, cactus, flower };
  }, [theme]);
  const barrel = useMemo(() => barrelCactusGeometry(), []);
  useFrame(({ clock }) => {
    mats.top.emissiveIntensity = (theme.style === 'neon' ? 1.2 : 0.25) + Math.sin(clock.elapsedTime * 4) * 0.2;
  });
  return (
    <group>
      {layout.bumpers.map((b, i) => (
        <group key={i} position={[b.x, b.y, b.z]}>
          {theme.bumperStyle === 'rock' && rockMat ? (
            <group rotation-y={i * 1.7}>
              <mesh geometry={rocks[i % 3]} material={rockMat} scale={[b.r * 1.15, b.r * 0.95, b.r * 1.05]} position-y={b.r * 0.19} castShadow={shadows} receiveShadow={shadows} />
              <mesh geometry={snowTops[i % 3]} material={snow} scale={[b.r * 1.15, b.r * 0.95, b.r * 1.05]} position-y={b.r * 0.19} receiveShadow={shadows} />
            </group>
          ) : theme.bumperStyle === 'mushroom' ? (
            <>
              <mesh position-y={0.3} material={mats.stem} castShadow={shadows}>
                <cylinderGeometry args={[b.r * 0.92, b.r, 0.6, 20]} />
              </mesh>
              <mesh position-y={0.55} scale={[1.35, 0.75, 1.35]} material={mats.cap} castShadow={shadows}>
                <sphereGeometry args={[b.r, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              </mesh>
              <mesh position-y={0.552} rotation-x={Math.PI / 2} material={mats.gill}>
                <ringGeometry args={[b.r * 0.9, b.r * 1.35, 28]} />
              </mesh>
            </>
          ) : theme.bumperStyle === 'cactus' ? (
            <>
              <mesh geometry={barrel} scale={[b.r, 0.55, b.r]} position-y={-0.12} material={mats.cactus} castShadow={shadows} />
              {[0, 1, 2, 3, 4].map((k) => (
                <mesh key={k} position={[Math.cos(k * 1.26) * b.r * 0.16, 0.66, Math.sin(k * 1.26) * b.r * 0.16]} material={mats.flower}>
                  <sphereGeometry args={[0.07, 8, 6]} />
                </mesh>
              ))}
            </>
          ) : (
            <>
              <mesh position-y={0.3} material={mats.body} castShadow={shadows}>
                <cylinderGeometry args={[b.r, b.r * 1.05, 0.6, 24]} />
              </mesh>
              <mesh position-y={0.62} material={mats.top}>
                <cylinderGeometry args={[b.r * 0.85, b.r, 0.08, 24]} />
              </mesh>
              <mesh position-y={0.32} rotation-x={Math.PI / 2} material={mats.top}>
                <torusGeometry args={[b.r + 0.02, 0.05, 8, 28]} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
}

function Posts({ layout, theme, shadows, bark }: { layout: HoleLayout; theme: ThemePalette; shadows: boolean; bark?: TexPair }) {
  const alpine = !!theme.alpine && !!bark;
  const mat = useMemo(
    () => (alpine
      ? new THREE.MeshStandardMaterial({ map: bark!.map, normalMap: bark!.normalMap, color: '#b08868', roughness: 0.95 })
      : theme.style === 'natural'
        ? new THREE.MeshStandardMaterial({ color: '#8a5a33', map: plankTexture(), roughness: 0.9 })
        : new THREE.MeshStandardMaterial({ color: '#3b4270', metalness: 0.7, roughness: 0.3, emissive: '#7b5cff', emissiveIntensity: 0.4, emissiveMap: glowStripeTexture() })),
    [theme, alpine, bark],
  );
  // tronco cortado: anillos claros arriba
  const ring = useMemo(() => new THREE.MeshStandardMaterial({ map: logEndTexture(), roughness: 0.9 }), []);
  const snow = useSnowMaterial();
  const cap = useMemo(() => snowCapGeometry(), []);
  return (
    <>
      {layout.posts.map((p, i) =>
        alpine ? (
          <group key={i} position={[p.x, p.y, p.z]} rotation-y={i * 2.3}>
            <mesh position-y={0.45} material={[mat, ring, ring]} castShadow={shadows} receiveShadow={shadows}>
              <cylinderGeometry args={[p.r * 1.05, p.r * 1.2, 0.9, 16]} />
            </mesh>
            <mesh geometry={cap} material={snow} position-y={0.88} scale={[p.r * 1.08, 0.12, p.r * 1.08]} castShadow={shadows} />
          </group>
        ) : (
          <mesh key={i} position={[p.x, p.y + 0.45, p.z]} material={mat} castShadow={shadows}>
            <cylinderGeometry args={[p.r, p.r * 1.1, 0.9, 14]} />
          </mesh>
        ),
      )}
    </>
  );
}

let logEndTex: THREE.CanvasTexture | null = null;
/** Corte de un tronco: anillos de crecimiento. */
function logEndTexture(): THREE.CanvasTexture {
  if (logEndTex) return logEndTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c99a68';
  g.fillRect(0, 0, 128, 128);
  for (let r = 60; r > 2; r -= 3 + (r % 7) * 0.4) {
    g.strokeStyle = r % 2 ? 'rgba(120,78,40,0.55)' : 'rgba(150,100,55,0.35)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.ellipse(64, 64, r, r * 0.96, 0.3, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = '#5c3b22';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(64, 64, 61, 0, Math.PI * 2);
  g.stroke();
  logEndTex = new THREE.CanvasTexture(c);
  logEndTex.colorSpace = THREE.SRGBColorSpace;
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

function Spinners({ layout, theme, getTime, shadows, bark }: { layout: HoleLayout; theme: ThemePalette; getTime: () => number; shadows: boolean; bark?: TexPair }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const mats = useMemo(() => {
    if (theme.alpine && bark) {
      // brazos de tronco descortezado sobre un eje de hierro
      const map = bark.map.clone();
      map.repeat.set(3, 0.5);
      map.needsUpdate = true;
      return {
        arm: new THREE.MeshStandardMaterial({ map, normalMap: bark.normalMap, color: '#c49a74', roughness: 0.9 }),
        hub: new THREE.MeshStandardMaterial({ color: '#4a4f57', metalness: 0.8, roughness: 0.45 }),
      };
    }
    if (theme.style === 'natural') {
      return {
        arm: new THREE.MeshStandardMaterial({ color: theme.spinner, map: plankTexture(), roughness: 0.8 }),
        hub: new THREE.MeshStandardMaterial({ color: '#d9d9d9', metalness: 0.7, roughness: 0.3 }),
      };
    }
    return {
      arm: new THREE.MeshStandardMaterial({ color: theme.spinner, emissive: theme.spinner, emissiveIntensity: 1.8, toneMapped: false }),
      hub: new THREE.MeshStandardMaterial({ color: '#2b2f52', metalness: 0.8, roughness: 0.3 }),
    };
  }, [theme, bark]);
  const snow = useSnowMaterial();
  const snowCap = useMemo(() => snowCapGeometry(), []);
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
            <mesh key={k} rotation-y={(k * Math.PI) / s.arms} material={mats.arm} castShadow={shadows}>
              <boxGeometry args={[s.length, height, thickness]} />
            </mesh>
          ))}
          <mesh material={mats.hub} castShadow={shadows}>
            <cylinderGeometry args={[hubRadius, hubRadius, height + 0.1, 16]} />
          </mesh>
          {theme.alpine && <mesh geometry={snowCap} material={snow} position-y={height / 2 + 0.04} scale={[hubRadius * 1.04, 0.1, hubRadius * 1.04]} />}
        </group>
      ))}
    </>
  );
}

function Sliders({ layout, theme, getTime, shadows }: { layout: HoleLayout; theme: ThemePalette; getTime: () => number; shadows: boolean }) {
  const refs = useRef<(THREE.Object3D | null)[]>([]);
  const mat = useMemo(() => {
    if (theme.alpine) {
      // bloque de hielo: lámina con grietas, un poco traslúcido
      const p = proceduralPair('iceSheet');
      return new THREE.MeshStandardMaterial({
        map: p.map, normalMap: p.normalMap, color: theme.slider, roughness: 0.12, metalness: 0.05,
        transparent: true, opacity: 0.9, emissive: '#5fb6e0', emissiveIntensity: 0.12,
      });
    }
    return theme.style === 'natural'
      ? new THREE.MeshStandardMaterial({ color: theme.slider, map: plankTexture(), roughness: 0.85 })
      : new THREE.MeshStandardMaterial({ map: hazardTexture(), metalness: 0.4, roughness: 0.4, emissive: '#ffcc00', emissiveIntensity: 0.25 });
  }, [theme]);
  const snow = useSnowMaterial();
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
      {layout.sliders.map((s, i) =>
        theme.alpine ? (
          <group key={i} ref={(m) => (refs.current[i] = m)}>
            <mesh material={mat} castShadow={shadows} receiveShadow={shadows}>
              <boxGeometry args={s.size} />
            </mesh>
            <mesh material={snow} position-y={s.size[1] / 2 + 0.03} castShadow={shadows}>
              <boxGeometry args={[s.size[0] * 0.96, 0.07, s.size[2] * 0.96]} />
            </mesh>
          </group>
        ) : (
          <mesh key={i} ref={(m) => (refs.current[i] = m)} material={mat} castShadow={shadows} receiveShadow={shadows}>
            <boxGeometry args={s.size} />
          </mesh>
        ),
      )}
    </>
  );
}
