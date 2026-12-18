// Partículas (confeti, salpicaduras, chispas) + reacción a los eventos del host:
// sonidos posicionales y mensajes (toasts).

import { strokesText, t } from '../i18n';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { play } from '../audio/sfx';
import type { ClientController } from '../game/match/ClientController';
import { RULES } from '../game/constants';
import { scoreLabel } from '../game/match/scoring';
import { useApp } from '../state/store';
import { signal } from './signals';
import { view } from './viewState';

const MAX = 700;

interface P {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number; g: number; drag: number;
  size: number; spin: number;
  r: number; gC: number; b: number;
}

const pool: P[] = [];
let head = 0;

function emit(p: Omit<P, 'life'> & { life?: number }) {
  const slot = pool.length < MAX ? pool.length : head;
  const obj = { ...p, life: p.life ?? p.max } as P;
  if (pool.length < MAX) pool.push(obj);
  else pool[slot] = obj;
  head = (head + 1) % MAX;
}

const tmpC = new THREE.Color();

export const fx = {
  clear() {
    pool.length = 0;
    head = 0;
  },
  confetti(x: number, y: number, z: number, n = 90) {
    const cols = ['#ff4d6d', '#ffd23f', '#3bceac', '#4d9de0', '#ffffff', '#c77dff', '#ff8c42'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1 + Math.random() * 3.2;
      tmpC.set(cols[i % cols.length]);
      emit({ x, y: y + 0.1, z, vx: Math.cos(a) * s, vy: 4 + Math.random() * 5, vz: Math.sin(a) * s, max: 2 + Math.random() * 1.2, g: 7, drag: 1.6, size: 0.09, spin: 8 + Math.random() * 10, r: tmpC.r, gC: tmpC.g, b: tmpC.b });
    }
  },
  splash(x: number, y: number, z: number) {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.6 + Math.random() * 2.2;
      const w = 0.75 + Math.random() * 0.25;
      emit({ x, y, z, vx: Math.cos(a) * s, vy: 2.5 + Math.random() * 3.5, vz: Math.sin(a) * s, max: 0.7 + Math.random() * 0.4, g: 13, drag: 0.6, size: 0.07, spin: 3, r: 0.55 * w, gC: 0.8 * w, b: 1 * w });
    }
  },
  sparks(x: number, y: number, z: number, color: string, n = 26, speed = 3.2) {
    tmpC.set(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 0.8;
      const s = speed * (0.5 + Math.random() * 0.7);
      emit({ x, y: y + 0.05, z, vx: Math.cos(a) * s, vy: 1 + e * 3, vz: Math.sin(a) * s, max: 0.45 + Math.random() * 0.35, g: 5, drag: 2.5, size: 0.06, spin: 12, r: tmpC.r, gC: tmpC.g, b: tmpC.b });
    }
  },
  /** Salpicadura de lava: gotas al rojo y algo de ceniza. */
  embers(x: number, y: number, z: number) {
    for (let i = 0; i < 54; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 0.5 + Math.random() * 2.4;
      const ash = i % 5 === 0;
      const h = Math.random();
      emit({ x, y, z, vx: Math.cos(a) * s, vy: 2.5 + Math.random() * 4.5, vz: Math.sin(a) * s, max: 0.8 + Math.random() * 0.7, g: ash ? 3 : 10, drag: 0.7, size: ash ? 0.05 : 0.075, spin: 5, r: ash ? 0.08 : 1, gC: ash ? 0.07 : 0.18 + h * 0.45, b: ash ? 0.07 : 0.03 + h * 0.08 });
    }
  },
  dust(x: number, y: number, z: number) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      emit({ x, y, z, vx: Math.cos(a) * 0.8, vy: 0.6 + Math.random(), vz: Math.sin(a) * 0.8, max: 0.6, g: 2, drag: 3, size: 0.06, spin: 2, r: 0.95, gC: 0.95, b: 0.9 });
    }
  },
};

export function Particles() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  useEffect(() => fx.clear, []);
  useFrame((_, dtRaw) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(dtRaw, 0.05);
    let n = 0;
    for (const p of pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const f = Math.max(0, p.life / p.max);
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(p.life * p.spin, p.life * p.spin * 0.7, 0);
      o.scale.setScalar(p.size * (0.3 + 0.7 * f));
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      col.setRGB(p.r, p.gC, p.b);
      m.setColorAt(n, col);
      n++;
      if (n >= MAX) break;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 0.25]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** Ganancia/paneo según la distancia a lo que mira la cámara. */
function spatial(x: number, z: number): { gain: number; pan: number } {
  const dx = x - view.focus.x;
  const dz = z - view.focus.z;
  const d = Math.hypot(dx, dz);
  const right = { x: Math.cos(view.yaw), z: -Math.sin(view.yaw) };
  const pan = d > 0.5 ? Math.max(-0.8, Math.min(0.8, (dx * right.x + dz * right.z) / Math.max(4, d))) : 0;
  return { gain: 1 / (1 + d * 0.09), pan };
}

/** Escucha los eventos de la partida: efectos visuales, sonidos y mensajes. */
export function EventEffects({ client, cup, theme }: { client: ClientController; cup: { x: number; y: number; z: number }; theme: { boost: string; jump: string; portal: [string, string]; bumper: [string, string]; lava?: boolean } }) {
  useEffect(() => {
    return client.onEvent((e) => {
      const me = client.me;
      const toast = useApp.getState().toast;
      const isMe = 'slot' in e && me?.slot === e.slot;
      const pos = 'slot' in e ? client.latestBall(e.slot) : null;
      const sp = pos ? spatial(pos.x, pos.z) : { gain: 1, pan: 0 };
      const name = 'slot' in e ? client.playerBySlot(e.slot)?.name ?? '?' : '';
      switch (e.type) {
        case 'shot':
          if (!isMe) play('hit', (0.5 + e.p * 0.5) * sp.gain, sp.pan);
          break;
        case 'bounce':
          play('bounce', Math.min(1, e.s / 9) * sp.gain, sp.pan);
          break;
        case 'bumper':
          play('bumper', sp.gain, sp.pan);
          if (pos) fx.sparks(pos.x, pos.y, pos.z, theme.bumper[0], 22, 3.5);
          break;
        case 'boost':
          play('boost', sp.gain * 0.8, sp.pan);
          if (pos) fx.sparks(pos.x, pos.y, pos.z, theme.boost, 16, 2);
          break;
        case 'jump':
          play('jump', sp.gain, sp.pan);
          if (pos) fx.sparks(pos.x, pos.y, pos.z, theme.jump, 22, 2.5);
          break;
        case 'portal':
          play('portal', sp.gain, sp.pan);
          setTimeout(() => {
            const p2 = client.latestBall(e.slot);
            if (p2) fx.sparks(p2.x, p2.y, p2.z, theme.portal[1], 30, 2.6);
          }, 140);
          break;
        case 'geyser':
          play('geyser', sp.gain, sp.pan);
          if (pos) fx.splash(pos.x, pos.y, pos.z);
          break;
        case 'load':
          play('load', sp.gain, sp.pan);
          if (pos) signal('load', pos.x, pos.z);
          break;
        case 'fire':
          play('fire', sp.gain, sp.pan);
          if (pos) signal('fire', pos.x, pos.z);
          break;
        case 'flume':
          play('flume', sp.gain, sp.pan);
          if (pos) fx.splash(pos.x, pos.y, pos.z);
          break;
        case 'blast':
          play('blast', sp.gain, sp.pan);
          break;
        case 'respawn':
          play('respawn', sp.gain * 0.8, sp.pan);
          setTimeout(() => {
            const p2 = client.latestBall(e.slot);
            if (p2) fx.dust(p2.x, p2.y, p2.z);
          }, 140);
          break;
        case 'oob':
          if (e.water) {
            play(theme.lava ? 'geyser' : 'splash', sp.gain * (theme.lava ? 0.7 : 1), sp.pan);
            if (pos) (theme.lava ? fx.embers : fx.splash)(pos.x, Math.max(pos.y, -0.3), pos.z);
          } else play('fall', sp.gain, sp.pan);
          if (isMe) {
            const extra = RULES.oobPenalty ? ` +${strokesText(RULES.oobPenalty)}` : t(' No suma golpe', ' No penalty');
            toast((e.water ? (theme.lava ? t('¡A la lava!', 'Into the lava!') : t('¡Al agua!', 'Splash!')) : t('¡Afuera!', 'Out of bounds!')) + extra, 'bad');
          }
          break;
        case 'holed': {
          play('cup', isMe ? 1 : sp.gain);
          fx.confetti(cup.x, cup.y, cup.z, isMe ? 110 : 50);
          const label = scoreLabel(e.strokes, e.par);
          if (isMe) {
            play('cheer', 0.8);
            toast(`${label} · ${strokesText(e.strokes)}`, e.strokes < e.par ? 'gold' : 'good', true);
          } else toast(t(`${name} embocó: ${label}`, `${name} holed out: ${label}`), 'good');
          break;
        }
        case 'maxed':
          if (isMe) toast(t('Llegaste al máximo de golpes', 'You reached the stroke limit'), 'bad', true);
          else toast(t(`${name} llegó al máximo de golpes`, `${name} reached the stroke limit`), 'info');
          break;
        case 'timeup':
          play('timeup', 0.9);
          toast(t('¡Se acabó el tiempo!', "Time's up!"), 'bad', true);
          break;
        default:
          break;
      }
    });
  }, [client, cup, theme]);
  return null;
}
