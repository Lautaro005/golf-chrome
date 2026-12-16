// Luz guía del tutorial: anillo en el piso + haz de luz + flecha que flota, en view.beacon.

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { groundY, type HoleLayout } from '../game/levels/layout';
import { view } from './viewState';

const COLOR = '#7dff8a';

function beamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function TutorialBeacon({ layout }: { layout: HoleLayout }) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const arrow = useRef<THREE.Mesh>(null);
  const target = useMemo(() => new THREE.Vector3(), []);
  const beamMap = useMemo(beamTexture, []);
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
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
    if (arrow.current) arrow.current.position.y = 2.2 + Math.sin(t * 2.4) * 0.25;
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.04} renderOrder={5}>
        <ringGeometry args={[1.45, 1.7, 56]} />
        <meshBasicMaterial color={COLOR} transparent opacity={0.95} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} renderOrder={4}>
        <circleGeometry args={[1.45, 56]} />
        <meshBasicMaterial color={COLOR} transparent opacity={0.14} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position-y={3.2} renderOrder={6}>
        <cylinderGeometry args={[1.1, 1.55, 6.4, 40, 1, true]} />
        <meshBasicMaterial color={COLOR} alphaMap={beamMap} transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={arrow} rotation-x={Math.PI} position-y={2.2} renderOrder={7}>
        <coneGeometry args={[0.32, 0.6, 24]} />
        <meshBasicMaterial color={COLOR} toneMapped={false} />
      </mesh>
    </group>
  );
}
