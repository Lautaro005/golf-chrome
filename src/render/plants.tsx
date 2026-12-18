// Vegetación con tarjetas horneadas a partir de plantas reales (src/assets/plants):
//  - árboles y arbustos: 4 cortes verticales en estrella + 4–8 discos horizontales, así tienen
//    volumen desde cualquier ángulo (también desde la vista aérea) con ~50 triángulos;
//  - matas de pasto y flores: tres planos que se abren y eligen su dibujo dentro de un atlas.

import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { usePlant, type PlantName } from './assets';
import type { Quality } from './quality';
import { GLSL_NOISE } from './surface';

/** Reloj compartido para el viento (lo avanza `WindClock`). */
export const WIND = { value: 0 };
export function WindClock() {
  useFrame((_, dt) => {
    WIND.value += Math.min(dt, 0.1);
  });
  return null;
}

/** Una planta: base, altura en unidades, giro y brillo. */
export interface Plant {
  x: number;
  y: number;
  z: number;
  h: number;
  rot: number;
  tint?: number;
  /** Casillero del atlas `meadow`. */
  cell?: number;
}

interface AtlasSpec {
  /** Ancho / alto de la tarjeta. */
  ratio: number;
  /** Altura (0 = base, 1 = punta) de cada disco horizontal, de abajo hacia arriba. */
  discs: number[];
  /** Filas: proporción vertical del atlas que ocupan los cortes verticales. */
  bush?: boolean;
}

const ATLAS: Record<Exclude<PlantName, 'meadow'>, AtlasSpec> = {
  fir: { ratio: 0.6226, discs: [0.1563, 0.2687, 0.3812, 0.4938, 0.6062, 0.7188, 0.8313, 0.9437] },
  fir2: { ratio: 0.5795, discs: [0.1563, 0.2687, 0.3812, 0.4938, 0.6062, 0.7188, 0.8313, 0.9437] },
  jac: { ratio: 1.3346, discs: [0.2969, 0.3906, 0.4844, 0.5781, 0.6719, 0.7656, 0.8594, 0.9531] },
  oak: { ratio: 1.2875, discs: [0.4375, 0.5125, 0.5875, 0.6625, 0.7375, 0.8125, 0.8875, 0.9625] },
  bush: { ratio: 0.9418, discs: [0.2562, 0.4688, 0.6813, 0.8938], bush: true },
  bush2: { ratio: 1.6, discs: [0.2562, 0.4688, 0.6813, 0.8938], bush: true },
};

const templates = new Map<string, THREE.BufferGeometry>();

/** Plantilla de altura 1 con la base en el origen. */
function plantTemplate(name: Exclude<PlantName, 'meadow'>): THREE.BufferGeometry {
  const hit = templates.get(name);
  if (hit) return hit;
  const { ratio, discs, bush } = ATLAS[name];
  const pos: number[] = [];
  const nor: number[] = [];
  const face: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const crownY = bush ? 0.35 : (discs[0] + discs[discs.length - 1]) / 2 - 0.08;
  const bent = new THREE.Vector3();
  const push = (x: number, y: number, z: number, u: number, v: number, f: THREE.Vector3) => {
    pos.push(x, y, z);
    // normal "esférica": la copa se ilumina como un volumen y no como planos sueltos
    bent.set(x / ratio, (y - crownY) * 0.9 + 0.22, z / ratio).normalize();
    nor.push(bent.x, bent.y, bent.z);
    face.push(f.x, f.y, f.z);
    uv.push(u, v);
  };
  const f = new THREE.Vector3();
  const W = ratio / 2;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    f.set(Math.sin(a), 0, Math.cos(a));
    const rx = Math.cos(a);
    const rz = -Math.sin(a);
    const u0 = i / 4;
    const rows = 4;
    const base = pos.length / 3;
    for (let r = 0; r <= rows; r++) {
      const y = r / rows;
      const v = 0.5 + y * 0.5;
      push(-rx * W, y, -rz * W, u0 + 0.002, v, f);
      push(rx * W, y, rz * W, u0 + 0.248, v, f);
    }
    for (let r = 0; r < rows; r++) {
      const b = base + r * 2;
      idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }
  }
  f.set(0, 1, 0);
  discs.forEach((y, i) => {
    const colI = i % 4;
    const row = Math.floor(i / 4);
    const rowsH = bush ? 0.5 : 0.25;
    const vTop = 0.5 - row * rowsH;
    const b = pos.length / 3;
    const u0 = colI / 4 + 0.002;
    const u1 = colI / 4 + 0.248;
    // "arriba" de la imagen = −z
    push(-W, y, W, u0, vTop - rowsH + 0.002, f);
    push(W, y, W, u1, vTop - rowsH + 0.002, f);
    push(W, y, -W, u1, vTop - 0.002, f);
    push(-W, y, -W, u0, vTop - 0.002, f);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  templates.set(name, g);
  return g;
}

let quadTemplate: THREE.BufferGeometry | null = null;
/** Mata de 1×1 para el atlas de 8×4 casilleros: tres planos en triángulo que se abren hacia
 *  afuera, así también se ve bien mirada desde arriba. */
function tuftTemplate(): THREE.BufferGeometry {
  if (quadTemplate) return quadTemplate;
  const pos: number[] = [];
  const nor: number[] = [];
  const face: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const LEAN = 0.5;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    const [ox, oz] = [Math.sin(a), Math.cos(a)];
    const b = pos.length / 3;
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      const out = 0.06 + y * Math.sin(LEAN);
      pos.push(oz * x + ox * out, y * Math.cos(LEAN), -ox * x + oz * out);
      nor.push(ox * 0.3, 0.95, oz * 0.3);
      face.push(ox * Math.cos(LEAN), -Math.sin(LEAN), oz * Math.cos(LEAN));
      uv.push(x + 0.5, y);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  quadTemplate = g;
  return g;
}

interface FoliageOptions {
  color?: string;
  /** Multiplicador de brillo (las fotos horneadas salen más oscuras que el pasto). */
  gain?: number;
  /** Amplitud del viento en la punta, en proporción a la altura. */
  wind: number;
  /** Distancia a la cámara en la que se desvanece para no tapar la pelota. */
  fade: [number, number];
  /** Cuánta luz del sol dejan pasar las hojas. */
  glow?: number;
  cells?: boolean;
  /** Nieve en lo que mira hacia arriba (0–1). */
  snow?: number;
  /** Se achica hasta desaparecer entre estas distancias (pasto). */
  far?: [number, number];
}

function foliageMaterial(map: THREE.Texture, o: FoliageOptions): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(o.color ?? '#e8ffdc').multiplyScalar(o.gain ?? 1.7), alphaTest: 0.34, side: THREE.DoubleSide, roughness: 0.85 });
  const f = (n: number) => n.toFixed(3);
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = WIND;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aFace; ${o.cells ? 'attribute float aCell;' : ''}
        uniform float uWind; varying vec3 vFaceW; varying vec3 vPW; varying float vUp; varying float vIn;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        ${o.cells ? 'vMapUv = (vec2(mod(aCell, 8.), 3. - floor(aCell / 8.)) + mix(vec2(.02), vec2(.98), uv)) / vec2(8., 4.);' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip = vec3(0.);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        ${o.far ? `transformed *= 1. - smoothstep(${f(o.far[0])}, ${f(o.far[1])}, distance((modelMatrix * vec4(ip, 1.)).xyz, cameraPosition));` : ''}
        {
          float ph = ip.x * .37 + ip.z * .29, hk = transformed.y * transformed.y;
          float gust = sin(uWind * .9 + ph * .3) * .5 + .7;
          transformed.x += (sin(uWind * 1.6 + ph) * .65 + sin(uWind * 3.7 + ph * 1.9 + transformed.y * 3.) * .35) * gust * hk * ${f(o.wind)};
          transformed.z += cos(uWind * 1.3 + ph * 1.2) * gust * hk * ${f(o.wind * 0.6)};
        }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 p = vec4(transformed, 1.); vec3 fn = aFace;
          #ifdef USE_INSTANCING
            p = instanceMatrix * p; fn = mat3(instanceMatrix) * fn;
          #endif
          vPW = (modelMatrix * p).xyz; vFaceW = mat3(modelMatrix) * fn; vUp = position.y; vIn = length(position.xz);
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFaceW; varying vec3 vPW; varying float vUp; varying float vIn;' + (o.snow ? GLSL_NOISE : ''))
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float camD = distance(vPW, cameraPosition);
        if (camD < ${f(o.fade[1])}) {
          float k = clamp((camD - ${f(o.fade[0])}) / ${f(o.fade[1] - o.fade[0])}, 0., 1.);
          if (k < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
        }`)
      .replace('#include <alphatest_fragment>', `
        {
          // una tarjeta vista de canto no se dibuja, y de lejos se compensa lo que las mipmaps afinan
          float fe = abs(dot(normalize(vFaceW), normalize(cameraPosition - vPW)));
          vec2 px = vMapUv * vec2(textureSize(map, 0));
          vec2 dx = dFdx(px), dy = dFdy(px);
          float lod = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy))));
          diffuseColor.a *= (1. + lod * .3) * smoothstep(.0, ${o.cells ? '.1' : '.24'}, fe);
        }
        #include <alphatest_fragment>
        ${o.cells
          ? 'diffuseColor.rgb *= mix(.6, 1.15, smoothstep(0., .5, vUp));'
          // hacia adentro de la copa llega menos luz
          : 'diffuseColor.rgb *= mix(.5, 1.12, smoothstep(.03, .4, vIn + max(vUp - .55, 0.) * .8));'}
        ${o.snow ? `{
          // nieve sobre las ramas: donde arriba de la rama ya no hay nada, y en manchas en las copas
          float above = texture2D(map, vMapUv + vec2(0., .0055)).a;
          float flat1 = abs(normalize(vFaceW).y);
          float load = max((1. - smoothstep(.15, .75, above)) * (1. - flat1), flat1 * smoothstep(.42, .6, sNoise(vPW.xz * 1.7)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .84, .9), clamp(load * ${f(o.snow)} + ${f(o.snow * 0.12)}, 0., 1.));
        }` : ''}`)
      // la normal ya viene "doblada": no se da vuelta en la cara de atrás
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          float back = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.), 2.5);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1., .5) * directionalLights[0].color * (back * .3 + .035) * ${f(o.glow ?? 1)};
        }
        #endif`);
  };
  m.customProgramCacheKey = () => `foliage${JSON.stringify([o.wind, o.fade, o.glow, o.cells, o.snow, o.far])}`;
  return m;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const P = new THREE.Vector3();
const C = new THREE.Color();

function fill(mesh: THREE.InstancedMesh, items: Plant[], sink: number) {
  items.forEach((p, i) => {
    E.set(0, p.rot, 0);
    mesh.setMatrixAt(i, M.compose(P.set(p.x, p.y - p.h * sink, p.z), Q.setFromEuler(E), S.setScalar(p.h)));
    const t = p.tint ?? 1;
    // más claro = más amarillento, más oscuro = más frío
    mesh.setColorAt(i, C.setRGB(t * (0.96 + (t - 1) * 0.5), t, t * (0.98 - (t - 1) * 0.6)));
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** Arboleda o arbustos de una especie. */
export function Trees({ plant, items, q, color, gain, snow, fade = [4, 9], wind = 0.02, glow }: {
  plant: Exclude<PlantName, 'meadow'>;
  items: Plant[];
  q: Quality;
  color?: string;
  gain?: number;
  snow?: number;
  fade?: [number, number];
  wind?: number;
  glow?: number;
}) {
  const map = usePlant(plant, q);
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => plantTemplate(plant), [plant]);
  const material = useMemo(() => foliageMaterial(map, { color, gain, snow, fade, wind, glow }), [map, color, gain, snow, fade[0], fade[1], wind, glow]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (ref.current) fill(ref.current, items, 0.02);
  }, [items]);
  if (!items.length) return null;
  return <instancedMesh key={items.length} ref={ref} args={[geometry, material, items.length]} castShadow={q.shadowMap > 0} frustumCulled={false} />;
}

/** Matas de pasto, flores y yuyos (atlas `meadow`, casilleros 0–31). */
export function Meadow({ items, q, color, far, wind = 0.12, shadows = false }: { items: Plant[]; q: Quality; color?: string; far?: [number, number]; wind?: number; shadows?: boolean }) {
  const map = usePlant('meadow', q);
  const mesh = useMemo(() => {
    const g = tuftTemplate().clone();
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(Float32Array.from(items, (p) => p.cell ?? 0), 1));
    const m = new THREE.InstancedMesh(g, foliageMaterial(map, { color, wind, fade: [0.4, 1.2], cells: true, glow: 1.6, far }), Math.max(1, items.length));
    fill(m, items, 0.03);
    m.frustumCulled = false;
    m.receiveShadow = q.shadowMap > 0;
    m.castShadow = shadows && q.shadowMap > 0;
    return m;
  }, [items, map, q, color, wind, shadows, far?.[0], far?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length) return null;
  return <primitive object={mesh} />;
}
