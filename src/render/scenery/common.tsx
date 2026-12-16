// Piezas comunes de los escenarios con suelo: piso texturado, partículas flotantes y haces de luz.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTex, type TexName } from '../assets';
import { rng } from './util';

/**
 * Suelo grande con textura real. `relief(x, z)` (opcional) levanta los vértices: dunas, lomas.
 * El centro (alrededor de la cancha) queda plano.
 */
export function Ground({ tex, scale, y, center, radius = 260, color = '#ffffff', relief, segments = 96, roughness = 1 }: {
  tex: TexName;
  scale: number;
  y: number;
  center: [number, number];
  radius?: number;
  color?: string;
  relief?: (x: number, z: number) => number;
  segments?: number;
  roughness?: number;
}) {
  const t = useTex(tex, 1);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(radius * 2, radius * 2, segments, segments);
    g.rotateX(-Math.PI / 2);
    g.translate(center[0], 0, center[1]);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      if (relief) pos.setY(i, relief(x, z));
      uv.setXY(i, x / scale, z / scale);
    }
    g.computeVertexNormals();
    return g;
  }, [radius, segments, center, scale, relief]);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, color, roughness }),
    [t, color, roughness],
  );
  return <mesh geometry={geometry} material={material} position-y={y} receiveShadow />;
}

let dotTex: THREE.CanvasTexture | null = null;
function softDot(): THREE.CanvasTexture {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c);
  return dotTex;
}

/** Partículas que flotan y titilan (polen, luciérnagas, arena). */
export function Motes({ center, spread, height, count, color, size, speed = 1, blink = false, seed = 5 }: {
  center: [number, number, number];
  spread: number;
  height: [number, number];
  count: number;
  color: string;
  size: number;
  speed?: number;
  blink?: boolean;
  seed?: number;
}) {
  const data = useMemo(() => {
    const r = rng(seed);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      base[i * 3] = center[0] + (r() - 0.5) * spread * 2;
      base[i * 3 + 1] = center[1] + height[0] + r() * (height[1] - height[0]);
      base[i * 3 + 2] = center[2] + (r() - 0.5) * spread * 2;
      phase[i] = r() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    return { g, base, phase };
  }, [center, spread, height, count, seed]);
  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: softDot(), color, size, sizeAttenuation: true, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, vertexColors: true,
      }),
    [color, size],
  );
  const ref = useRef<THREE.Points>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed;
    const pos = data.g.getAttribute('position') as THREE.BufferAttribute;
    const col = data.g.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      const p = data.phase[i];
      pos.setXYZ(
        i,
        data.base[i * 3] + Math.sin(t * 0.3 + p) * 1.6 + t * 0.15 * Math.sin(p),
        data.base[i * 3 + 1] + Math.sin(t * 0.5 + p * 1.3) * 0.6,
        data.base[i * 3 + 2] + Math.cos(t * 0.27 + p * 0.7) * 1.6,
      );
      if (blink) {
        const k = Math.max(0, Math.sin(t * 1.7 + p * 3));
        col.setXYZ(i, k, k, k);
      }
    }
    pos.needsUpdate = true;
    if (blink) col.needsUpdate = true;
  });
  return <points ref={ref} geometry={data.g} material={material} frustumCulled={false} />;
}

let shaftTex: THREE.CanvasTexture | null = null;
function shaftTexture(): THREE.CanvasTexture {
  if (shaftTex) return shaftTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, 'rgba(255,255,255,0.9)');
  v.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)');
  h.addColorStop(0.5, 'rgba(0,0,0,1)');
  h.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = h;
  g.fillRect(0, 0, 64, 256);
  shaftTex = new THREE.CanvasTexture(c);
  return shaftTex;
}

/** Haces de sol entre los árboles: planos aditivos inclinados que respiran despacio. */
export function LightShafts({ spots, color, opacity = 0.14 }: { spots: { x: number; y: number; z: number; w: number; h: number; rot: number }[]; color: string; opacity?: number }) {
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: shaftTexture(), color, transparent: true, opacity, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true,
      }),
    [color, opacity],
  );
  useFrame(({ clock }) => {
    material.opacity = opacity * (0.75 + Math.sin(clock.elapsedTime * 0.4) * 0.25);
  });
  return (
    <group>
      {spots.map((s, i) => (
        <group key={i} position={[s.x, s.y, s.z]} rotation={[0, s.rot, 0.32]}>
          <mesh material={material} position-y={s.h / 2}>
            <planeGeometry args={[s.w, s.h]} />
          </mesh>
          <mesh material={material} position-y={s.h / 2} rotation-y={Math.PI / 2}>
            <planeGeometry args={[s.w, s.h]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
