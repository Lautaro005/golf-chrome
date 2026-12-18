// Cámara: intro (vuelo sobre el hoyo), seguimiento de la propia pelota, espectador,
// vista aérea (F) y órbita lenta en resultados. También calcula view.canShoot.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, PHYS, RULES } from '../game/constants';
import type { ClientController } from '../game/match/ClientController';
import { getCell, groundY, type HoleLayout } from '../game/levels/layout';
import { initialAim, shortestPath } from '../game/levels/pathfind';
import { useApp } from '../state/store';
import { stepKeyAim, view, yawFromDir } from './viewState';

const tmp = new THREE.Vector3();

/** Altura del obstáculo en (x, z): piso/pared, o baranda si estás justo afuera de un borde. */
function obstacleTop(layout: HoleLayout, x: number, z: number): number | null {
  const g = groundY(layout, x, z);
  if (g !== null) return g;
  const here = getCell(layout, Math.floor(x), Math.floor(z));
  const rail = !here || here.kind === 'void' ? GRID.railH : 0; // '_' no tiene baranda
  let top: number | null = null;
  for (const [ox, oz] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) {
    const c = getCell(layout, Math.floor(x + ox), Math.floor(z + oz));
    if (c && c.kind === 'solid') {
      const h = Math.max(...c.corners) + rail;
      if (top === null || h > top) top = h;
    }
  }
  return top;
}

/** Altura mínima de la cámara para que nada (barandas, setos, desniveles) tape la línea hasta la pelota. */
function clearHeight(layout: HoleLayout, fx: number, fy: number, fz: number, cx: number, cz: number): number {
  const hx = cx - fx;
  const hz = cz - fz;
  const D = Math.hypot(hx, hz);
  let need = -Infinity;
  if (D < 0.6) return need;
  for (let d = 0.45; d < D - 0.1; d += 0.25) {
    const h = obstacleTop(layout, fx + (hx * d) / D, fz + (hz * d) / D);
    if (h === null) continue;
    const req = fy + (h + 0.16 - fy) * (D / d);
    if (req > need) need = req;
  }
  // nunca más empinado que ~72°
  return Math.min(need, fy + D * 3);
}

function smoothstep(k: number) {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
}

export function CameraRig({ client, layout, holeKey }: { client: ClientController; layout: HoleLayout; holeKey: string }) {
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Vector3(layout.start.x, layout.start.y, layout.start.z), [layout]);
  const look = useMemo(() => new THREE.Vector3(), []);
  const lift = useRef(0);
  const flyPath = useMemo(() => {
    const path = shortestPath(layout);
    const pts = (path ?? []).map((c) => new THREE.Vector3(c.x + 0.5, Math.max(...c.corners), c.z + 0.5));
    if (!pts.length) pts.push(new THREE.Vector3(layout.start.x, layout.start.y, layout.start.z));
    return pts.reverse(); // del hoyo a la salida
  }, [layout]);
  const bounds = useMemo(() => {
    const cx = layout.w / 2;
    const cz = layout.d / 2;
    const size = Math.max(layout.w, layout.d);
    return { cx, cz, size, cy: (layout.minY + layout.maxY) / 2 };
  }, [layout]);

  // al cambiar de hoyo: orientar hacia el camino
  useEffect(() => {
    if (view.holeKey === holeKey) return;
    view.holeKey = holeKey;
    view.introAt = performance.now();
    const a = initialAim(layout);
    view.yaw = yawFromDir(a.dx, a.dz);
    view.pitch = 0.36;
    view.dist = 6.5;
    target.set(layout.start.x, layout.start.y + PHYS.ballRadius, layout.start.z);
    useApp.getState().set({ spectateSlot: null });
  }, [holeKey, layout, target]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const room = client.room;
    const me = client.me;
    if (!room || !me) return;
    const phase = room.phase;
    const cur = room.cur[me.id];
    const done = !!cur?.done;

    // rotación con teclado
    const rot = (view.keys.has('ArrowLeft') || view.keys.has('KeyA') ? 1 : 0) - (view.keys.has('ArrowRight') || view.keys.has('KeyD') ? 1 : 0);
    if (rot) view.yaw += rot * 1.9 * dt * useApp.getState().prefs.sensitivity;
    // con Espacio apretado, W/S manejan la potencia en vez de inclinar la cámara
    const keyAim = view.aim.charging && view.aim.source === 'key';
    if (keyAim) stepKeyAim(dt);
    const tilt = keyAim ? 0 : (view.keys.has('ArrowUp') || view.keys.has('KeyW') ? 1 : 0) - (view.keys.has('ArrowDown') || view.keys.has('KeyS') ? 1 : 0);
    if (tilt) view.pitch = Math.min(1.35, Math.max(0.08, view.pitch - tilt * 0.9 * dt));

    // ¿a quién seguimos?
    let slot = me.slot;
    const spectating = phase === 'play' && done;
    if (spectating) {
      const st = useApp.getState();
      const candidates = room.players.filter((p) => p.id !== me.id && !room.cur[p.id]?.done).map((p) => p.slot);
      let sp = st.spectateSlot;
      if (sp === null || !candidates.includes(sp)) {
        sp = candidates[0] ?? null;
        if (sp !== st.spectateSlot) st.set({ spectateSlot: sp });
      }
      if (sp !== null) slot = sp;
    }
    const ball = client.ballAt(slot, client.renderTime());
    const own = client.latestBall(me.slot);
    view.canShoot = phase === 'play' && !done && own?.status === 'rest' && !useApp.getState().menuOpen;
    if (ball && ball.status !== 'holed') {
      tmp.set(ball.x, ball.y, ball.z);
      const k = 1 - Math.exp(-dt * (ball.status === 'moving' ? 7 : 5));
      target.lerp(tmp, k);
    }
    view.focus.x = target.x;
    view.focus.y = target.y;
    view.focus.z = target.z;

    // ---------- intro: vuelo del hoyo a la salida
    const introT = (performance.now() - view.introAt) / RULES.introMs;
    if (phase === 'intro' && introT < 1 && flyPath.length > 1) {
      const k = smoothstep(introT);
      const f = k * (flyPath.length - 1);
      const i = Math.min(flyPath.length - 2, Math.floor(f));
      const p = flyPath[i].clone().lerp(flyPath[i + 1], f - i);
      const ahead = flyPath[Math.min(flyPath.length - 1, i + 3)];
      const behind = flyPath[Math.max(0, i - 2)];
      const dir = ahead.clone().sub(behind).setY(0).normalize();
      const h = 5.5 - k * 3;
      camera.position.lerp(tmp.set(p.x - dir.x * (6 - k * 2), p.y + h, p.z - dir.z * (6 - k * 2)), 1 - Math.exp(-dt * 4));
      look.lerp(tmp.set(p.x + dir.x * 2, p.y, p.z + dir.z * 2), 1 - Math.exp(-dt * 4));
      camera.lookAt(look);
      return;
    }

    // ---------- resultados / final: órbita lenta alrededor del hoyo
    if (phase === 'results' || phase === 'final') {
      const t = state.clock.elapsedTime * 0.12;
      const r = Math.max(10, bounds.size * 0.55);
      const p = tmp.set(layout.cup.x + Math.cos(t) * r, layout.cup.y + r * 0.6, layout.cup.z + Math.sin(t) * r);
      camera.position.lerp(p, 1 - Math.exp(-dt * 1.5));
      look.lerp(tmp.set(layout.cup.x, layout.cup.y, layout.cup.z), 1 - Math.exp(-dt * 2));
      camera.lookAt(look);
      return;
    }

    // ---------- vista aérea
    if (view.overview) {
      const p = tmp.set(bounds.cx, bounds.cy + bounds.size * 0.95 + 4, bounds.cz + bounds.size * 0.45);
      camera.position.lerp(p, 1 - Math.exp(-dt * 4));
      look.lerp(tmp.set(bounds.cx, bounds.cy, bounds.cz), 1 - Math.exp(-dt * 4));
      camera.lookAt(look);
      return;
    }

    // ---------- seguimiento normal (o espectador)
    const cp = Math.cos(view.pitch);
    const desired = tmp.set(
      target.x + Math.sin(view.yaw) * cp * view.dist,
      target.y + Math.sin(view.pitch) * view.dist + 0.35,
      target.z + Math.cos(view.yaw) * cp * view.dist,
    );
    const gy = groundY(layout, desired.x, desired.z);
    if (gy !== null && desired.y < gy + 0.6) desired.y = gy + 0.6;
    // que se vea la pelota entera (apuntamos a su base, no a su centro): si una baranda, seto o
    // desnivel la tapa, la cámara sube. Sube rápido y baja despacio para que no "salte".
    const clear = clearHeight(layout, target.x, target.y - PHYS.ballRadius, target.z, desired.x, desired.z);
    const wantLift = Math.max(0, clear - desired.y);
    lift.current += (wantLift - lift.current) * (1 - Math.exp(-dt * (wantLift > lift.current ? 5 : 1.2)));
    desired.y += lift.current;
    camera.position.lerp(desired, 1 - Math.exp(-dt * 10));
    look.lerp(tmp.set(target.x, target.y + 0.35, target.z), 1 - Math.exp(-dt * 14));
    camera.lookAt(look);
  });

  return null;
}
