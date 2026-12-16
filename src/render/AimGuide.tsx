// Flecha de apuntado sobre el piso (dirección = cámara, largo/color = potencia).

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PHYS } from '../game/constants';
import { groundY, type HoleLayout } from '../game/levels/layout';
import type { ClientController } from '../game/match/ClientController';
import { meterPower } from './controls';
import { view, aimDir } from './viewState';

const DOTS = 8;

export function powerColor(p: number): THREE.Color {
  const c = new THREE.Color();
  if (p < 0.5) c.setRGB(0.3 + p * 1.4, 1, 0.35);
  else c.setRGB(1, 1 - (p - 0.5) * 1.6, 0.25);
  return c;
}

/** Siempre visible (depthTest off): en pendientes o detrás de un desnivel la guía no se esconde bajo el piso. */
export function AimGuide({ client, layout }: { client: ClientController; layout: HoleLayout }) {
  const group = useRef<THREE.Group>(null);
  const shaft = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Mesh>(null);
  const dots = useRef<THREE.InstancedMesh>(null);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, toneMapped: false }), []);
  const dotMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, toneMapped: false }), []);
  const o = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }) => {
    const g = group.current;
    const me = client.me;
    if (!g || !me) return;
    const b = client.latestBall(me.slot);
    if (!view.canShoot || !b || view.overview) {
      g.visible = false;
      return;
    }
    g.visible = true;
    if (view.aim.charging && view.aim.source === 'key') view.aim.power = meterPower(performance.now());
    const { dx, dz } = aimDir();
    g.position.set(b.x, b.y - PHYS.ballRadius + 0.03, b.z);
    g.rotation.y = Math.atan2(dx, dz);
    const p = view.aim.charging ? Math.max(0.02, view.aim.source === 'swing' ? view.aim.pull : view.aim.power) : 0;
    const len = 0.4 + p * 3.6;
    if (shaft.current && head.current) {
      shaft.current.visible = head.current.visible = view.aim.charging;
      shaft.current.scale.set(1, len, 1);
      shaft.current.position.z = 0.32 + len / 2;
      head.current.position.z = 0.32 + len + 0.16;
      mat.color.copy(powerColor(p));
    }
    // guía punteada cuando no se está cargando
    const m = dots.current;
    if (m) {
      m.visible = !view.aim.charging;
      const phase = (clock.elapsedTime * 1.2) % 1;
      for (let i = 0; i < DOTS; i++) {
        const d = 0.45 + (i + phase) * 0.36;
        // cada punto apoya sobre el piso real (sigue rampas y lomas)
        const gy = groundY(layout, b.x + dx * d, b.z + dz * d);
        o.position.set(0, gy === null ? 0 : gy + 0.03 - g.position.y, d);
        o.rotation.set(-Math.PI / 2, 0, 0);
        o.scale.setScalar(1 - i * 0.09);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={shaft} rotation-x={-Math.PI / 2} material={mat} renderOrder={10}>
        <planeGeometry args={[0.2, 1]} />
      </mesh>
      <mesh ref={head} rotation-x={-Math.PI / 2} material={mat} renderOrder={10}>
        <circleGeometry args={[0.32, 3, -Math.PI / 2]} />
      </mesh>
      <instancedMesh ref={dots} args={[undefined, undefined, DOTS]} material={dotMat} frustumCulled={false} renderOrder={10}>
        <circleGeometry args={[0.08, 12]} />
      </instancedMesh>
    </group>
  );
}
