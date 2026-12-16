// Dibuja un hoyo completo a partir de HoleLayout + HoleGeometry. Los obstáculos móviles se
// posicionan cada frame con `getTime()` (tiempo de simulación interpolado del host).

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID } from '../game/constants';
import type { HoleGeometry, MeshData } from '../game/levels/geometry';
import { sliderPos, spinnerAngle, SPINNER_DIMS, type Cell, type HoleLayout, type Surface } from '../game/levels/layout';
import { cellDecalGeometry, dirTurns, railsGeometry, toGeometry } from './meshUtils';
import {
  arrowsTexture, chevronTexture, glowEdgesTexture, glowStripeTexture, hazardTexture, plankTexture,
  ringTexture, stripesTexture, surfaceTexture, swirlTexture, waterTexture,
} from './textures';
import type { TexName } from './assets';
import { useTexSet } from './assets';
import { Cup, cupCutout } from './Cup';
import { barrelCactusGeometry, cactusTexture } from './scenery/flora';
import { worldUv } from './scenery/util';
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

function lookMaterial(look: SurfaceLook, theme: ThemePalette, opts: { vertexColors?: boolean; glow?: 'edges' | 'stripe'; img?: TexPair } = {}) {
  const map = opts.img ? opts.img.map : surfaceTexture(look.tex);
  const m = new THREE.MeshStandardMaterial({
    ...(map ? { map } : {}),
    ...(opts.img?.normalMap ? { normalMap: opts.img.normalMap, normalScale: new THREE.Vector2(0.9, 0.9) } : {}),
    color: opts.vertexColors ? '#ffffff' : look.color,
    vertexColors: !!opts.vertexColors,
    roughness: look.roughness,
    metalness: look.metalness,
  });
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
      const img = imgs[surface];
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
      <Bumpers layout={layout} theme={theme} shadows={shadows} />
      <Posts layout={layout} theme={theme} shadows={shadows} />
      {built.boosts.length > 0 && <BoostPads cells={built.boosts} theme={theme} />}
      {built.jumps.length > 0 && <JumpPads cells={built.jumps} theme={theme} />}
      {built.forces.length > 0 && <ForceZones cells={built.forces} layout={layout} theme={theme} />}
      <Portals layout={layout} theme={theme} />
      <Spinners layout={layout} theme={theme} getTime={getTime} shadows={shadows} />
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

function Bumpers({ layout, theme, shadows }: { layout: HoleLayout; theme: ThemePalette; shadows: boolean }) {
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
          {theme.bumperStyle === 'mushroom' ? (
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

function Posts({ layout, theme, shadows }: { layout: HoleLayout; theme: ThemePalette; shadows: boolean }) {
  const mat = useMemo(
    () => (theme.style === 'natural'
      ? new THREE.MeshStandardMaterial({ color: '#8a5a33', map: plankTexture(), roughness: 0.9 })
      : new THREE.MeshStandardMaterial({ color: '#3b4270', metalness: 0.7, roughness: 0.3, emissive: '#7b5cff', emissiveIntensity: 0.4, emissiveMap: glowStripeTexture() })),
    [theme],
  );
  return (
    <>
      {layout.posts.map((p, i) => (
        <mesh key={i} position={[p.x, p.y + 0.45, p.z]} material={mat} castShadow={shadows}>
          <cylinderGeometry args={[p.r, p.r * 1.1, 0.9, 14]} />
        </mesh>
      ))}
    </>
  );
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

function Spinners({ layout, theme, getTime, shadows }: { layout: HoleLayout; theme: ThemePalette; getTime: () => number; shadows: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const mats = useMemo(() => {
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
  }, [theme]);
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
        </group>
      ))}
    </>
  );
}

function Sliders({ layout, theme, getTime, shadows }: { layout: HoleLayout; theme: ThemePalette; getTime: () => number; shadows: boolean }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const mat = useMemo(
    () => (theme.style === 'natural'
      ? new THREE.MeshStandardMaterial({ color: theme.slider, map: plankTexture(), roughness: 0.85 })
      : new THREE.MeshStandardMaterial({ map: hazardTexture(), metalness: 0.4, roughness: 0.4, emissive: '#ffcc00', emissiveIntensity: 0.25 })),
    [theme],
  );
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
        <mesh key={i} ref={(m) => (refs.current[i] = m)} material={mat} castShadow={shadows} receiveShadow={shadows}>
          <boxGeometry args={s.size} />
        </mesh>
      ))}
    </>
  );
}
