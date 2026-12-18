// Cactus generados por código (geometría liviana para instanciar) y balanceo por viento para
// los modelos de plantas. Los árboles y arbustos están en `../plants.tsx`.

import * as THREE from 'three';
import { WIND } from '../plants';
import { fbm2 } from './noise';
import { mergeGeos, rng } from './util';

// ------------------------------------------------------------------ viento
/** Balanceo suave por viento: desplaza los vértices según su altura dentro de la plantilla. */
export function windSway<M extends THREE.Material>(mat: M, amp = 0.06, height = 10): M {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.uniforms.uWind = WIND;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float hk = clamp(position.y / ${height.toFixed(2)}, 0.0, 1.4);
          vec3 basePos = vec3(0.0);
          #ifdef USE_INSTANCING
            basePos = instanceMatrix[3].xyz;
          #endif
          float ph = basePos.x * 0.37 + basePos.z * 0.29;
          float sw = sin(uWind * 1.3 + ph) * 0.6 + sin(uWind * 2.9 + ph * 1.7 + position.y) * 0.4;
          transformed.x += sw * ${amp.toFixed(3)} * ${height.toFixed(2)} * hk * hk;
          transformed.z += cos(uWind * 1.1 + ph) * ${(amp * 0.6).toFixed(3)} * ${height.toFixed(2)} * hk * hk;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `wind${amp}-${height}|${prevKey ? prevKey() : ''}`;
  return mat;
}

function setColor(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => number, tint = [1, 1, 1]) {
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = f(p.getX(i), p.getY(i), p.getZ(i));
    col[i * 3] = v * tint[0];
    col[i * 3 + 1] = v * tint[1];
    col[i * 3 + 2] = v * tint[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

let cactusTex: THREE.CanvasTexture | null = null;
/** Piel de cactus: verde grisáceo con costillas, areolas con espinas, cicatrices y base reseca. */
export function cactusTexture(): THREE.CanvasTexture {
  if (cactusTex) return cactusTex;
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const ribs = 12;
  const r = rng(77);
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const rib = 0.5 + 0.5 * Math.cos((x / W) * Math.PI * 2 * ribs);
      const n = fbm2(x * 0.035, y * 0.012, 3) * 0.6 + fbm2(x * 0.21 + 9, y * 0.16, 2) * 0.4;
      // abajo la piel se pone leñosa
      const dry = Math.max(0, (y / H - 0.72) / 0.28) * (0.5 + n);
      const l = (0.42 + rib * 0.58) * (0.72 + n * 0.56);
      const i = (y * W + x) * 4;
      img.data[i] = (92 + dry * 46) * l + 14;
      img.data[i + 1] = (116 - dry * 22) * l + 14;
      img.data[i + 2] = (72 - dry * 4) * l + 12;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  for (let i = 0; i <= ribs; i++) {
    const x = (i / ribs) * W;
    for (let y = 6; y < H; y += 13 + r() * 5) {
      g.fillStyle = `rgba(206,192,158,${0.5 + r() * 0.35})`;
      g.beginPath();
      g.ellipse(x, y, 2.4, 3, 0, 0, Math.PI * 2);
      g.fill();
      for (let k = 0; k < 6; k++) {
        g.strokeStyle = `rgba(${225 - r() * 60},${210 - r() * 60},${175 - r() * 60},0.6)`;
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 22, y + (r() - 0.6) * 18);
        g.stroke();
      }
    }
  }
  cactusTex = new THREE.CanvasTexture(c);
  cactusTex.colorSpace = THREE.SRGBColorSpace;
  cactusTex.wrapS = cactusTex.wrapT = THREE.RepeatWrapping;
  cactusTex.anisotropy = 4;
  return cactusTex;
}

// ------------------------------------------------------------------ saguaro
/** Cactus saguaro con costillas y 0-3 brazos. */
export function saguaroGeometry(seed: number, H = 4.6, R = 0.34): THREE.BufferGeometry {
  const r = rng(seed * 59 + 3);
  const parts: THREE.BufferGeometry[] = [];
  const ribs = 12;
  const column = (x0: number, y0: number, z0: number, h: number, rad: number) => {
    const g = new THREE.CylinderGeometry(rad, rad * 1.05, h, ribs * 2, 6, true);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const k = 1 + 0.08 * Math.cos(ang * ribs);
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
    g.translate(x0, y0 + h / 2, z0);
    const cap = new THREE.SphereGeometry(rad, ribs * 2, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.translate(x0, y0 + h, z0);
    const uv = cap.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.9 + uv.getY(i) * 0.1);
    parts.push(g, cap);
  };
  column(0, -0.3, 0, H, R);
  const arms = Math.floor(r() * 3.2);
  for (let i = 0; i < arms; i++) {
    const a = r() * Math.PI * 2 + i * 2.1;
    const h0 = H * (0.35 + r() * 0.25);
    const out = R + 0.42 + r() * 0.2;
    const rad = R * 0.68;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * R * 0.5, h0, Math.sin(a) * R * 0.5),
      new THREE.Vector3(Math.cos(a) * out * 0.75, h0 + 0.05, Math.sin(a) * out * 0.75),
      new THREE.Vector3(Math.cos(a) * out, h0 + 0.35, Math.sin(a) * out),
    ]);
    const tube = new THREE.TubeGeometry(path, 8, rad, 16, false);
    const uv = tube.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), uv.getX(k) * 0.3);
    parts.push(tube);
    column(Math.cos(a) * out, h0 + 0.3, Math.sin(a) * out, 0.7 + r() * 1.1, rad);
  }
  const g = mergeGeos(parts);
  setColor(g, (_x, y) => 0.72 + 0.28 * Math.min(1, (y + 0.3) / 1.2));
  return g;
}

/** Cactus redondo (biznaga) para los hongos-rebote del desierto. Radio 1, alto ~1.1. */
export function barrelCactusGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const ang = Math.atan2(z, x);
    const k = 1 + 0.09 * Math.cos(ang * 14);
    pos.setXYZ(i, x * k, y * 1.05, z * k);
  }
  g.computeVertexNormals();
  g.translate(0, 0.35, 0);
  return g;
}
