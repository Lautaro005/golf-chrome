// Escenario "Órbita": la cancha es una estación en el espacio, con un gigante gaseoso con
// anillos, una luna y un cinturón de asteroides. El cielo (nebulosa y estrellas) está en `sky.tsx`.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HoleLayout } from '../../game/levels/layout';
import { useSurfs } from '../assets';
import type { Quality } from '../quality';
import { sunDirection } from '../sky';
import { GLSL_NOISE, surfaceMaterial } from '../surface';
import type { ThemePalette } from '../theme';
import { fbm2 } from './noise';
import { rng } from './util';

const VERT = /* glsl */ `
varying vec3 vO; varying vec3 vN; varying vec3 vW;
void main(){
  vO = position; vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** Gigante gaseoso: bandas que se deforman entre sí, tormentas, noche y atmósfera fina en el borde. */
function GasGiant({ position, radius, sun }: { position: [number, number, number]; radius: number; sun: THREE.Vector3 }) {
  const { planet, ring } = useMemo(() => {
    const planet = new THREE.ShaderMaterial({
      uniforms: { uSun: { value: sun }, uT: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: `varying vec3 vO, vN, vW; uniform vec3 uSun; uniform float uT;
        ${GLSL_NOISE}
        void main(){
          vec3 o = normalize(vO); float lat = o.y; float lon = atan(o.z, o.x);
          vec2 p = vec2(cos(lon), sin(lon));
          float flow = sFbm(vec2(p.x * 3. + p.y * 2.2 + uT * .02, lat * 9.)) - .5;
          float fine = sFbm(vec2(p.x * 9. + p.y * 7. + lat * 5., lat * 26. + flow * 3.)) - .5;
          float b = lat * 11. + flow * 1.5 + fine * .55;
          float k = sin(b) * .5 + .5, k2 = sin(b * 2.3 + 1.2) * .5 + .5;
          vec3 c = mix(vec3(.34, .12, .2), vec3(.78, .46, .4), k);
          c = mix(c, vec3(.9, .74, .62), k2 * .45);
          c = mix(c, vec3(.2, .09, .24), smoothstep(.55, 1., abs(lat)) * .8);
          // gran tormenta ovalada
          vec2 s = vec2(atan(sin(lon - 2.2), cos(lon - 2.2)), (lat + .28) * 2.1);
          float st = length(s * vec2(1., 1.6)); float sw = sin(st * 34. + flow * 8.) * .5 + .5;
          c = mix(c, mix(vec3(.75, .28, .2), vec3(.95, .7, .55), sw), smoothstep(.26, .18, st) * .85);
          vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN); float nl = dot(N, uSun);
          float day = smoothstep(-.12, .55, nl);
          float rim = pow(1. - clamp(dot(N, V), 0., 1.), 2.6);
          vec3 col = c * (.012 + day * 1.5) * (1. - rim * .55);
          col += vec3(.62, .38, 1.) * rim * (smoothstep(-.35, .5, nl) * .9 + .02);
          gl_FragColor = vec4(col, 1.);
          ${OUT}
        }`,
    });
    const ring = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      uniforms: { uSun: { value: sun }, uC: { value: new THREE.Vector3(...position) }, uR: { value: radius } },
      vertexShader: VERT,
      fragmentShader: `varying vec3 vO, vW; uniform vec3 uSun, uC; uniform float uR;
        ${GLSL_NOISE}
        void main(){
          float r = length(vO.xy) / uR;
          float t = (r - 1.32) / .95;
          float a = (.25 + .75 * sNoise(vec2(r * 46., 1.))) * (.4 + .6 * sNoise(vec2(r * 170., 4.)));
          a *= smoothstep(0., .06, t) * smoothstep(1., .8, t) * (1. - .85 * smoothstep(.02, .0, abs(t - .62) - .018));
          // sombra del planeta sobre los anillos
          vec3 d = vW - uC; float along = dot(d, uSun); float off = length(d - uSun * along);
          float lit = along < 0. ? smoothstep(uR * .96, uR * 1.04, off) : 1.;
          gl_FragColor = vec4(mix(vec3(.62, .44, .42), vec3(.9, .82, .78), sNoise(vec2(r * 21., 9.))) * (.03 + lit * .85), a * .85);
          ${OUT}
        }`,
    });
    return { planet, ring };
  }, [position, radius, sun]);
  useFrame(({ clock }) => {
    planet.uniforms.uT.value = clock.elapsedTime;
  });
  return (
    <group position={position} rotation={[0.42, 0.2, 0.3]}>
      <mesh material={planet}>
        <sphereGeometry args={[radius, 96, 64]} />
      </mesh>
      <mesh material={ring} rotation-x={Math.PI / 2}>
        <ringGeometry args={[radius * 1.32, radius * 2.27, 160, 1]} />
      </mesh>
    </group>
  );
}

function asteroidGeometry(seed: number, detail: number) {
  const base = new THREE.IcosahedronGeometry(1, detail);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const g = mergeVertices(base);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  const r = rng(seed * 131 + 7);
  // cráteres: hoyitos con borde levantado
  const craters = Array.from({ length: 9 }, () => ({ c: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), s: 0.18 + r() * 0.34 }));
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let h = 0.72 + fbm2(v.x * 1.3 + v.y * 0.8 + seed * 5.1, v.z * 1.3 - v.y * 0.7 + seed * 2.3, 4) * 0.56;
    for (const { c, s } of craters) {
      const d = v.distanceTo(c) / s;
      if (d < 1.4) h += d < 1 ? -(1 - d * d) * s * 0.42 : (1 - (d - 1) / 0.4) * s * 0.09;
    }
    pos.setXYZ(i, v.x * h, v.y * h * 0.8, v.z * h);
  }
  g.computeVertexNormals();
  return g;
}

function Asteroids({ center, size, q, theme }: { center: [number, number, number]; size: number; q: Quality; theme: ThemePalette }) {
  const surfs = useSurfs(['moon', 'greyCliff'] as const, q);
  const ref = useRef<THREE.Group>(null);
  const meshes = useMemo(() => {
    const mat = surfaceMaterial({ surf: surfs.greyCliff, scale: 3.2, mode: 'tri', space: 'object', tint: '#6e6a78', tintMix: 0.75, macro: 0.8, bump: 1.6 }, q);
    const r = rng(77);
    const R = size * 0.75 + 12;
    const per = Math.round(26 * q.scatter);
    const o = new THREE.Object3D();
    return [1, 2, 3].map((k) => {
      const m = new THREE.InstancedMesh(asteroidGeometry(k, q.cliffDetail > 1 ? 14 : 7), mat, per);
      for (let i = 0; i < per; i++) {
        const a = r() * Math.PI * 2;
        const d = R + r() ** 1.4 * 80;
        o.position.set(Math.cos(a) * d, (r() - 0.55) * (14 + d * 0.25), Math.sin(a) * d);
        o.rotation.set(r() * 6.28, r() * 6.28, r() * 6.28);
        o.scale.setScalar(0.3 + r() ** 3 * 5.5);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.frustumCulled = false;
      return m;
    });
  }, [surfs, q, size]);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += Math.min(dt, 0.1) * 0.006;
  });
  const moon = useMemo(() => surfaceMaterial({ surf: surfs.moon, scale: 9, mode: 'tri', space: 'object', tint: '#8f8a86', tintMix: 0.6, macro: 1, bump: 1.4 }, q), [surfs, q]);
  return (
    <>
      <group ref={ref} position={center}>
        {meshes.map((m, i) => (
          <primitive key={i} object={m} />
        ))}
      </group>
      <mesh position={[center[0] + 150, center[1] + 58, center[2] + 70]} material={moon}>
        <sphereGeometry args={[15, 64, 48]} />
      </mesh>
      <pointLight position={[center[0], center[1] + 14, center[2]]} color={theme.boost} intensity={40} distance={size + 20} decay={1.6} />
    </>
  );
}

export function OrbitaScenery({ layout, theme, q }: { layout: HoleLayout; theme: ThemePalette; q: Quality }) {
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, (layout.minY + layout.maxY) / 2, layout.d / 2], [layout]);
  const giant = useMemo<[number, number, number]>(() => [center[0] - 190, center[1] + 22, center[2] - 260], [center]);
  const sun = useMemo(() => sunDirection(theme), [theme]);
  return (
    <group>
      {/* luz reflejada por el planeta: rellena las caras que no miran al sol */}
      <hemisphereLight args={['#8fa0ff', '#c07ab8', 0.9]} />
      <GasGiant position={giant} radius={74} sun={sun} />
      <Asteroids center={center} size={Math.max(layout.w, layout.d)} q={q} theme={theme} />
    </group>
  );
}
