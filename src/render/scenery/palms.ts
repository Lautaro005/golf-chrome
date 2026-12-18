// Palmeras cocoteras por código: tronco curvo con anillos y copa de hojas pinnadas que caen por
// su peso. El tronco y la copa salen de la misma semilla, así encajan.

import * as THREE from 'three';
import { fbm2 } from './noise';
import { mergeGeos, rng } from './util';

/** Alto de referencia de una palmera (la escala de cada instancia se multiplica por esto). */
export const PALM_H = 7.4;

function trunkCurve(seed: number): THREE.CatmullRomCurve3 {
  const r = rng(seed * 97 + 5);
  const lean = 0.9 + r() * 1.5;
  const H = PALM_H * (0.92 + r() * 0.16);
  // nace inclinada y se endereza hacia la luz
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.4, 0),
    new THREE.Vector3(lean * 0.42, H * 0.28, (r() - 0.5) * 0.3),
    new THREE.Vector3(lean * 0.82, H * 0.62, (r() - 0.5) * 0.5),
    new THREE.Vector3(lean, H, (r() - 0.5) * 0.4),
  ]);
}

export function palmTrunk(seed: number): THREE.BufferGeometry {
  const c = trunkCurve(seed);
  const seg = 26;
  const sides = 9;
  const pos: number[] = [];
  const idx: number[] = [];
  const fr = c.computeFrenetFrames(seg, false);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const p = c.getPointAt(t);
    // base abultada, anillos de hojas viejas y cuello más fino
    const ring = i % 2 ? 1 : 0.9;
    const rad = (0.25 - 0.12 * t + 0.16 * Math.max(0, 1 - t * 9) ** 2) * ring;
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const n = fr.normals[i];
      const b = fr.binormals[i];
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      pos.push(p.x + n.x * x + b.x * y, p.y + n.y * x + b.y * y, p.z + n.z * x + b.z * y);
      if (i < seg && k < sides) {
        const o = i * (sides + 1) + k;
        idx.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Copa en el origen (sin tronco); `palmCrown` la lleva a la punta. */
export function crown(seed: number, fronds = 17, withDead = true): THREE.BufferGeometry {
  const r = rng(seed * 53 + 11);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const p = new THREE.Vector3();
  const add = (az: number, pitch: number, len: number, droop: number, w: number, tint: [number, number, number]) => {
    const seg = 7;
    const base = pos.length / 3;
    p.set(Math.cos(az) * 0.08, 0, Math.sin(az) * 0.08);
    let a = pitch;
    side.set(-Math.sin(az), 0, Math.cos(az));
    const roll = (r() - 0.5) * 0.7;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      dir.set(Math.cos(az) * Math.cos(a), Math.sin(a), Math.sin(az) * Math.cos(a));
      up.crossVectors(side, dir).normalize();
      if (up.y < 0) up.negate();
      const half = w * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.62));
      for (const s of [-1, 0, 1]) {
        // las hojitas caen a los costados del nervio
        const fall = Math.abs(s) * half * (0.42 + t * 0.25);
        pos.push(p.x + side.x * s * half + up.x * (s * roll * half - fall), p.y + up.y * (s * roll * half - fall), p.z + side.z * s * half + up.z * (s * roll * half - fall));
        // normal suave: hacia afuera de la copa y hacia arriba, no la de cada cara
        const n = new THREE.Vector3(Math.cos(az) * 0.5 + side.x * s * 0.35, 0.8, Math.sin(az) * 0.5 + side.z * s * 0.35).normalize();
        nor.push(n.x, n.y, n.z);
        uv.push(s * 0.5 + 0.5, t);
        const shade = 0.62 + 0.38 * Math.min(1, t * 1.6);
        col.push(tint[0] * shade, tint[1] * shade, tint[2] * shade);
      }
      if (i < seg) {
        const o = base + i * 3;
        for (const k of [0, 1]) idx.push(o + k, o + k + 1, o + k + 3, o + k + 1, o + k + 4, o + k + 3);
      }
      p.addScaledVector(dir, len / seg);
      a -= (droop * (0.5 + t)) / seg;
    }
  };
  for (let i = 0; i < fronds; i++) {
    const ring = i / fronds;
    const az = i * 2.39996 + r() * 0.3;
    // las nuevas apuntan arriba; las viejas, casi horizontales y más caídas
    const l = 0.86 + r() * 0.28;
    add(az, 1.15 - ring * 1.25 + (r() - 0.5) * 0.2, 3.3 * l, 1.35 + ring * 0.55 + r() * 0.3, 0.62, [0.82 + r() * 0.3, 0.92 + r() * 0.16, 0.8 + r() * 0.2]);
  }
  if (withDead) for (let i = 0; i < 4; i++) add(r() * Math.PI * 2, -0.75 - r() * 0.3, 2 + r() * 0.5, 0.7, 0.42, [1.9, 1.05, 0.75]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  if (!withDead) return g;
  // cocos (usan el nervio de la textura, que es opaco)
  const nuts = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 + r();
    const s = new THREE.IcosahedronGeometry(0.13, 1).scale(1, 1.15, 1).translate(Math.cos(a) * 0.24, -0.2 - r() * 0.1, Math.sin(a) * 0.24);
    const n = s.getAttribute('position').count;
    s.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2).map((_v, k) => (k % 2 ? 0.3 : 0.5)), 2));
    s.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_v, k) => [1.1, 0.62, 0.4][k % 3]), 3));
    return s;
  });
  return mergeGeos([g, ...nuts]);
}

export function palmCrown(seed: number): THREE.BufferGeometry {
  const top = trunkCurve(seed).getPointAt(1);
  return crown(seed).translate(top.x, top.y, top.z);
}

let tex: THREE.CanvasTexture | null = null;
/** Hoja pinnada vista de frente: nervio central y hojitas angostas que se pisan. */
export function frondTexture(): THREE.CanvasTexture {
  if (tex) return tex;
  const W = 256;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(31);
  // fondo verde transparente: los bordes no se oscurecen al achicar la textura
  g.fillStyle = 'rgba(70,96,32,0.004)';
  g.fillRect(0, 0, W, H);
  const mid = W / 2;
  for (let pass = 0; pass < 2; pass++)
    for (let y = H - 34; y > 18; y -= 11) {
      const t = 1 - y / H; // 0 = base, 1 = punta (la textura se da vuelta en Y)
      const reach = mid * 0.97 * Math.min(1, 0.35 + t * 3.2) * Math.min(1, (1 - t) * 2.6 + 0.16);
      for (const s of [-1, 1]) {
        const rise = 42 + t * 70 + r() * 18;
        const x1 = mid + s * reach * (0.88 + r() * 0.12);
        const y0 = y + r() * 6;
        const y1 = y0 - rise;
        const v = 0.72 + fbm2(y * 0.05 + pass * 9, s * 3.1, 2) * 0.5 + (r() - 0.5) * 0.16;
        const grd = g.createLinearGradient(mid, y0, x1, y1);
        grd.addColorStop(0, `rgb(${62 * v},${94 * v},${30 * v})`);
        grd.addColorStop(0.7, `rgb(${84 * v},${116 * v},${38 * v})`);
        grd.addColorStop(1, `rgb(${128 * v},${124 * v},${56 * v})`);
        g.fillStyle = grd;
        const w = 5.6 + r() * 2;
        g.beginPath();
        g.moveTo(mid, y0 - w);
        g.quadraticCurveTo(mid + s * reach * 0.5, y0 - rise * 0.35 - w, x1, y1);
        g.quadraticCurveTo(mid + s * reach * 0.5, y0 - rise * 0.35 + w, mid, y0 + w);
        g.fill();
        // nervio de la hojita
        g.strokeStyle = `rgba(${150 * v},${158 * v},${84 * v},0.5)`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(mid, y0);
        g.quadraticCurveTo(mid + s * reach * 0.5, y0 - rise * 0.35, x1, y1);
        g.stroke();
      }
    }
  const rib = g.createLinearGradient(0, H, 0, 0);
  rib.addColorStop(0, '#8f8a4a');
  rib.addColorStop(1, '#7f9444');
  g.fillStyle = rib;
  g.beginPath();
  g.moveTo(mid - 9, H);
  g.lineTo(mid + 9, H);
  g.lineTo(mid + 1.5, 20);
  g.lineTo(mid - 1.5, 20);
  g.fill();
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
