// Cielo, sol, luz ambiente (IBL) y bruma. El cielo es una foto HDR comprimida a WebP
// (`src/assets/sky`, sólo la mitad de arriba; Reinhard inverso al leerla) y de ahí sale también
// la luz ambiente y los reflejos. Órbita usa una nebulosa generada por shader.

import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useSceneActive } from './active';
import { useSkyTexture } from './assets';
import type { Quality } from './quality';
import { GLSL_NOISE } from './surface';
import type { ThemePalette } from './theme';

/** Dirección hacia el sol (de la cancha al sol). */
export function sunDirection(theme: ThemePalette, elevation = theme.light.elevation): THREE.Vector3 {
  const el = THREE.MathUtils.degToRad(elevation);
  const az = THREE.MathUtils.degToRad(theme.light.azimuth);
  return new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
}

// Bruma: exponencial suave y más cálida hacia el sol (reemplaza la de three para todos los materiales).
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - pow( max( fogDensity * vFogDepth, 0.0 ), 1.45 ) );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 fogC = fogColor;
  #ifdef STANDARD
    #if NUM_DIR_LIGHTS > 0
      float fogSun = pow( max( dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ), 0.0 ), 6.0 );
      fogC *= mix( vec3( 1.0 ), directionalLights[ 0 ].color * 0.22 + 0.75, fogSun * 0.6 );
    #endif
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
  // un solo píxel inválido (NaN) y el brillo del posprocesado deja toda la pantalla negra
  gl_FragColor.rgb = min( max( gl_FragColor.rgb, vec3( 0.0 ) ), vec3( 50.0 ) );
#endif
`;

const SKY_VERT = /* glsl */ `
varying vec3 vD;
uniform bool uInfinite;
void main(){
  vD = position;
  if (uInfinite) {
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position.z = gl_Position.w * .99999;
  } else gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const PHOTO = /* glsl */ `
uniform sampler2D uMap; uniform float uTurn;
vec3 skyColor(vec3 d){
  float u = atan(d.z, d.x) * .15915494 + .5 + uTurn;
  float v = asin(clamp(d.y, 0., 1.)) * .63661977;
  vec3 c = texture2D(uMap, vec2(u, clamp(v, .001, .999))).rgb;
  c = c * c * (c * .305306011 + .682171111) + c * .012522878; // sRGB → lineal
  float m = max(c.r, max(c.g, c.b));
  return c / (1. - min(m, .94)) * min(1., .94 / max(m, .001));
}`;

const NEBULA = /* glsl */ `
float n3(vec3 p){ return sNoise(p.xy * 1.1 + p.z * 3.1) * .5 + sNoise(p.yz * 1.3 - p.x * 2.7) * .5; }
float f3(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += n3(p) * a; p = p.zxy * 2.03 + 1.7; a *= .5; } return s; }
vec3 skyColor(vec3 d){
  vec3 w = d + (vec3(f3(d * 1.7), f3(d * 1.7 + 5.2), f3(d * 1.7 + 9.1)) - .5) * 1.1;
  float a = smoothstep(.42, .86, f3(w * 1.5 + 2.));
  float b = smoothstep(.46, .9, f3(w * 2.2 + 11.));
  float dust = smoothstep(.45, .75, f3(w * 2.9 + 23.));
  float bd = dot(d, normalize(vec3(.35, .82, -.45))) * 2.1; float band = exp(-bd * bd);
  vec3 c = vec3(.0045, .0055, .013);
  c += vec3(.16, .045, .24) * a * (.25 + band) + vec3(.02, .13, .22) * b * (.2 + band * .9);
  c += vec3(.42, .16, .12) * pow(max(a * b, 0.), 1.4) * band * 1.4;
  c *= mix(1., .28, dust * band);
  // estrellas: dos tamaños, con color según temperatura
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 90. : 210.;
    vec3 q = abs(d); vec2 uv = q.x > q.y && q.x > q.z ? d.yz / d.x : q.y > q.z ? d.xz / d.y : d.xy / d.z;
    vec2 g = uv * s + float(k) * 37.; vec2 id = floor(g);
    float h = sHash(id + (q.x > q.y && q.x > q.z ? 3. : q.y > q.z ? 17. : 29.));
    if (h > (k == 0 ? .965 : .93)) {
      vec2 o = vec2(sHash(id + 5.), sHash(id + 9.)) * .6 + .2;
      float m = smoothstep(.16, .0, length(fract(g) - o));
      c += m * mix(vec3(1., .72, .5), vec3(.65, .8, 1.), sHash(id + 2.)) * pow(fract(h * 91.7), 3.) * (k == 0 ? 5. : 1.6) * (1. - dust * band * .7);
    }
  }
  return c;
}`;

function skyMaterial(theme: ThemePalette, tex: THREE.Texture | null, env: boolean) {
  const sun = sunDirection(theme, theme.light.disc);
  const fog = new THREE.Color(...theme.fog.color);
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false, toneMapped: !env,
    uniforms: {
      uInfinite: { value: !env },
      uMap: { value: tex },
      uTurn: { value: theme.light.skySun === undefined ? 0 : theme.light.skySun - (theme.light.azimuth / 360 + 0.5) },
      uSun: { value: sun },
      uSunC: { value: new THREE.Color(theme.light.color) },
      uFog: { value: fog },
      uHaze: { value: theme.fog.haze },
      uGround: { value: new THREE.Color(theme.light.bounce) },
      uGain: { value: theme.light.sky },
    },
    vertexShader: SKY_VERT,
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uSunC, uFog, uGround; uniform float uHaze, uGain;
      ${GLSL_NOISE}
      ${tex ? PHOTO : NEBULA}
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyColor(vec3(d.x, max(d.y, 0.), d.z)${tex ? '' : ' * vec3(1.) + vec3(0., min(d.y, 0.), 0.)'}) * uGain;
        ${env
          // para la luz ambiente: sin el disco (esa luz ya la da el sol) y con el rebote del suelo
          ? 'c = min(c, vec3(4.)); c = mix(c, uGround, smoothstep(.02, -.06, d.y));'
          : `c = mix(c, uFog, uHaze * exp(-max(d.y, 0.) * 9.));
             float s = max(dot(d, uSun), 0.);
             c += uSunC * (pow(s, 900.) * 3. + pow(s, 60.) * .16 + pow(s, 8.) * .05) * ${theme.style === 'neon' ? '.35' : '1.'};
             c += (sHash(gl_FragCoord.xy) - .5) * .006 * (c + .15);`}
        gl_FragColor = vec4(min(max(c, vec3(0.)), vec3(50.)), 1.);
        #include <tonemapping_fragment>
        ${env ? '' : '#include <colorspace_fragment>'}
      }`,
  });
}

function PhotoSky({ theme, q }: { theme: ThemePalette; q: Quality }) {
  return <SkyWith theme={theme} tex={useSkyTexture(theme.id, q)} />;
}

const dome = new THREE.SphereGeometry(10, 48, 24);

/** Mapa de entorno de cada cielo: se calcula una vez por canvas y sirve para todos los hoyos del mapa. */
const environments = new WeakMap<THREE.WebGLRenderer, Map<string, THREE.Texture>>();
function environment(gl: THREE.WebGLRenderer, theme: ThemePalette, tex: THREE.Texture | null): THREE.Texture {
  let all = environments.get(gl);
  if (!all) environments.set(gl, (all = new Map()));
  const key = `${theme.id}|${tex?.uuid ?? ''}`;
  let env = all.get(key);
  if (!env) {
    const mat = skyMaterial(theme, tex, true);
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(dome, mat));
    const pm = new THREE.PMREMGenerator(gl);
    env = pm.fromScene(s, 0, 0.1, 100).texture;
    all.set(key, env);
    pm.dispose();
    mat.dispose();
  }
  return env;
}

function SkyWith({ theme, tex }: { theme: ThemePalette; tex: THREE.Texture | null }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const mat = useMemo(() => skyMaterial(theme, tex, false), [theme, tex]);
  // luz ambiente y reflejos a partir del mismo cielo, mientras esta escena sea la que se ve
  const active = useSceneActive();
  useLayoutEffect(() => {
    const env = environment(gl, theme, tex);
    if (!active) return;
    scene.environment = env;
    scene.environmentIntensity = theme.light.ambient;
    return () => {
      if (scene.environment === env) scene.environment = null;
    };
  }, [active, gl, scene, theme, tex]);
  useEffect(() => () => mat.dispose(), [mat]);
  return <mesh geometry={dome} material={mat} renderOrder={-10} frustumCulled={false} />;
}

export function Sky({ theme, q }: { theme: ThemePalette; q: Quality }) {
  return theme.light.skySun === undefined ? <SkyWith theme={theme} tex={null} /> : <PhotoSky theme={theme} q={q} />;
}

const fwd = new THREE.Vector3();
const focus = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();

/**
 * Sol con sombras nítidas: en vez de repartir el mapa de sombras por todo el hoyo, sigue lo que
 * mira la cámara y se agranda sólo cuando la cámara se aleja (vista aérea, menú).
 */
export function Sun({ theme, center, size, q }: { theme: ThemePalette; center: [number, number, number]; size: number; q: Quality }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const dir = useMemo(() => sunDirection(theme), [theme]);
  const last = useRef(0);
  // el mapa de sombras es lo que más memoria de video ocupa: las escenas guardadas no lo necesitan
  const active = useSceneActive();
  useEffect(() => {
    const l = light.current;
    if (active || !l) return;
    l.shadow.map?.dispose();
    l.shadow.map = null;
  }, [active]);
  useFrame(({ camera }) => {
    const l = light.current;
    if (!l) return;
    camera.getWorldDirection(fwd);
    // punto de la cancha que está en el centro de la pantalla
    const t = fwd.y < -0.05 ? (center[1] - camera.position.y) / fwd.y : 20;
    const dist = Math.min(size * 1.6 + 20, Math.max(4, t));
    focus.copy(camera.position).addScaledVector(fwd, dist);
    const want = Math.min(size * 0.75 + 10, Math.max(15, dist * 0.95 + 8));
    // se agranda por escalones para que los bordes de las sombras no titilen
    const half = Math.pow(1.3, Math.ceil(Math.log(want) / Math.log(1.3)));
    if (half !== last.current) {
      last.current = half;
      const c = l.shadow.camera;
      c.left = c.bottom = -half;
      c.right = c.top = half;
      c.updateProjectionMatrix();
    }
    right.set(dir.z, 0, -dir.x).normalize();
    up.crossVectors(dir, right);
    const texel = (half * 2) / Math.max(512, q.shadowMap);
    const a = Math.round(focus.dot(right) / texel) * texel;
    const b = Math.round(focus.dot(up) / texel) * texel;
    const c = focus.dot(dir);
    focus.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(dir, c);
    target.position.copy(focus);
    target.updateMatrixWorld();
    l.position.copy(focus).addScaledVector(dir, 90);
  });
  return (
    <>
      <primitive object={target} />
      <directionalLight
        key={q.shadowMap}
        ref={light}
        color={theme.light.color}
        intensity={theme.light.intensity}
        target={target}
        castShadow={q.shadowMap > 0}
        shadow-mapSize={[q.shadowMap || 512, q.shadowMap || 512]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
        shadow-radius={q.id === 'ultra' ? 2.5 : 1.8}
        shadow-camera-near={1}
        shadow-camera-far={220}
      />
      {/* sin sombras en tiempo real, un relleno suave para que el relieve no quede plano */}
      {!q.shadowMap && <hemisphereLight args={['#ffffff', theme.light.bounce, 0.25]} />}
    </>
  );
}
