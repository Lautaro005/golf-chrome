// Hoyo y bandera: el pasto se "recorta" con un shader (no hay agujero en la malla), adentro
// hay una copa de verdad (borde de tierra, vaso blanco, fondo) y la bandera es una tela que
// flamea con el número del hoyo en las dos caras.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PHYS } from '../game/constants';
import type { HoleLayout, Vec3 } from '../game/levels/layout';
import type { ThemePalette } from './theme';

/** Profundidad visual de la copa (la pelota embocada queda apoyada en el fondo). */
export const CUP_DEPTH = 0.56;

/** Descarta los fragmentos del piso dentro del radio del hoyo. */
export function cupCutout(mat: THREE.MeshStandardMaterial, cup: Vec3) {
  const r = PHYS.cupRadius;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCup = { value: new THREE.Vector3(cup.x, cup.y, cup.z) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCupW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCupW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCupW;\nuniform vec3 uCup;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (distance(vCupW.xz, uCup.xz) < ${r.toFixed(3)}) discard;`);
  };
  mat.customProgramCacheKey = () => 'cupCut';
  return mat;
}

let linerTex: THREE.CanvasTexture | null = null;
/** Pared interior: tierra y raíces arriba, vaso blanco con sombra hacia el fondo. */
function linerTexture(): THREE.CanvasTexture {
  if (linerTex) return linerTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#3f6b2c'); // borde de pasto
  grd.addColorStop(0.04, '#4a3424');
  grd.addColorStop(0.16, '#3a291c'); // tierra
  grd.addColorStop(0.17, '#f4f4f0'); // labio del vaso
  grd.addColorStop(0.3, '#e2e2dc');
  grd.addColorStop(0.7, '#9b9b96');
  grd.addColorStop(1, '#3d3d3b');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 160; i++) {
    const y = Math.random() * 40 + 6;
    g.fillStyle = `rgba(${20 + Math.random() * 40},${15 + Math.random() * 25},${10 + Math.random() * 15},0.6)`;
    g.fillRect(Math.random() * 64, y, 1 + Math.random() * 2, 1 + Math.random() * 3);
  }
  linerTex = new THREE.CanvasTexture(c);
  linerTex.colorSpace = THREE.SRGBColorSpace;
  return linerTex;
}

function flagTexture(color: string, n: number | undefined, neon: boolean): THREE.CanvasTexture {
  const W = 256;
  const H = 160;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  // pliegues suaves de tela
  for (let x = 0; x < W; x += 2) {
    const k = Math.sin(x * 0.09) * 0.5 + Math.sin(x * 0.031 + 1) * 0.5;
    g.fillStyle = k > 0 ? `rgba(255,255,255,${k * 0.08})` : `rgba(0,0,0,${-k * 0.12})`;
    g.fillRect(x, 0, 2, H);
  }
  // dobladillo del lado del palo
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(0, 0, 10, H);
  if (n !== undefined) {
    g.fillStyle = neon ? 'rgba(5,10,30,0.9)' : '#ffffff';
    g.beginPath();
    g.arc(W * 0.54, H / 2, 54, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = neon ? color : '#1b1b1b';
    g.font = `700 ${n > 9 ? 62 : 76}px Fredoka, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), W * 0.54, H / 2 + 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function Cup({ layout, theme, holeNumber, shadows }: { layout: HoleLayout; theme: ThemePalette; holeNumber?: number; shadows: boolean }) {
  const { x, y, z } = layout.cup;
  const r = PHYS.cupRadius;
  const neon = theme.style === 'neon';
  const FW = 0.92;
  const FH = 0.6;
  const poleH = 2.35;
  const built = useMemo(() => {
    const liner = new THREE.MeshStandardMaterial({ map: linerTexture(), side: THREE.BackSide, roughness: 0.85 });
    const bottom = new THREE.MeshStandardMaterial({ color: '#2b2b29', roughness: 1 });
    const front = new THREE.MeshStandardMaterial({
      map: flagTexture(theme.flag, holeNumber, neon), side: THREE.FrontSide, roughness: 0.75,
      emissive: neon ? theme.flag : '#000000', emissiveIntensity: neon ? 0.9 : 0,
    });
    const backMap = front.map!.clone();
    backMap.wrapS = THREE.RepeatWrapping;
    backMap.repeat.x = -1;
    backMap.offset.x = 1;
    backMap.needsUpdate = true;
    const back = front.clone();
    back.map = backMap;
    back.side = THREE.BackSide;
    const cloth = new THREE.PlaneGeometry(FW, FH, 20, 8);
    cloth.translate(FW / 2, 0, 0);
    const rest = Float32Array.from(cloth.getAttribute('position').array as Float32Array);
    const pole = neon
      ? new THREE.MeshStandardMaterial({ color: '#d9fbff', emissive: theme.flag, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.3 })
      : new THREE.MeshStandardMaterial({ color: '#f7f5ee', roughness: 0.35, metalness: 0.05 });
    const band = new THREE.MeshStandardMaterial({ color: neon ? theme.flag : '#d23a2a', roughness: 0.4, emissive: neon ? theme.flag : '#000000', emissiveIntensity: neon ? 1 : 0 });
    const rim = new THREE.MeshStandardMaterial({
      color: theme.cupRing, roughness: 0.5, transparent: !neon, opacity: neon ? 1 : 0.55,
      emissive: theme.cupRing, emissiveIntensity: neon ? 1.4 : 0.05,
    });
    return { liner, bottom, front, back, cloth, rest, pole, band, rim };
  }, [theme, holeNumber, neon]);

  const cloth = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const pos = built.cloth.getAttribute('position') as THREE.BufferAttribute;
    const rest = built.rest;
    for (let i = 0; i < pos.count; i++) {
      const px = rest[i * 3];
      const py = rest[i * 3 + 1];
      const k = px / FW;
      const wave = Math.sin(px * 6.5 - t * 5.2 + py * 1.4) * 0.07 + Math.sin(px * 11 - t * 8.3) * 0.025;
      pos.setXYZ(i, px * (1 - 0.04 * k), py - k * k * 0.05 + Math.sin(px * 5 - t * 4) * 0.015 * k, wave * Math.pow(Math.max(0, k), 1.15));
    }
    pos.needsUpdate = true;
    built.cloth.computeVertexNormals();
    if (cloth.current) cloth.current.rotation.y = Math.sin(t * 0.7) * 0.25 + Math.sin(t * 0.23) * 0.15;
  });

  return (
    <group position={[x, y, z]}>
      {/* copa */}
      <mesh position-y={-CUP_DEPTH / 2 + 0.015} material={built.liner}>
        <cylinderGeometry args={[r, r, CUP_DEPTH + 0.03, 40, 1, true]} />
      </mesh>
      <mesh position-y={-CUP_DEPTH} rotation-x={-Math.PI / 2} material={built.bottom}>
        <circleGeometry args={[r, 32]} />
      </mesh>
      <mesh position-y={0.006} rotation-x={-Math.PI / 2} material={built.rim}>
        <ringGeometry args={[r, r + (neon ? 0.07 : 0.03), 48]} />
      </mesh>
      {/* palo */}
      <mesh position-y={poleH / 2 - CUP_DEPTH + 0.02} material={built.pole} castShadow={shadows}>
        <cylinderGeometry args={[0.03, 0.034, poleH, 10]} />
      </mesh>
      {!neon &&
        [0.18, 0.62, 1.06].map((h) => (
          <mesh key={h} position-y={h} material={built.band}>
            <cylinderGeometry args={[0.033, 0.033, 0.16, 10]} />
          </mesh>
        ))}
      <mesh position-y={poleH - CUP_DEPTH + 0.05} material={built.pole}>
        <sphereGeometry args={[0.05, 12, 8]} />
      </mesh>
      {/* bandera */}
      <group ref={cloth} position={[0, poleH - CUP_DEPTH - FH / 2 - 0.06, 0]}>
        <mesh geometry={built.cloth} material={built.front} castShadow={shadows} />
        <mesh geometry={built.cloth} material={built.back} />
      </group>
    </group>
  );
}
