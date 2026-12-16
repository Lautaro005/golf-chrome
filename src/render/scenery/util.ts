// Utilidades de escenografía: azar determinístico, lugares libres alrededor de la cancha,
// UV en coordenadas de mundo y "fundido" de objetos que quedan pegados a la cámara.

import * as THREE from 'three';
import type { HoleLayout } from '../../game/levels/layout';

export function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Campo de distancias (en unidades) desde cada punto de una grilla con margen `pad` hasta la
 * celda sólida más cercana de la cancha. Sirve para ubicar árboles/rocas sin tapar la cancha.
 */
export class FreeSpace {
  readonly pad: number;
  readonly w: number;
  readonly d: number;
  private df: Float32Array;

  constructor(layout: HoleLayout, pad: number) {
    this.pad = pad;
    this.w = layout.w + pad * 2;
    this.d = layout.d + pad * 2;
    const INF = 1e9;
    const df = new Float32Array(this.w * this.d).fill(INF);
    for (const c of layout.cells) if (c.kind !== 'void') df[(c.z + pad) * this.w + (c.x + pad)] = 0;
    // transformada de distancia chamfer (dos pasadas)
    const a = 1;
    const b = Math.SQRT2;
    const W = this.w;
    for (let z = 0; z < this.d; z++)
      for (let x = 0; x < W; x++) {
        const i = z * W + x;
        let v = df[i];
        if (x > 0) v = Math.min(v, df[i - 1] + a);
        if (z > 0) {
          v = Math.min(v, df[i - W] + a);
          if (x > 0) v = Math.min(v, df[i - W - 1] + b);
          if (x < W - 1) v = Math.min(v, df[i - W + 1] + b);
        }
        df[i] = v;
      }
    for (let z = this.d - 1; z >= 0; z--)
      for (let x = W - 1; x >= 0; x--) {
        const i = z * W + x;
        let v = df[i];
        if (x < W - 1) v = Math.min(v, df[i + 1] + a);
        if (z < this.d - 1) {
          v = Math.min(v, df[i + W] + a);
          if (x < W - 1) v = Math.min(v, df[i + W + 1] + b);
          if (x > 0) v = Math.min(v, df[i + W - 1] + b);
        }
        df[i] = v;
      }
    this.df = df;
  }

  /** Distancia aproximada (unidades) del punto de mundo (x, z) a la cancha. */
  dist(x: number, z: number): number {
    const gx = Math.floor(x) + this.pad;
    const gz = Math.floor(z) + this.pad;
    if (gx < 0 || gz < 0 || gx >= this.w || gz >= this.d) return 1e9;
    return this.df[gz * this.w + gx];
  }

  /** Sortea `count` lugares a una distancia de la cancha entre `min` y `max`, separados `sep` entre sí. */
  scatter(r: () => number, count: number, min: number, max: number, sep: number, tries = count * 30): [number, number][] {
    const out: [number, number][] = [];
    const x0 = -this.pad;
    const z0 = -this.pad;
    for (let t = 0; t < tries && out.length < count; t++) {
      const x = x0 + r() * this.w;
      const z = z0 + r() * this.d;
      const d = this.dist(x, z);
      if (d < min || d > max) continue;
      if (out.some(([ox, oz]) => (ox - x) ** 2 + (oz - z) ** 2 < sep * sep)) continue;
      out.push([x, z]);
    }
    return out;
  }
}

/** Reescribe las UV con coordenadas de mundo (caras planas): techo → (x, z), paredes → (x o z, y). */
export function worldUv(g: THREE.BufferGeometry, scale = 1) {
  const pos = g.getAttribute('position');
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u: number, v: number;
    if (ny > 0.6) {
      u = x;
      v = z;
    } else if (nx > nz) {
      u = z;
      v = y;
    } else {
      u = x;
      v = y;
    }
    uv[i * 2] = u / scale;
    uv[i * 2 + 1] = v / scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * Hace que el material se "disuelva" (tramado) cuando está a menos de `end` unidades de la
 * cámara: así un árbol o una roca nunca tapan la pelota cuando la cámara pasa cerca.
 */
/** Le saca color a la textura (`map`) antes de multiplicarla por el color del material (roca marrón → granito gris). */
export function desaturateMap<M extends THREE.Material>(mat: M, amount: number): M {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 sampledDiffuseColor = texture2D( map, vMapUv );
        sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, vec3( dot( sampledDiffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) ) ), ${amount.toFixed(2)} );
        diffuseColor *= sampledDiffuseColor;
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => `desat${amount.toFixed(2)}|${prevKey ? prevKey() : ''}`;
  return mat;
}

export function cameraFade<M extends THREE.Material>(mat: M, start = 1.2, end = 3.2): M {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFadeW;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 fadeP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fadeP = instanceMatrix * fadeP;
        #endif
        vFadeW = (modelMatrix * fadeP).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFadeW;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float fadeD = distance(vFadeW, cameraPosition);
        if (fadeD < ${end.toFixed(2)}) {
          float fadeK = clamp((fadeD - ${start.toFixed(2)}) / ${(end - start).toFixed(2)}, 0.0, 1.0);
          float fadeN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (fadeK < fadeN) discard;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `fade${start}-${end}|${prevKey ? prevKey() : ''}`;
  return mat;
}

/** Une varias geometrías no indexadas/indexadas en una sola (mismas columnas de atributos). */
export function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const names = ['position', 'normal', 'uv', 'color'].filter((n) => parts.every((g) => g.getAttribute(n)));
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const size = parts[0].getAttribute(n).itemSize;
    const total = parts.reduce((s, g) => s + g.getAttribute(n).count, 0);
    const arr = new Float32Array(total * size);
    let off = 0;
    for (const g of parts) {
      const a = g.getAttribute(n);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) arr[(off + i) * size + k] = a.getComponent(i, k);
      off += a.count;
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, size));
  }
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}
