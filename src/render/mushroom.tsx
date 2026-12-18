// Hongos-rebote: tallo con bulbo y anillo, láminas por debajo del sombrero y verrugas en relieve.
// El tallo es casi tan ancho como el colisionador (radio r) a la altura de la pelota, así el
// rebote coincide con lo que se ve; arriba se afina y el sombrero sobresale.

import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { HoleLayout } from '../game/levels/layout';
import type { Quality } from './quality';
import { fbm2 } from './scenery/noise';
import { mergeGeos, rng } from './scenery/util';
import type { ThemePalette } from './theme';

/** Alto del tallo y del sombrero para un hongo de radio `r`. */
const stemH = (r: number) => 0.5 + r * 0.22;
const capH = (r: number) => Math.min(0.95, 0.18 + r * 0.72);

/** Punto del sombrero (radio 1, alto 1) para t = 0 (borde) … 1 (punta). */
function capPoint(t: number): [number, number] {
  const a = t * Math.PI * 0.5;
  return [1.3 * Math.cos(a) ** 0.82, Math.sin(a) ** 1.12];
}

interface Parts {
  cap: THREE.BufferGeometry;
  warts: THREE.BufferGeometry;
  gills: THREE.BufferGeometry;
  stem: THREE.BufferGeometry;
}

function build(r: number, seed: number, detail: number): Parts {
  const rnd = rng(seed * 97 + 5);
  const SH = stemH(r);
  const CH = capH(r);
  const seg = 24 * detail;
  // deformación suave: ningún hongo es perfectamente redondo
  const wob = (a: number) => 1 + (fbm2(Math.cos(a) * 1.3 + seed * 3.7, Math.sin(a) * 1.3 + seed, 2) - 0.5) * 0.16;

  const prof: THREE.Vector2[] = [new THREE.Vector2(1.16, -0.1), new THREE.Vector2(1.24, -0.115), new THREE.Vector2(1.295, -0.07)];
  for (let i = 0; i <= 12; i++) {
    const [x, y] = capPoint(i / 12);
    prof.push(new THREE.Vector2(Math.max(0.0005, x), y));
  }
  const cap = new THREE.LatheGeometry(prof, seg);
  const bend = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const d = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      const k = 1 + (wob(a) - 1) * Math.min(1, d / 1.3);
      // el borde cae un poco más de un lado que del otro
      p.setXYZ(i, x * r * k, SH + y * CH + Math.sin(a * 2 + seed) * 0.03 * r * d, z * r * k);
    }
    g.computeVertexNormals();
    return g;
  };
  bend(cap);

  // verrugas: chatas, irregulares, más chicas hacia el borde
  const warts: THREE.BufferGeometry[] = [];
  const spots: THREE.Vector3[] = [];
  const n = Math.round(20 + r * 22);
  const m = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  for (let tries = 0; tries < n * 14 && warts.length < n; tries++) {
    const t = 0.1 + Math.sqrt(rnd()) * 0.88;
    const a = rnd() * Math.PI * 2;
    const at = (tt: number) => {
      const [x, y] = capPoint(Math.min(1, tt));
      return new THREE.Vector3(Math.cos(a) * x * r * wob(a), SH + y * CH + Math.sin(a * 2 + seed) * 0.03 * r * x, Math.sin(a) * x * r * wob(a));
    };
    const p = at(t);
    const size = (0.045 + rnd() * 0.06) * (0.65 + t * 0.6) * (0.6 + r * 0.55);
    if (spots.some((s) => s.distanceTo(p) < size * 2.3)) continue;
    spots.push(p);
    const tan = at(t + 0.03).sub(at(t - 0.03)).normalize();
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const nor = new THREE.Vector3().crossVectors(tan, side).normalize();
    if (nor.y < 0) nor.negate();
    const g = new THREE.IcosahedronGeometry(1, detail > 1 ? 2 : 1);
    const gp = g.getAttribute('position');
    for (let i = 0; i < gp.count; i++) {
      const [x, y, z] = [gp.getX(i), gp.getY(i), gp.getZ(i)];
      const k = 0.72 + fbm2(x * 1.7 + z + warts.length * 3.1, z * 1.7 - y + seed, 2) * 0.56;
      gp.setXYZ(i, x * k, y * 0.34, z * k);
    }
    g.computeVertexNormals();
    m.compose(p.addScaledVector(nor, size * 0.02), new THREE.Quaternion().setFromUnitVectors(up, nor), new THREE.Vector3(size, size, size));
    warts.push(g.applyMatrix4(m));
  }

  // láminas: cono apenas ahuecado desde el borde hasta el tallo
  const gills = new THREE.RingGeometry(0.5, 1.2, seg, 3);
  gills.rotateX(Math.PI / 2);
  const gp = gills.getAttribute('position');
  const guv = gills.getAttribute('uv');
  for (let i = 0; i < gp.count; i++) {
    const d = Math.hypot(gp.getX(i), gp.getZ(i));
    gp.setY(i, -0.09 + (1.2 - d) * 0.28);
    guv.setXY(i, (Math.atan2(gp.getZ(i), gp.getX(i)) / Math.PI) * 0.5 + 0.5, (d - 0.5) / 0.7);
  }
  bend(gills);

  const stemProf = ([
    [0.99, -0.04], [0.985, 0.08], [0.95, 0.2], [0.88, 0.34], [0.74, 0.5], [0.62, 0.68], [0.57, 0.85], [0.6, 1.02],
  ] as const).map(([x, y]) => new THREE.Vector2(x * r, y * SH));
  const stemBody = new THREE.LatheGeometry(stemProf, seg);
  const sp = stemBody.getAttribute('position');
  for (let i = 0; i < sp.count; i++) {
    const a = Math.atan2(sp.getZ(i), sp.getX(i));
    const k = 1 + (fbm2(Math.cos(a) * 4 + seed, Math.sin(a) * 4 + sp.getY(i) * 0.8, 2) - 0.5) * 0.07;
    sp.setX(i, sp.getX(i) * k);
    sp.setZ(i, sp.getZ(i) * k);
  }
  stemBody.computeVertexNormals();
  // anillo: la "pollerita" que queda del velo
  const skirt = new THREE.LatheGeometry(
    ([[0.94, 0.5], [0.9, 0.53], [0.76, 0.62], [0.6, 0.7]] as const).map(([x, y]) => new THREE.Vector2(x * r, y * SH)),
    seg,
  );
  const kp = skirt.getAttribute('position');
  for (let i = 0; i < kp.count; i++) {
    const a = Math.atan2(kp.getZ(i), kp.getX(i));
    const d = Math.hypot(kp.getX(i), kp.getZ(i)) / r;
    kp.setY(i, kp.getY(i) + Math.sin(a * 9 + seed) * 0.022 * Math.max(0, d - 0.62) * 3);
  }
  skirt.computeVertexNormals();
  return { cap, warts: mergeGeos(warts), gills, stem: mergeGeos([stemBody, skirt]) };
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Piel del sombrero: más oscura en la punta y con estrías hacia el borde (u = vuelta, v = borde→punta). */
function capTexture(base: string): THREE.CanvasTexture {
  return canvasTexture(1024, 256, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 256);
    const r = rng(23);
    const shade = g.createLinearGradient(0, 0, 0, 256);
    shade.addColorStop(0, 'rgba(60,4,0,0.45)');
    shade.addColorStop(0.45, 'rgba(60,4,0,0.08)');
    shade.addColorStop(0.8, 'rgba(255,150,60,0.05)');
    shade.addColorStop(1, 'rgba(255,170,90,0.4)');
    g.fillStyle = shade;
    g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 1400; i++) {
      g.strokeStyle = `rgba(${r() < 0.55 ? '50,4,0' : '255,140,90'},${0.02 + r() * 0.07})`;
      g.lineWidth = 0.8 + r() * 2;
      const x = r() * 1024;
      const y = 30 + r() * 200;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 5, y + 15 + r() * 70);
      g.stroke();
    }
  });
}

function gillTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 64, (g) => {
    g.fillStyle = '#efe3c8';
    g.fillRect(0, 0, 1024, 64);
    const r = rng(5);
    for (let x = 0; x < 1024; x += 6) {
      g.fillStyle = `rgba(96,72,44,${0.35 + r() * 0.35})`;
      g.fillRect(x, 0, 2 + r() * 1.5, r() < 0.4 ? 40 : 64);
    }
  });
}

function stemTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (g) => {
    g.fillStyle = '#efe6d2';
    g.fillRect(0, 0, 512, 256);
    const r = rng(9);
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = `rgba(${r() < 0.7 ? '120,96,62' : '255,252,240'},${0.04 + r() * 0.12})`;
      g.lineWidth = 0.6 + r() * 1.6;
      const x = r() * 512;
      const y = r() * 256;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 6, y + 12 + r() * 46);
      g.stroke();
    }
    // tierra en la base
    const d = g.createLinearGradient(0, 256, 0, 176);
    d.addColorStop(0, 'rgba(70,50,28,0.75)');
    d.addColorStop(1, 'rgba(70,50,28,0)');
    g.fillStyle = d;
    g.fillRect(0, 176, 512, 80);
  });
}

export function Mushrooms({ layout, theme, q }: { layout: HoleLayout; theme: ThemePalette; q: Quality }) {
  const shadows = q.shadowMap > 0;
  const neon = theme.style === 'neon';
  const mats = useMemo(() => {
    const [a, b] = theme.bumper;
    if (neon) {
      // hongo luminoso: sombrero translúcido que brilla, verrugas y láminas encendidas
      return {
        cap: new THREE.MeshPhysicalMaterial({ map: capTexture(a), emissive: a, emissiveIntensity: 0.55, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, shadowSide: THREE.DoubleSide }),
        warts: new THREE.MeshStandardMaterial({ color: '#d8fbff', emissive: theme.boost, emissiveIntensity: 1.8, roughness: 0.4 }),
        gills: new THREE.MeshStandardMaterial({ map: gillTexture(), color: '#ffc4f5', emissive: a, emissiveIntensity: 1.3, side: THREE.DoubleSide }),
        stem: new THREE.MeshStandardMaterial({ map: stemTexture(), color: '#8f86c8', emissive: '#5a3cff', emissiveIntensity: 0.28, roughness: 0.5, side: THREE.DoubleSide }),
      };
    }
    return {
      cap: new THREE.MeshPhysicalMaterial({ map: capTexture(a), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3, shadowSide: THREE.DoubleSide }),
      warts: new THREE.MeshStandardMaterial({ color: b, roughness: 0.9 }),
      gills: new THREE.MeshStandardMaterial({ map: gillTexture(), roughness: 1, side: THREE.DoubleSide }),
      stem: new THREE.MeshStandardMaterial({ map: stemTexture(), roughness: 0.85, side: THREE.DoubleSide }),
    };
  }, [theme, neon]);
  const items = useMemo(
    () => layout.bumpers.map((b, i) => ({ b, rot: i * 2.39, parts: build(b.r, (i % 5) + 1, q.cliffDetail > 1 ? 2 : 1) })),
    [layout, q],
  );
  useFrame(({ clock }) => {
    if (neon) mats.warts.emissiveIntensity = 1.7 + Math.sin(clock.elapsedTime * 3) * 0.5;
  });
  return (
    <>
      {items.map(({ b, rot, parts }, i) => (
        <group key={i} position={[b.x, b.y, b.z]} rotation-y={rot}>
          <mesh geometry={parts.stem} material={mats.stem} castShadow={shadows} receiveShadow={shadows} />
          <mesh geometry={parts.cap} material={mats.cap} castShadow={shadows} receiveShadow={shadows} />
          <mesh geometry={parts.gills} material={mats.gills} receiveShadow={shadows} />
          <mesh geometry={parts.warts} material={mats.warts} castShadow={shadows} receiveShadow={shadows} />
        </group>
      ))}
    </>
  );
}
