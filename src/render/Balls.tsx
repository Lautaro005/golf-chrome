// Pelotas de todos los jugadores: posición interpolada, rotación de rodado, estela,
// animación al embocar y etiqueta con el nombre.

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getBallStyle } from '../game/balls';
import { PHYS, PLAYER_COLORS } from '../game/constants';
import type { BallView } from '../game/match/ClientController';
import type { PlayerPublic } from '../game/match/protocol';
import { ballTextures, dimpleNormals } from './ballTextures';
import { useFrame, useSceneActive } from './active';
import { CUP_DEPTH } from './Cup';

export function useBallMaterial(styleId: string) {
  return useMemo(() => {
    const st = getBallStyle(styleId);
    const tex = ballTextures(st.id);
    const m = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      metalness: st.metalness,
      roughness: st.roughness,
      // barniz brillante sobre los hoyuelos, como una pelota de verdad
      clearcoat: st.metalness > 0.5 ? 0 : 0.7,
      clearcoatRoughness: 0.12,
      normalMap: dimpleNormals(),
      normalScale: new THREE.Vector2(0.55, 0.55),
      clearcoatNormalMap: dimpleNormals(),
      clearcoatNormalScale: new THREE.Vector2(0.35, 0.35),
    });
    if (st.emissive > 0) {
      m.emissive = new THREE.Color('#ffffff');
      m.emissiveMap = tex.emissive ?? tex.map;
      m.emissiveIntensity = st.emissive;
    }
    if (st.id === 'oro') m.color = new THREE.Color('#ffd98a');
    return m;
  }, [styleId]);
}

const TRAIL = 26;

/** Lo mínimo que necesitan las pelotas para dibujarse (ClientController o la demo del menú). */
export interface BallSource {
  renderTime(): number;
  ballAt(slot: number, t: number): BallView | null;
}

const proj = new THREE.Vector3();

/** Etiqueta con el nombre: un <div> encima del canvas (más liviano y estable que un portal de React). */
function useBallLabel(name: string | null, color: string): HTMLDivElement | null {
  const gl = useThree((s) => s.gl);
  const el = useMemo(() => {
    if (!name) return null;
    const d = document.createElement('div');
    d.className = 'ball-label';
    d.style.borderColor = color;
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = color;
    d.append(dot, document.createTextNode(name));
    d.style.opacity = '0';
    return d;
  }, [name, color]);
  useEffect(() => {
    const host = gl.domElement.parentElement;
    if (!el || !host) return;
    host.appendChild(el);
    return () => el.remove();
  }, [el, gl]);
  const active = useSceneActive();
  useEffect(() => {
    if (el && !active) el.style.opacity = '0';
  }, [el, active]);
  return el;
}

function placeLabel(el: HTMLDivElement, pos: THREE.Vector3, camera: THREE.Camera, size: { width: number; height: number }, show: boolean) {
  proj.set(pos.x, pos.y + 0.62, pos.z).project(camera);
  const visible = show && proj.z < 1 && Math.abs(proj.x) < 1.2 && Math.abs(proj.y) < 1.2;
  el.style.opacity = visible ? '1' : '0';
  if (!visible) return;
  const dist = camera.position.distanceTo(pos);
  const scale = Math.min(1.25, Math.max(0.55, 9 / Math.max(1, dist)));
  const x = (proj.x * 0.5 + 0.5) * size.width;
  const y = (-proj.y * 0.5 + 0.5) * size.height;
  el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
}

function BallMesh({ player, client, isMe, holeCup }: { player: PlayerPublic; client: BallSource; isMe: boolean; holeCup: { x: number; y: number; z: number } }) {
  const group = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useBallMaterial(player.ball);
  const color = PLAYER_COLORS[player.slot % PLAYER_COLORS.length];
  const label = useBallLabel(isMe ? null : player.name, color);
  const st = useRef({
    q: new THREE.Quaternion(),
    holedAt: 0,
    from: new THREE.Vector3(),
    last: new THREE.Vector3(),
    lastTp: -1,
    trail: [] as THREE.Vector3[],
  });
  const trail = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    const col = new Float32Array(TRAIL * 3);
    const c = new THREE.Color(getBallStyle(player.ball).color).lerp(new THREE.Color(color), 0.35);
    for (let i = 0; i < TRAIL; i++) {
      const k = 1 - i / TRAIL;
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setDrawRange(0, 0);
    const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    return new THREE.Line(g, m);
  }, [player.ball, color]);
  const axis = useMemo(() => new THREE.Vector3(), []);
  const dq = useMemo(() => new THREE.Quaternion(), []);

  useFrame(({ camera, size }, dt) => {
    const g = group.current;
    if (!g) return;
    const t = client.renderTime();
    const b = client.ballAt(player.slot, t);
    const s = st.current;
    if (!b) {
      g.visible = false;
      trail.visible = false;
      if (label) label.style.opacity = '0';
      return;
    }
    g.visible = true;
    const r = PHYS.ballRadius;
    let x = b.x, y = b.y, z = b.z;
    if (b.status === 'holed') {
      if (!s.holedAt) {
        s.holedAt = performance.now();
        s.from.copy(s.last);
      }
      const k = (performance.now() - s.holedAt) / 1000;
      const k1 = Math.min(1, k / 0.18);
      // queda apoyada en el fondo de la copa, al costado del palo (del lado por donde entró)
      const dx = s.from.x - holeCup.x;
      const dz = s.from.z - holeCup.z;
      const dl = Math.hypot(dx, dz) || 1;
      const off = PHYS.cupRadius - r - 0.02;
      const tx = holeCup.x + (dx / dl) * off;
      const tz = holeCup.z + (dz / dl) * off;
      x = s.from.x + (tx - s.from.x) * k1;
      z = s.from.z + (tz - s.from.z) * k1;
      y = Math.max(holeCup.y - CUP_DEPTH + r, holeCup.y + r - Math.max(0, k - 0.1) * 3.2);
    } else {
      s.holedAt = 0;
    }
    if (b.tp !== s.lastTp) {
      s.trail = [];
      s.lastTp = b.tp;
    }
    // rotación de rodado
    const speed = Math.hypot(b.vx, b.vz);
    if (speed > 0.02 && b.status !== 'holed') {
      axis.set(b.vz, 0, -b.vx).normalize();
      dq.setFromAxisAngle(axis, (speed * dt) / r);
      s.q.premultiply(dq);
      mesh.current?.quaternion.copy(s.q);
    }
    g.position.set(x, y, z);
    s.last.set(x, y, z);
    // estela
    if (speed > 1.2 && b.status === 'moving') {
      s.trail.unshift(new THREE.Vector3(x, y, z));
      if (s.trail.length > TRAIL) s.trail.length = TRAIL;
    } else if (s.trail.length) {
      s.trail.pop();
    }
    const arr = trail.geometry.attributes.position as THREE.BufferAttribute;
    s.trail.forEach((p, i) => arr.setXYZ(i, p.x, p.y, p.z));
    arr.needsUpdate = true;
    trail.geometry.setDrawRange(0, s.trail.length);
    trail.visible = s.trail.length > 1;
    if (label) placeLabel(label, g.position, camera, size, b.status !== 'holed');
  });

  return (
    <>
      <group ref={group}>
        <mesh ref={mesh} material={mat} castShadow>
          <sphereGeometry args={[PHYS.ballRadius, 48, 32]} />
        </mesh>
        {isMe && (
          <mesh rotation-x={-Math.PI / 2} position-y={-PHYS.ballRadius + 0.07}>
            <ringGeometry args={[0.28, 0.33, 32]} />
            <meshBasicMaterial color={color} transparent opacity={0.8} depthWrite={false} />
          </mesh>
        )}
      </group>
      <primitive object={trail} />
    </>
  );
}

export function Balls({ client, players, selfId, cup }: { client: BallSource; players: PlayerPublic[]; selfId: string; cup: { x: number; y: number; z: number } }) {
  return (
    <>
      {players.map((p) => (
        <BallMesh key={p.id + p.ball} player={p} client={client} isMe={p.id === selfId} holeCup={cup} />
      ))}
    </>
  );
}
