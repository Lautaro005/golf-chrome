// Material de superficies realistas: MeshStandardMaterial con texturas fotografiadas proyectadas
// en coordenadas de mundo (sin costuras entre celdas), relieve, rugosidad, variación a gran
// escala para que no se note la repetición y sombra ambiental horneada (`CourseMask`).
//
// Proyección: `top` = desde arriba · `tri` = desde los tres ejes (paredes, rocas) · `plankX/Z`
// = como `tri` pero con la veta a lo largo de X o Z también en la cara de arriba.

import * as THREE from 'three';
import type { Surf } from './assets';
import type { CourseMask } from './courseMask';
import type { Quality } from './quality';
import { PHYS } from '../game/constants';

export const GLSL_NOISE = /* glsl */ `
float sHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float sNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(sHash(i), sHash(i+vec2(1,0)), f.x), mix(sHash(i+vec2(0,1)), sHash(i+vec2(1,1)), f.x), f.y); }
float sFbm(vec2 p){ return sNoise(p)*.55 + sNoise(p*2.13+7.1)*.3 + sNoise(p*4.31+3.7)*.15; }
`;

export interface SurfaceLayer {
  surf: Surf;
  /** Unidades de mundo que ocupa una repetición. */
  scale: number;
  mode?: 'top' | 'tri' | 'plankX' | 'plankZ';
  /** La veta de la foto es vertical y se quiere a lo largo (corteza en un tronco acostado). */
  turn?: boolean;
  /** Color medio buscado (sRGB) y cuánto se acerca a él (0–1). */
  tint?: string;
  tintMix?: number;
  /** Multiplicador de rugosidad y fuerza del relieve. */
  rough?: number;
  bump?: number;
  /** Contraste del dibujo de la foto (1 = tal cual, 0 = color liso). */
  contrast?: number;
}

export interface SurfaceOptions extends SurfaceLayer {
  /** Sobre qué coordenadas se proyecta: el mundo, o el objeto (para cosas que se mueven). */
  space?: 'world' | 'object';
  metal?: number;
  mask?: CourseMask | null;
  /** Pasto de cancha: franjas de corte, bordes gastados. 0 = sin franjas. */
  mow?: number;
  /** Segunda capa: aparece en las pendientes (`slope`) y en manchas (`patch`), 0–1. */
  over?: SurfaceLayer & {
    slope?: [number, number]; patch?: [number, number]; patchScale?: number;
    /** También por altura: [y donde empieza a aparecer, y donde la tapa toda] (puede ir hacia abajo). */
    height?: [number, number];
  };
  /** Nieve acumulada en lo que mira hacia arriba: [inclinación desde, hasta] y altura mínima opcional. */
  snow?: { up: [number, number]; from?: number; to?: number };
  /** Recorta el agujero del hoyo. */
  cup?: { x: number; z: number };
  /** Oscurece hacia abajo (contacto con el suelo): [y de abajo, alto del degradé]. */
  grounded?: [number, number];
  emissive?: string;
  emissiveIntensity?: number;
  emissiveMap?: THREE.Texture;
  /** Variación de brillo a gran escala (0–1). */
  macro?: number;
  vertexColors?: boolean;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
}

const col = new THREE.Color();
/** Factor por canal que lleva el color medio de la textura hacia `tint`. */
function gain(l: SurfaceLayer): THREE.Vector3 {
  if (!l.tint) return new THREE.Vector3(1, 1, 1);
  col.set(l.tint);
  const k = l.tintMix ?? 1;
  const g = (c: number, m: number) => 1 + (c / Math.max(0.004, m) - 1) * k;
  return new THREE.Vector3(g(col.r, l.surf.mean[0]), g(col.g, l.surf.mean[1]), g(col.b, l.surf.mean[2]));
}

/** Aplana el dibujo hacia su color medio (GLSL), si la capa lo pide. */
function flatten(id: 'A' | 'B', l: SurfaceLayer): string {
  if (l.contrast === undefined) return '';
  const m = l.surf.mean.map((v) => v.toFixed(4)).join(', ');
  return `c = mix(uG${id} * vec3(${m}), c, ${l.contrast.toFixed(2)});`;
}

/** GLSL que muestrea una capa y deja `c` (color), `n` (normal) y `r` (rugosidad). */
function sampleLayer(id: 'A' | 'B', l: SurfaceLayer, hasNor: boolean, detiled: boolean): string {
  const mode = l.mode ?? 'top';
  const nor = (uv: string) => `texture2D(tN${id}, ${uv}).xyz`;
  if (mode === 'top') {
    return `{
      vec2 uv = vec2(sP.x, -sP.z) * uS${id};
      vec3 cc = texture2D(tM${id}, uv).rgb;
      ${hasNor ? `vec3 nn = ${nor('uv')};` : ''}
      ${detiled ? `
      const mat2 RR = mat2(.766, .643, -.643, .766);
      vec2 uv2 = RR * uv * .57 + .37;
      float tk = smoothstep(.38, .62, sNoise(sP.xz * uS${id} * .9 + 11.3));
      cc = mix(cc, texture2D(tM${id}, uv2).rgb, tk);
      vec3 nn2 = ${nor('uv2')}; nn2.xy = (nn2.xy - .5) * RR + .5;
      nn = mix(nn, nn2, tk);` : ''}
      c = cc * uG${id}; ${flatten(id, l)}
      ${hasNor ? `vec2 t = (nn.xy * 2. - 1.) * uB${id}; n = normalize(sN + vec3(t.x, 0., -t.y)); r = nn.z * uR${id};` : `r = uR${id};`}
    }`;
  }
  const topUv = mode === 'plankZ' ? 'vec2(sP.z, sP.x)' : 'vec2(sP.x, -sP.z)';
  const topN = mode === 'plankZ' ? 'vec3(ty.y, 0., ty.x)' : 'vec3(ty.x, 0., -ty.y)';
  const turn = l.turn ? '.yx' : '';
  return `{
      vec3 w = pow(abs(sN), vec3(5.)); w /= (w.x + w.y + w.z);
      vec2 ux = (vec2(sP.z, sP.y) * uS${id})${turn}, uy = (${topUv} * uS${id})${turn}, uz = (vec2(sP.x, sP.y) * uS${id})${turn};
      c = (texture2D(tM${id}, ux).rgb * w.x + texture2D(tM${id}, uy).rgb * w.y + texture2D(tM${id}, uz).rgb * w.z) * uG${id}; ${flatten(id, l)}
      ${hasNor ? `
      vec3 nx = ${nor('ux')}, ny = ${nor('uy')}, nz = ${nor('uz')};
      vec2 tx = (nx.xy * 2. - 1.)${turn} * uB${id}, ty = (ny.xy * 2. - 1.)${turn} * uB${id}, tz = (nz.xy * 2. - 1.)${turn} * uB${id};
      n = normalize(sN + vec3(0., tx.y, tx.x) * w.x + ${topN} * w.y + vec3(tz.x, tz.y, 0.) * w.z);
      r = (nx.z * w.x + ny.z * w.y + nz.z * w.z) * uR${id};` : `r = uR${id};`}
    }`;
}

export function surfaceMaterial(o: SurfaceOptions, q: Quality): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 1, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide,
    vertexColors: !!o.vertexColors, transparent: !!o.transparent, opacity: o.opacity ?? 1,
  });
  if (o.emissive) {
    mat.emissive = new THREE.Color(o.emissive);
    mat.emissiveIntensity = o.emissiveIntensity ?? 0.5;
    if (o.emissiveMap) mat.emissiveMap = o.emissiveMap;
  }
  const hasA = !!o.surf.nor;
  const hasB = !!o.over?.surf.nor;
  const detiled = hasA && q.texSize > 512;
  const object = o.space === 'object';
  const layerU = (id: string, l: SurfaceLayer) => ({
    [`tM${id}`]: { value: l.surf.map },
    ...(l.surf.nor ? { [`tN${id}`]: { value: l.surf.nor } } : {}),
    [`uS${id}`]: { value: 1 / l.scale },
    [`uG${id}`]: { value: gain(l) },
    [`uR${id}`]: { value: (l.rough ?? 1) * (l.surf.nor ? 1 : 0.85) },
    [`uB${id}`]: { value: l.bump ?? 1 },
  });
  const uniforms: Record<string, THREE.IUniform> = {
    ...layerU('A', o),
    ...(o.over ? layerU('B', o.over) : {}),
    ...(o.mask ? { tMask: { value: o.mask.texture }, uMask: { value: o.mask.rect } } : {}),
    ...(o.cup ? { uCup: { value: new THREE.Vector2(o.cup.x, o.cup.z) } } : {}),
  };
  mat.userData.uniforms = uniforms;
  const f = (n: number) => n.toFixed(4);
  const decl = (id: 'A' | 'B', nor: boolean) =>
    `uniform sampler2D tM${id}; ${nor ? `uniform sampler2D tN${id};` : ''} uniform float uS${id}; uniform vec3 uG${id}; uniform float uR${id}; uniform float uB${id};`;
  const over = o.over;

  const pars = `
    varying vec3 vSP; varying vec3 vSN;
    ${decl('A', hasA)}
    ${over ? decl('B', hasB) : ''}
    ${o.mask ? 'uniform sampler2D tMask; uniform vec4 uMask;' : ''}
    ${o.cup ? 'uniform vec2 uCup;' : ''}
    ${object ? 'uniform mat3 normalMatrix;' : ''}
    vec3 sNormal; float sRough; float sAO;
    ${GLSL_NOISE}`;

  const surface = `
    {
      vec3 sP = vSP;
      vec3 sN = normalize(vSN + vec3(0., 1e-5, 0.));
      ${o.side === THREE.DoubleSide ? 'if (!gl_FrontFacing) sN = -sN;' : ''}
      vec3 c; vec3 n = sN; float r;
      ${sampleLayer('A', o, hasA, detiled)}
      float macro = sFbm(sP.${o.mode && o.mode !== 'top' ? 'xz * .31 + sP.yy * .27' : 'xz * .17'});
      c *= 1. + (macro - .5) * ${f((o.macro ?? 0.35) * 1.6)};
      ${over ? `
      {
        vec3 cA = c, nA = n; float rA = r;
        ${sampleLayer('B', over, hasB, false)}
        float k = 0.;
        ${over.slope ? `k = smoothstep(${f(over.slope[0])}, ${f(over.slope[1])}, 1. - sN.y + (macro - .5) * .16);` : ''}
        ${over.patch ? `k = max(k, smoothstep(${f(over.patch[0])}, ${f(over.patch[1])}, sFbm(sP.xz * ${f(over.patchScale ?? 0.12)} + 31.7)));` : ''}
        ${over.height ? `k = max(k, smoothstep(0., 1., (sP.y + (macro - .5) * ${f(Math.abs(over.height[1] - over.height[0]) * 0.9)} - ${f(over.height[0])}) / ${f(over.height[1] - over.height[0])}));` : ''}
        c = mix(cA, c, k); n = normalize(mix(nA, n, k)); r = mix(rA, r, k);
      }` : ''}
      ${o.snow ? `
      {
        float k = smoothstep(${f(o.snow.up[0])}, ${f(o.snow.up[1])}, n.y + (macro - .5) * .25);
        ${o.snow.from !== undefined ? `k *= smoothstep(${f(o.snow.from)}, ${f(o.snow.to ?? o.snow.from + 1)}, sP.y + (macro - .5) * ${f(((o.snow.to ?? 1) - o.snow.from) * 1.2)});` : ''}
        c = mix(c, vec3(.78, .82, .88) * (.94 + macro * .12), k); r = mix(r, .72, k); n = normalize(mix(n, sN, k * .7));
      }` : ''}
      sAO = 1.;
      ${o.mask ? `
      vec4 mk = texture2D(tMask, (sP.xz - uMask.xy) * uMask.zw);
      sAO = mk.r;` : ''}
      ${o.mow ? `
      {
        // franjas de corte: el pasto peinado hacia un lado u otro refleja distinto según desde dónde se mire
        float st = smoothstep(-.16, .16, sin((sP.x + sP.z) * 2.221441)) * 2. - 1.;
        vec3 V = normalize(cameraPosition - sP);
        c *= 1. + st * (.035 + .13 * dot(V.xz, vec2(.7071))) * ${f(o.mow)};
        ${o.mask ? `
        // borde gastado: más seco y desparejo contra las barandas
        float edge = 1. - smoothstep(.0, .55, mk.g + (sNoise(sP.xz * 5.3) - .5) * .25);
        c = mix(c, c * vec3(1.16, .98, .78) * .86, edge * .55);` : ''}
      }` : ''}
      ${o.cup ? 'c *= mix(.62, 1., smoothstep(.36, .46, distance(sP.xz, uCup)));' : ''}
      ${o.grounded ? `sAO *= mix(.42, 1., smoothstep(0., 1., (sP.y - ${f(o.grounded[0])}) / ${f(o.grounded[1])}));` : ''}
      diffuseColor.rgb *= max(c, vec3(0.));
      sNormal = n; sRough = clamp(r, .04, 1.);
    }`;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 p = vec4(transformed, 1.); vec3 nn = objectNormal;
          #ifdef USE_INSTANCING
            p = instanceMatrix * p; nn = mat3(instanceMatrix) * nn;
          #endif
          ${object ? '' : 'p = modelMatrix * p; nn = mat3(modelMatrix) * nn;'}
          vSP = p.xyz; vSN = nn;
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${pars}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${o.cup ? `if (distance(vSP.xz, uCup) < ${PHYS.cupRadius.toFixed(3)}) discard;` : ''}`)
      .replace('#include <map_fragment>', surface)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * sRough;')
      .replace('#include <normal_fragment_maps>', `normal = normalize(${object ? 'normalMatrix' : 'mat3(viewMatrix)'} * sNormal);`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse *= sAO;
        reflectedLight.indirectSpecular *= sAO;
        reflectedLight.directDiffuse *= mix(1., sAO, .3);`);
  };
  const key = JSON.stringify([
    o.mode, o.turn, o.contrast, o.surf.name, o.space, o.side, hasA, hasB, detiled, o.mow, o.macro, !!o.mask, !!o.cup, o.snow, o.grounded,
    over && [over.mode, over.turn, over.contrast, over.surf.name, over.slope, over.patch, over.patchScale, over.height],
  ]);
  mat.customProgramCacheKey = () => `surf${key}`;
  return mat;
}
