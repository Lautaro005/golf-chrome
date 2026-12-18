// Luz guía del tutorial: aro que brilla en el pasto, haz de luz suave con motas que suben y una
// flecha que flota, en view.beacon.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { groundY, type HoleLayout } from '../game/levels/layout';
import { view } from './viewState';

const COLOR = new THREE.Color('#7dff8a');

/** Haz: se apaga hacia arriba y hacia los bordes de la silueta, con vetas que giran despacio. */
function beamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uC: { value: COLOR } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vE;
      void main() {
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vE = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT; uniform vec3 uC;
      varying vec2 vUv; varying vec3 vN; varying vec3 vE;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        float a = vUv.x * 6.2832;
        float face = abs(dot(normalize(vN.xz + vec2(1e-5)), normalize(vE.xz + vec2(1e-5))));
        float fade = clamp(1. - vUv.y, 0., 1.);
        float streak = .72 + .28 * sin(a * 5. + uT * .5) * sin(a * 8. - uT * .33);
        // motas que suben
        vec2 g = vec2(vUv.x * 34., vUv.y * 13. - uT * .45);
        vec2 id = floor(g); vec2 f = fract(g) - .5;
        float m = h(id);
        float mote = step(.86, m) * smoothstep(.16, .0, length(f - (m - .93) * 3.)) * fade * 1.6;
        float k = face * face * fade * fade * streak * .95 + face * mote;
        gl_FragColor = vec4(uC * k, k);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Aro de luz sobre el pasto (degradé radial, sin bordes duros). */
function glowTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.76, 'rgba(255,255,255,1)');
  grad.addColorStop(0.82, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}

export function TutorialBeacon({ layout }: { layout: HoleLayout }) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const arrow = useRef<THREE.Mesh>(null);
  const target = useMemo(() => new THREE.Vector3(), []);
  const beam = useMemo(beamMaterial, []);
  const glow = useMemo(glowTexture, []);
  const first = useRef(true);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const b = view.beacon;
    if (!b) {
      g.visible = false;
      first.current = true;
      return;
    }
    g.visible = true;
    target.set(b.x, (groundY(layout, b.x, b.z) ?? layout.start.y) + 0.02, b.z);
    if (first.current) {
      g.position.copy(target);
      first.current = false;
    } else g.position.lerp(target, 1 - Math.exp(-Math.min(dt, 0.05) * 4));
    const t = clock.elapsedTime;
    beam.uniforms.uT.value = t;
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(t * 2.6) * 0.05);
    if (arrow.current) {
      arrow.current.position.y = 2.1 + Math.sin(t * 2.4) * 0.2;
      arrow.current.rotation.y = t * 1.2;
    }
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.05} renderOrder={5}>
        <planeGeometry args={[4.2, 4.2]} />
        <meshBasicMaterial color={COLOR} map={glow} transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position-y={2.9} renderOrder={6} material={beam}>
        <cylinderGeometry args={[1.75, 1.55, 5.8, 48, 1, true]} />
      </mesh>
      <mesh ref={arrow} rotation-x={Math.PI} position-y={2.1} renderOrder={7}>
        <coneGeometry args={[0.34, 0.62, 4]} />
        <meshStandardMaterial color={COLOR} emissive={COLOR} emissiveIntensity={0.7} roughness={0.35} flatShading />
      </mesh>
    </group>
  );
}
