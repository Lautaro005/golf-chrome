// Árboles, cactus y follaje generados por código (geometría liviana para instanciar) con
// texturas reales: corteza y hojas de Poly Haven, y ramitas de pino dibujadas en canvas.
// Cada generador devuelve geometrías "plantilla" de tamaño real; se instancian con escala.

import * as THREE from 'three';
import { mergeGeos, rng } from './util';

// ------------------------------------------------------------------ viento
/** Reloj compartido para el balanceo de hojas (lo avanza la escenografía en cada frame). */
export const WIND = { value: 0 };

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

// ------------------------------------------------------------------ texturas procedurales
let firTex: THREE.CanvasTexture | null = null;
/** Ramita de abeto con agujas (alfa), la base abajo y la punta arriba. */
export function firBranchTexture(): THREE.CanvasTexture {
  if (firTex) return firTex;
  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(1234);
  const greens = ['#16361f', '#1d4426', '#245230', '#2d5f35', '#3a6f3c', '#4d8443'];
  const needle = (x: number, y: number, ang: number, len: number, light: number) => {
    g.strokeStyle = greens[Math.min(greens.length - 1, Math.floor(light * greens.length))];
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  };
  const twig = (x0: number, y0: number, ang: number, len: number, depth: number) => {
    const steps = Math.max(4, Math.floor(len / 7));
    let x = x0;
    let y = y0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = ang + (r() - 0.5) * 0.08;
      x = x0 + Math.cos(a) * len * t;
      y = y0 + Math.sin(a) * len * t;
      const nl = (15 - t * 6) * (0.8 + r() * 0.4) * (depth ? 0.85 : 1);
      const light = 0.15 + t * 0.6 + r() * 0.25;
      needle(x, y, a - 1.05 - r() * 0.3, nl, light);
      needle(x, y, a + 1.05 + r() * 0.3, nl, light);
      if (i % 2 === 0) needle(x, y, a - 0.5, nl * 0.8, light + 0.1);
      if (i % 2 === 1) needle(x, y, a + 0.5, nl * 0.8, light + 0.1);
    }
    g.strokeStyle = '#3b2a1c';
    g.lineWidth = depth ? 1.6 : 2.6;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x, y);
    g.stroke();
  };
  // tallo principal de abajo hacia arriba, con ramitas laterales que se achican en la punta
  const base = H - 10;
  const top = 18;
  for (let y = base - 20; y > top + 30; y -= 26) {
    const t = (base - y) / (base - top);
    const len = 112 * (1 - t * 0.75);
    const up = -Math.PI / 2;
    twig(W / 2, y, up - 0.95 - r() * 0.2, len, 1);
    twig(W / 2, y + 12, up + 0.95 + r() * 0.2, len * (0.9 + r() * 0.2), 1);
  }
  twig(W / 2, base, -Math.PI / 2, base - top, 0);
  firTex = new THREE.CanvasTexture(c);
  firTex.colorSpace = THREE.SRGBColorSpace;
  firTex.anisotropy = 4;
  return firTex;
}

let cactusTex: THREE.CanvasTexture | null = null;
/** Piel de cactus: verde con costillas verticales oscuras y puntitos de espinas. */
export function cactusTexture(): THREE.CanvasTexture {
  if (cactusTex) return cactusTex;
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const ribs = 12;
  for (let x = 0; x < W; x++) {
    const k = Math.cos((x / W) * Math.PI * 2 * ribs);
    const l = 0.5 + k * 0.5;
    const R = Math.round(70 + l * 50);
    const G = Math.round(110 + l * 60);
    const B = Math.round(60 + l * 30);
    g.fillStyle = `rgb(${R},${G},${B})`;
    g.fillRect(x, 0, 1, H);
  }
  const r = rng(77);
  for (let i = 0; i < ribs; i++) {
    const x = ((i + 0.0) / ribs) * W;
    for (let y = 4; y < H; y += 9 + r() * 4) {
      g.fillStyle = `rgba(250,240,210,${0.5 + r() * 0.4})`;
      g.fillRect(x - 1 + (r() - 0.5) * 2, y, 2, 2);
      g.strokeStyle = 'rgba(245,235,200,0.55)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x, y + 1);
      g.lineTo(x + (r() - 0.5) * 9, y - 3 - r() * 3);
      g.stroke();
    }
  }
  cactusTex = new THREE.CanvasTexture(c);
  cactusTex.colorSpace = THREE.SRGBColorSpace;
  cactusTex.wrapS = cactusTex.wrapT = THREE.RepeatWrapping;
  cactusTex.anisotropy = 4;
  return cactusTex;
}

// ------------------------------------------------------------------ helpers de geometría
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

/** Tubo cónico entre dos puntos (ramas/troncos). */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides = 7, uvScale = 1): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 3, true);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * uvScale, uv.getY(i) * len * 0.8 * uvScale);
  g.translate(0, len / 2, 0);
  const dir = b.clone().sub(a).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  g.translate(a.x, a.y, a.z);
  return g;
}

/** Quad (tarjeta) con UV 0..1. p0..p3 en orden antihorario; normales a elección. */
function card(p: THREE.Vector3[], n: THREE.Vector3[], uv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const idx = [0, 1, 2, 0, 2, 3];
  const pos: number[] = [];
  const nor: number[] = [];
  const uvs: number[] = [];
  for (const i of idx) {
    pos.push(p[i].x, p[i].y, p[i].z);
    nor.push(n[i].x, n[i].y, n[i].z);
    uvs.push(uv[i][0], uv[i][1]);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

export interface TreeTemplate {
  trunk: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
  height: number;
}

// ------------------------------------------------------------------ pino / abeto
/** Abeto de ~`H` de alto: tronco + verticilos de ramas (tarjetas con agujas). */
export function pineTemplate(seed: number, H = 10, R = 2.6): TreeTemplate {
  const r = rng(seed * 97 + 13);
  const up = new THREE.Vector3(0, 1, 0);
  const trunk = limb(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0, H * 0.96, 0), 0.34 * (H / 10), 0.05, 8);
  setColor(trunk, (_x, y) => 0.55 + 0.45 * Math.min(1, y / (H * 0.4)));
  const cards: THREE.BufferGeometry[] = [];
  const whorls = 15;
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1);
    const y = H * (0.16 + t * 0.8);
    const L = R * Math.pow(1 - t, 0.9) * (0.85 + r() * 0.3) + 0.45;
    const k = Math.max(4, Math.round(8 - t * 4));
    const twist = r() * Math.PI * 2;
    for (let j = 0; j < k; j++) {
      const a = twist + (j / k) * Math.PI * 2 + (r() - 0.5) * 0.5;
      const droop = 0.18 + (1 - t) * 0.32 + r() * 0.12;
      const dir = new THREE.Vector3(Math.cos(a), -Math.sin(droop), Math.sin(a)).normalize();
      const side = new THREE.Vector3().crossVectors(dir, up).normalize();
      const w = L * 0.62;
      const base = new THREE.Vector3(0, y, 0).addScaledVector(dir, 0.08);
      const mid = base.clone().addScaledVector(dir, L * 0.55).add(new THREE.Vector3(0, L * 0.05, 0));
      const tip = base.clone().addScaledVector(dir, L).add(new THREE.Vector3(0, -L * 0.12, 0));
      const outN = (p: THREE.Vector3) => new THREE.Vector3(p.x, Math.max(0.35, Math.hypot(p.x, p.z) * 0.7), p.z).normalize();
      // dos tramos para que la rama se curve
      const segs: [THREE.Vector3, THREE.Vector3, number, number, number, number][] = [
        [base, mid, 0, 0.55, 0.25, 1],
        [mid, tip, 0.55, 1, 1, 0.55],
      ];
      for (const [p0, p1, v0, v1, w0, w1] of segs) {
        const q = [
          p0.clone().addScaledVector(side, -w * 0.5 * w0),
          p0.clone().addScaledVector(side, w * 0.5 * w0),
          p1.clone().addScaledVector(side, w * 0.5 * w1),
          p1.clone().addScaledVector(side, -w * 0.5 * w1),
        ];
        const uv: [number, number][] = [[0.5 - 0.5 * w0, v0], [0.5 + 0.5 * w0, v0], [0.5 + 0.5 * w1, v1], [0.5 - 0.5 * w1, v1]];
        cards.push(card(q, q.map(outN), uv));
      }
      // tarjeta vertical cruzada (volumen visto de costado)
      if (i % 2 === 0 || t > 0.5) {
        const vUp = new THREE.Vector3().crossVectors(side, dir).normalize();
        const q = [
          base.clone().addScaledVector(vUp, -w * 0.18),
          base.clone().addScaledVector(vUp, w * 0.18),
          tip.clone().addScaledVector(vUp, w * 0.3),
          tip.clone().addScaledVector(vUp, -w * 0.3),
        ];
        cards.push(card(q, q.map(outN), [[0.3, 0], [0.7, 0], [1, 1], [0, 1]]));
      }
    }
  }
  // punta
  for (let j = 0; j < 3; j++) {
    const a = (j / 3) * Math.PI;
    const s = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.55);
    const y0 = H * 0.86;
    const y1 = H * 1.03;
    const q = [new THREE.Vector3(0, y0, 0).sub(s), new THREE.Vector3(0, y0, 0).add(s), new THREE.Vector3(0, y1, 0).addScaledVector(s, 0.1), new THREE.Vector3(0, y1, 0).addScaledVector(s, -0.1)];
    cards.push(card(q, q.map(() => up.clone())));
  }
  const leaves = mergeGeos(cards);
  setColor(leaves, (x, y, z) => {
    const rr = Math.hypot(x, z);
    const t = y / H;
    return (0.42 + 0.58 * Math.min(1, rr / (R * (1 - t) + 0.6))) * (0.72 + 0.28 * t);
  });
  return { trunk, leaves, height: H };
}

// ------------------------------------------------------------------ árbol de hojas
/** Árbol frondoso: tronco con ramas y copa de racimos de hojas reales. */
export function leafyTemplate(seed: number, H = 7): TreeTemplate {
  const r = rng(seed * 131 + 7);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const limbs: THREE.BufferGeometry[] = [];
  const lean = V((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
  const fork = V(lean.x * H * 0.15, H * 0.5, lean.z * H * 0.15);
  limbs.push(limb(V(0, -0.3, 0), fork, H * 0.045, H * 0.03, 8));
  const crown = V(fork.x, H * 0.7, fork.z);
  const nb = 4 + Math.floor(r() * 2);
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + r() * 0.6;
    const tip = V(fork.x + Math.cos(a) * H * (0.22 + r() * 0.12), H * (0.68 + r() * 0.2), fork.z + Math.sin(a) * H * (0.22 + r() * 0.12));
    limbs.push(limb(fork.clone().add(V(0, -H * 0.05, 0)), tip, H * 0.024, H * 0.01, 6));
    tips.push(tip);
  }
  const trunk = mergeGeos(limbs);
  setColor(trunk, (_x, y) => 0.6 + 0.4 * Math.min(1, y / (H * 0.5)));
  const cards: THREE.BufferGeometry[] = [];
  const cR = V(H * 0.36, H * 0.26, H * 0.36);
  const clusters = 15;
  for (let i = 0; i < clusters; i++) {
    const base = i < tips.length ? tips[i] : null;
    const u = r() * 2 - 1;
    const a = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const p = base
      ? base.clone()
      : V(crown.x + Math.cos(a) * s * cR.x * (0.5 + r() * 0.5), crown.y + u * cR.y * 0.8, crown.z + Math.sin(a) * s * cR.z * (0.5 + r() * 0.5));
    const size = H * (0.26 + r() * 0.12);
    for (let k = 0; k < 3; k++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * Math.PI, r() * Math.PI, r() * Math.PI));
      const ax = V(1, 0, 0).applyQuaternion(q).multiplyScalar(size / 2);
      const ay = V(0, 1, 0).applyQuaternion(q).multiplyScalar(size / 2);
      const pts = [p.clone().sub(ax).sub(ay), p.clone().add(ax).sub(ay), p.clone().add(ax).add(ay), p.clone().sub(ax).add(ay)];
      const nrm = pts.map((pt) => pt.clone().sub(crown).multiply(V(1, 1.3, 1)).normalize().add(V(0, 0.35, 0)).normalize());
      cards.push(card(pts, nrm));
    }
  }
  const leaves = mergeGeos(cards);
  setColor(leaves, (x, y, z) => {
    const d = V(x, y, z).sub(crown).divide(cR);
    const out = Math.min(1, d.length());
    return (0.5 + 0.5 * out) * (0.75 + 0.25 * Math.min(1, Math.max(0, d.y + 0.6)));
  });
  return { trunk, leaves, height: H };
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

// ------------------------------------------------------------------ arbusto
/** Mata de hojas (racimos de tarjetas en media esfera). Radio ~R, alto ~1.1R. */
export function bushTemplate(seed: number, R = 1): THREE.BufferGeometry {
  const r = rng(seed * 71 + 5);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const center = V(0, R * 0.25, 0);
  const cards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const a = r() * Math.PI * 2;
    const d = R * 0.55 * Math.sqrt(r());
    const p = V(Math.cos(a) * d, R * (0.3 + r() * 0.55) * (1 - (d / R) * 0.5), Math.sin(a) * d);
    const size = R * (0.75 + r() * 0.35);
    for (let k = 0; k < 3; k++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * Math.PI, r() * Math.PI, r() * Math.PI));
      const ax = V(1, 0, 0).applyQuaternion(q).multiplyScalar(size / 2);
      const ay = V(0, 1, 0).applyQuaternion(q).multiplyScalar(size / 2);
      const pts = [p.clone().sub(ax).sub(ay), p.clone().add(ax).sub(ay), p.clone().add(ax).add(ay), p.clone().sub(ax).add(ay)];
      for (const pt of pts) pt.y = Math.max(pt.y, -0.05);
      const nrm = pts.map((pt) => pt.clone().sub(center).normalize().add(V(0, 0.5, 0)).normalize());
      cards.push(card(pts, nrm));
    }
  }
  const g = mergeGeos(cards);
  setColor(g, (_x, y) => 0.55 + 0.45 * Math.min(1, Math.max(0, y / (R * 1.1))));
  return g;
}
