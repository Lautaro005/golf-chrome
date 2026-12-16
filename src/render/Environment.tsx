// Cielo, luces, niebla y escenografía de cada tema (todo procedural).

import { Environment as DreiEnv, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTex } from './assets';
import { Bushes } from './scenery/Bosque';
import { TreeGrove, WindClock, type Placement } from './scenery/parts';
import type { ThemePalette } from './theme';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function SkyDome({ theme }: { theme: ThemePalette }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(theme.sky[0]) },
          mid: { value: new THREE.Color(theme.sky[1]) },
          bot: { value: new THREE.Color(theme.sky[2]) },
        },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP;
          void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.65, h)) : mix(mid, bot, smoothstep(0.0, 0.35, -h));
          gl_FragColor = vec4(c, 1.0); }`,
      }),
    [theme],
  );
  return (
    <mesh material={mat} renderOrder={-10}>
      <sphereGeometry args={[400, 32, 16]} />
    </mesh>
  );
}

export function Lights({ theme, center, size, shadows }: { theme: ThemePalette; center: [number, number, number]; size: number; shadows: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const half = size * 0.7 + 6;
  return (
    <>
      <hemisphereLight args={[theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity]} />
      <ambientLight intensity={theme.ambient} />
      <primitive object={target} position={center} />
      <directionalLight
        ref={light}
        color={theme.sun.color}
        intensity={theme.sun.intensity}
        position={[center[0] + 18, center[1] + 30, center[2] + 12]}
        target={target}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={1}
        shadow-camera-far={120}
      />
    </>
  );
}

/** Mapa de entorno local (sin descargar HDRs) para reflejos de las pelotas metálicas. */
export function ReflectionEnv({ theme }: { theme: ThemePalette }) {
  return (
    <DreiEnv resolution={128} frames={1}>
      <color attach="background" args={[theme.sky[1]]} />
      <Lightformer intensity={2.5} position={[0, 5, -9]} scale={[10, 3, 1]} color={theme.sky[2]} />
      <Lightformer intensity={1.5} position={[-6, 2, 4]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} color={theme.sky[0]} />
      <Lightformer intensity={3} position={[4, 7, 4]} rotation-x={Math.PI / 2} scale={[4, 4, 1]} color="#ffffff" />
      <Lightformer intensity={1} position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} color={theme.hemi.ground} />
    </DreiEnv>
  );
}

// ------------------------------------------------------------------ Valle
/** Islas flotantes: pasto arriba, roca real abajo; los árboles se dibujan aparte, instanciados. */
function FloatingIsland({ position, size, rock }: { position: [number, number, number]; size: number; rock: THREE.Material }) {
  return (
    <group position={position}>
      <mesh position-y={-0.25} receiveShadow>
        <cylinderGeometry args={[size, size * 0.9, 0.5, 12]} />
        <meshStandardMaterial color="#5fbf55" roughness={1} />
      </mesh>
      <mesh position-y={-0.5 - size * 0.7} material={rock}>
        <coneGeometry args={[size * 0.9, size * 1.4, 12, 3]} />
      </mesh>
    </group>
  );
}

function Cloud({ position, scale }: { position: [number, number, number]; scale: number }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.92 }), []);
  return (
    <group position={position} scale={scale}>
      {[[0, 0, 0, 1.2], [1.2, -0.2, 0.2, 0.9], [-1.1, -0.25, -0.1, 0.85], [0.4, 0.5, 0.1, 0.8], [-0.4, 0.35, 0.4, 0.7]].map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]} material={mat}>
          <sphereGeometry args={[s, 12, 10]} />
        </mesh>
      ))}
    </group>
  );
}

let cloudTex: THREE.CanvasTexture | null = null;
/** Mar de nubes visto desde arriba: puntitos esponjosos blancos sobre celeste. */
function cloudSeaTexture(): THREE.CanvasTexture {
  if (cloudTex) return cloudTex;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8fc4f5';
  g.fillRect(0, 0, 512, 512);
  const r = rng(4242);
  for (let i = 0; i < 260; i++) {
    const x = r() * 512;
    const y = r() * 512;
    const rad = 14 + r() * 46;
    for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
      const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      grd.addColorStop(0, `rgba(255,255,255,${0.55 + r() * 0.3})`);
      grd.addColorStop(0.6, 'rgba(240,248,255,0.35)');
      grd.addColorStop(1, 'rgba(230,243,255,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
      g.fill();
    }
  }
  cloudTex = new THREE.CanvasTexture(c);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
  cloudTex.repeat.set(9, 9);
  cloudTex.anisotropy = 4;
  return cloudTex;
}

export function ValleScenery({ center, size, seed = 1, high = true }: { center: [number, number, number]; size: number; seed?: number; high?: boolean }) {
  const rockTex = useTex('rockFace', 1);
  const rock = useMemo(() => {
    const t = rockTex.map.clone();
    t.repeat.set(3, 2);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, color: '#c9a88a', roughness: 1 });
  }, [rockTex]);
  const items = useMemo(() => {
    const r = rng(seed * 31 + 7);
    const islands: { p: [number, number, number]; s: number }[] = [];
    const clouds: { p: [number, number, number]; s: number }[] = [];
    const leafy: Placement[] = [];
    const pines: Placement[] = [];
    const bushes: Placement[] = [];
    const R = size * 0.75 + 10;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.5;
      const d = R + r() * 18;
      const isl = { p: [center[0] + Math.cos(a) * d, center[1] - 3 + r() * 8, center[2] + Math.sin(a) * d] as [number, number, number], s: 2 + r() * 3 };
      islands.push(isl);
      const trees = Math.floor(1 + r() * 3);
      for (let k = 0; k < trees; k++) {
        const ta = r() * Math.PI * 2;
        const td = r() * isl.s * 0.55;
        const pl: Placement = { x: isl.p[0] + Math.cos(ta) * td, y: isl.p[1], z: isl.p[2] + Math.sin(ta) * td, s: 0.35 + r() * 0.3, rot: r() * 6.28, tint: 0.85 + r() * 0.25 };
        if (r() < 0.6) leafy.push(pl);
        else pines.push({ ...pl, s: pl.s * 0.75 });
      }
      for (let k = 0; k < 3; k++) {
        const ta = r() * Math.PI * 2;
        const td = isl.s * (0.3 + r() * 0.55);
        bushes.push({ x: isl.p[0] + Math.cos(ta) * td, y: isl.p[1], z: isl.p[2] + Math.sin(ta) * td, s: 0.5 + r() * 0.4, rot: r() * 6.28, tint: 0.9 + r() * 0.2 });
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2;
      const d = R * 0.6 + r() * 70;
      clouds.push({ p: [center[0] + Math.cos(a) * d, center[1] - 10 + r() * 22, center[2] + Math.sin(a) * d], s: 1.5 + r() * 3 });
    }
    return { islands, clouds, leafy, pines, bushes };
  }, [center, size, seed]);
  const cloudSea = useRef<THREE.Mesh>(null);
  return (
    <group>
      <WindClock />
      {items.islands.map((it, i) => (
        <FloatingIsland key={i} position={it.p} size={it.s} rock={rock} />
      ))}
      <TreeGrove kind="leafy" items={items.leafy} bark="barkBrown" leafColor="#a6dc62" shadows={high} />
      <TreeGrove kind="pine" items={items.pines} bark="pineBark" leafColor="#e4f7cf" shadows={high} />
      <Bushes items={items.bushes} color="#93d25e" />
      {items.clouds.map((c, i) => (
        <Cloud key={i} position={c.p} scale={c.s} />
      ))}
      <mesh ref={cloudSea} rotation-x={-Math.PI / 2} position={[center[0], center[1] - 22, center[2]]}>
        <circleGeometry args={[300, 48]} />
        <meshBasicMaterial map={cloudSeaTexture()} color="#ffffff" />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------------ Órbita
function Stars({ count = 2200 }: { count?: number }) {
  const geo = useMemo(() => {
    const r = rng(99);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = r() * 2 - 1;
      const a = r() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const d = 250 + r() * 100;
      pos.set([Math.cos(a) * s * d, u * d, Math.sin(a) * s * d], i * 3);
      const c = new THREE.Color().setHSL(0.55 + r() * 0.3, 0.6, 0.75 + r() * 0.25);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, [count]);
  return (
    <points geometry={geo}>
      <pointsMaterial size={1.4} sizeAttenuation vertexColors fog={false} transparent opacity={0.95} depthWrite={false} />
    </points>
  );
}

function Planet({ position, radius, colors }: { position: [number, number, number]; radius: number; colors: [string, string] }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, colors[0]);
    grd.addColorStop(1, colors[1]);
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 128);
    const r = rng(radius * 10);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.08})`;
      g.fillRect(0, r() * 128, 256, 2 + r() * 8);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [colors, radius]);
  const ring = useRef<THREE.Mesh>(null);
  return (
    <group position={position} rotation={[0.35, 0.2, 0.25]}>
      <mesh>
        <sphereGeometry args={[radius, 48, 32]} />
        <meshStandardMaterial map={tex} roughness={0.9} emissive={colors[1]} emissiveIntensity={0.15} fog={false} />
      </mesh>
      <mesh ref={ring} rotation-x={Math.PI / 2.2}>
        <ringGeometry args={[radius * 1.35, radius * 2.0, 64]} />
        <meshBasicMaterial color={colors[0]} transparent opacity={0.35} side={THREE.DoubleSide} fog={false} />
      </mesh>
    </group>
  );
}

function Asteroids({ center, size }: { center: [number, number, number]; size: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => {
    const r = rng(77);
    const R = size * 0.75 + 10;
    return Array.from({ length: 36 }, () => {
      const a = r() * Math.PI * 2;
      const d = R + r() * 50;
      return {
        p: new THREE.Vector3(center[0] + Math.cos(a) * d, center[1] - 12 + r() * 30, center[2] + Math.sin(a) * d),
        s: 0.4 + r() * 2.4,
        rot: new THREE.Euler(r() * 3, r() * 3, r() * 3),
        spin: (r() - 0.5) * 0.4,
      };
    });
  }, [center, size]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    data.forEach((d, i) => {
      d.rot.y += d.spin * dt;
      d.rot.x += d.spin * 0.5 * dt;
      o.position.copy(d.p);
      o.rotation.copy(d.rot);
      o.scale.setScalar(d.s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, data.length]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#4a4470" roughness={0.95} flatShading emissive="#2a1a5a" emissiveIntensity={0.3} />
    </instancedMesh>
  );
}

function Nebula({ center }: { center: [number, number, number] }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  const blobs = useMemo(() => {
    const r = rng(5);
    const cols = ['#ff3df0', '#3dd6ff', '#7b5cff', '#ff7a3d'];
    return Array.from({ length: 10 }, (_, i) => ({
      p: [center[0] + (r() - 0.5) * 500, center[1] + 40 + r() * 140, center[2] - 200 - r() * 120] as [number, number, number],
      s: 80 + r() * 120,
      c: cols[i % cols.length],
    }));
  }, [center]);
  return (
    <>
      {blobs.map((b, i) => (
        <sprite key={i} position={b.p} scale={[b.s, b.s, 1]}>
          <spriteMaterial map={tex} color={b.c} transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
        </sprite>
      ))}
    </>
  );
}

export function OrbitaScenery({ center, size }: { center: [number, number, number]; size: number }) {
  return (
    <group>
      <Stars />
      <Nebula center={center} />
      <Planet position={[center[0] - 120, center[1] + 30, center[2] - 160]} radius={38} colors={['#ff8fd8', '#5a2bd1']} />
      <Planet position={[center[0] + 150, center[1] + 70, center[2] + 60]} radius={14} colors={['#7ff6ff', '#1f5bd1']} />
      <Asteroids center={center} size={size} />
    </group>
  );
}
