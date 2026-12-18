// Agua: ondas con dos capas de relieve que se cruzan, reflejo del cielo (por el mapa de
// entorno), color según la profundidad y espuma fina contra la orilla.

import * as THREE from 'three';
import type { CourseMask } from './courseMask';
import type { Quality } from './quality';
import { GLSL_NOISE } from './surface';
import type { ThemePalette } from './theme';

let waves: THREE.DataTexture | null = null;
/** Relieve de ondas que se repite sin costuras (suma de ondas en direcciones enteras). */
export function waveNormals(): THREE.DataTexture {
  if (waves) return waves;
  const N = 256;
  const dirs: [number, number, number, number][] = [];
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 34; i++) {
    const k = 2 + Math.floor(r() * r() * 22);
    const a = r() * Math.PI * 2;
    dirs.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, 1 / (1 + k * 0.75)]);
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let gx = 0;
      let gy = 0;
      for (const [kx, ky, p, a] of dirs) {
        const c = Math.cos(((kx * x + ky * y) / N) * Math.PI * 2 + p) * a;
        gx += c * kx;
        gy += c * ky;
      }
      const i = (y * N + x) * 4;
      data[i] = 128 + Math.max(-127, Math.min(127, gx * 14));
      data[i + 1] = 128 + Math.max(-127, Math.min(127, gy * 14));
      data[i + 3] = 255;
    }
  waves = new THREE.DataTexture(data, N, N);
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping;
  waves.magFilter = THREE.LinearFilter;
  waves.minFilter = THREE.LinearMipmapLinearFilter;
  waves.generateMipmaps = true;
  waves.needsUpdate = true;
  return waves;
}

export function waterMaterial(theme: ThemePalette, mask: CourseMask, q: Quality): { material: THREE.MeshStandardMaterial; time: { value: number } } {
  const time = { value: 0 };
  const w = theme.water;
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: theme.style === 'neon' ? 0.2 : 0.06, metalness: 0, transparent: true, depthWrite: false,
    emissive: w.emissive ?? '#000000', emissiveIntensity: w.emissive ? 0.7 : 0,
  });
  const lin = (c: string) => new THREE.Color(c);
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uT: time, tWave: { value: waveNormals() }, tMask: { value: mask.texture }, uMask: { value: mask.rect },
      uDeep: { value: lin(w.deep) }, uShallow: { value: lin(w.shallow) }, uOpacity: { value: w.opacity },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; uniform float uT, uOpacity; uniform sampler2D tWave, tMask; uniform vec4 uMask; uniform vec3 uDeep, uShallow;
        ${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `
        float shore = texture2D(tMask, (vWP.xz - uMask.xy) * uMask.zw).b;
        vec2 wp = vWP.xz; float vFar = distance(cameraPosition, vWP);
        vec2 w1 = texture2D(tWave, wp * .16 + vec2(uT * .013, uT * .008)).xy * 2. - 1.;
        vec2 w2 = texture2D(tWave, wp * .37 - vec2(uT * .017, -uT * .021)).xy * 2. - 1.;
        // de lejos las ondas se promedian: menos relieve para que no titile
        vec2 slope = (w1 * .6 + w2 * .55) * ${q.normals ? '.16' : '.12'} / (1. + vFar * .06);
        vec3 V = normalize(cameraPosition - vWP);
        float fres = pow(1. - clamp(V.y, 0., 1.), 3.);
        float depthK = smoothstep(.02, .85, shore);
        diffuseColor.rgb = mix(uShallow, uDeep, depthK);
        // espuma: línea finita y desigual que respira contra la orilla
        float lap = shore + (sNoise(wp * 4.3 + uT * .25) - .5) * .12 + sin(uT * .9 + sNoise(wp * .8) * 6.) * .018;
        float foam = smoothstep(.1, .03, lap) * smoothstep(.25, .6, sNoise(wp * 11. - uT * .3));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75, .78, .76), foam * .7);
        diffuseColor.a = clamp(mix(.45, uOpacity, depthK) + fres * .5 + foam * .4, 0., 1.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness + foam * .6;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * normalize(vec3(slope.x, 1., slope.y)));');
  };
  material.customProgramCacheKey = () => `water${q.normals}`;
  return { material, time };
}
