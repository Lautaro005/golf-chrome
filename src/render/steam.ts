// Vapor, humo y chorros: un cono abierto con ruido que sube. `uK` (0–1) regula cuánto sale.

import * as THREE from 'three';
import { GLSL_NOISE } from './surface';

export interface SteamOptions {
  color: string;
  /** Color de abajo (agua caliente, fuego). */
  base?: string;
  opacity?: number;
  speed?: number;
  /** Repeticiones del ruido alrededor y a lo largo. */
  grain?: [number, number];
  additive?: boolean;
}

export function steamMaterial({ color, base = color, opacity = 0.75, speed = 1.6, grain = [5, 2.4], additive = false }: SteamOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color(color) }, uB: { value: new THREE.Color(base) },
      uA: { value: opacity }, uV: { value: speed }, uG: { value: new THREE.Vector2(...grain) },
    },
    vertexShader: `varying vec2 vU; varying float vF; uniform float uT, uK;
      ${GLSL_NOISE}
      void main(){
        vU = uv;
        vec3 p = position;
        // se ensancha y se deshilacha hacia la punta
        float w = (sNoise(vec2(uv.x * 9., uv.y * 4. - uT * 2.)) - .5) * .55 * uv.y;
        p.xz *= 1. + w;
        vec4 w4 = vec4(p, 1.);
        vec3 nn = normal;
        #ifdef USE_INSTANCING
          w4 = instanceMatrix * w4;
          nn = mat3(instanceMatrix) * nn;
        #endif
        vec4 m = modelViewMatrix * w4;
        vec3 n = normalize(normalMatrix * nn);
        vF = abs(dot(n, normalize(-m.xyz)));
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `varying vec2 vU; varying float vF; uniform float uT, uK, uA, uV; uniform vec3 uC, uB; uniform vec2 uG;
      ${GLSL_NOISE}
      void main(){
        // el ruido se repite sin costura alrededor del cono
        float a = vU.x * 6.2832;
        vec2 ring = vec2(cos(a), sin(a)) * uG.x * .32;
        float n = sFbm(ring + vec2(vU.y * uG.y - uT * uV, vU.y * uG.y * .6 - uT * uV * .7));
        float d = smoothstep(.28 + vU.y * .22, .78, n);
        float al = d * smoothstep(0., .12, vU.y) * pow(max(0., 1. - vU.y), 1.1) * smoothstep(.05, .75, vF) * uA * uK;
        if (al < .004) discard;
        gl_FragColor = vec4(mix(uB, uC, smoothstep(0., .5, vU.y + n * .25)), al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Cono de vapor con la base en el origen, hacia +Y. */
export function steamCone(r0: number, r1: number, h: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(r1, r0, h, 20, 8, true).translate(0, h / 2, 0);
}

let puff: THREE.CanvasTexture | null = null;
/** Bocanada de humo redonda, despareja, para sprites. */
export function puffTexture(): THREE.CanvasTexture {
  if (puff) return puff;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 34;
    const x = 64 + Math.cos(a) * d;
    const y = 64 + Math.sin(a) * d;
    const rad = 12 + r() * 18;
    const grd = g.createRadialGradient(x, y - rad * 0.2, 0, x, y, rad);
    const l = 190 + r() * 65;
    grd.addColorStop(0, `rgba(${l},${l},${l},0.2)`);
    grd.addColorStop(1, `rgba(${l},${l},${l},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }
  puff = new THREE.CanvasTexture(c);
  puff.colorSpace = THREE.SRGBColorSpace;
  return puff;
}
