// Lava: costra negra que se parte sobre roca derretida. Dos capas de la misma foto se
// desplazan a distinta velocidad; donde la foto es naranja, el material emite luz.

import * as THREE from 'three';
import type { Surf } from './assets';
import type { CourseMask } from './courseMask';
import type { Quality } from './quality';
import { GLSL_NOISE } from './surface';

export interface LavaOptions {
  /** Unidades de mundo por repetición de la textura. */
  scale?: number;
  /** Hacia dónde corre (unidades/s). */
  flow?: [number, number];
  /** Cuánto de la superficie está derretida (0 = casi toda costra, 1 = casi toda roja). */
  melt?: number;
  glow?: number;
  mask?: CourseMask;
  /** Proyecta por los UV de la geometría (ríos con forma propia) en vez de coordenadas de mundo. */
  uv?: boolean;
}

export function lavaMaterial(surf: Surf, q: Quality, o: LavaOptions = {}): { material: THREE.MeshStandardMaterial; time: { value: number } } {
  const time = { value: 0 };
  const { scale = 4.5, flow = [0.1, 0.06], melt = 0.5, glow = 1, mask, uv } = o;
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0, emissive: '#ffffff', emissiveIntensity: 1 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uT: time, tLava: { value: surf.map }, uFlow: { value: new THREE.Vector2(...flow) }, uLS: { value: 1 / scale }, uMelt: { value: melt }, uGlow: { value: glow },
      ...(surf.nor ? { tLavaN: { value: surf.nor } } : {}),
      ...(mask ? { tMask: { value: mask.texture }, uMask: { value: mask.rect } } : {}),
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; ${uv ? 'varying vec2 vLU;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz; ${uv ? 'vLU = uv;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; ${uv ? 'varying vec2 vLU;' : ''} uniform float uT, uLS, uMelt, uGlow; uniform vec2 uFlow; uniform sampler2D tLava;
        ${surf.nor ? 'uniform sampler2D tLavaN;' : ''}
        ${mask ? 'uniform sampler2D tMask; uniform vec4 uMask;' : ''}
        float lavaHeat;
        ${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `
        {
          vec2 wp = ${uv ? 'vLU' : 'vWP.xz'};
          // corrientes: la superficie se estira y se arremolina
          vec2 warp = vec2(sFbm(wp * .22 + uT * .035), sFbm(wp * .22 + 9.4 - uT * .03)) - .5;
          vec2 p = wp + warp * 2.6;
          vec2 u1 = (p - uFlow * uT) * uLS;
          vec2 u2 = (p * 1.37 + vec2(3.1, 7.7) - uFlow * uT * 1.9) * uLS;
          vec3 c1 = texture2D(tLava, u1).rgb, c2 = texture2D(tLava, u2.yx).rgb;
          float h1 = clamp((c1.r - c1.b) * 2.4, 0., 1.), h2 = clamp((c2.r - c2.b) * 2.4, 0., 1.);
          float big = sFbm(p * .34 - uFlow * uT * .4 + 4.2);
          // la costra se abre en las zonas calientes
          float open = smoothstep(.75 - uMelt * .6, .98 - uMelt * .45, big + h1 * .22);
          float heat = clamp(h1 * .75 + h2 * .5 + open * .85, 0., 1.25);
          ${mask ? `
          // contra la orilla la roca derretida queda a la vista
          float shore = texture2D(tMask, (vWP.xz - uMask.xy) * uMask.zw).b;
          heat = max(heat, smoothstep(.34, .05, shore + (sNoise(wp * 3.1 + uT * .2) - .5) * .2) * 1.05);` : ''}
          heat *= .86 + .14 * sin(uT * .9 + big * 14.);
          lavaHeat = heat;
          diffuseColor.rgb = mix(vec3(.018, .014, .014) + c1 * .12, vec3(.3, .05, .01), clamp(heat, 0., 1.));
        }`)
      .replace('#include <emissivemap_fragment>', `
        {
          float h = lavaHeat;
          vec3 e = vec3(.75, .04, .0) * smoothstep(.08, .5, h) + vec3(.9, .28, .02) * smoothstep(.4, .85, h) + vec3(.7, .5, .12) * smoothstep(.8, 1.2, h);
          totalEmissiveRadiance = e * 1.7 * uGlow;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.72, .4, clamp(lavaHeat, 0., 1.));')
      .replace('#include <normal_fragment_maps>', surf.nor && !uv ? `
        {
          vec3 nn = texture2D(tLavaN, (vWP.xz - uFlow * uT) * uLS).xyz * 2. - 1.;
          normal = normalize(mat3(viewMatrix) * normalize(vec3(nn.x * .7, 1., -nn.y * .7)));
        }` : '');
  };
  material.customProgramCacheKey = () => `lava${!!mask}${!!uv}${!!surf.nor}${q.id === 'low'}`;
  return { material, time };
}
