// En el canvas conviven varias escenas ya armadas (los fondos del menú y la partida), pero se
// dibuja una sola. Las demás quedan quietas: sus `useFrame` no corren y no ocupan mapa de sombras.

import { useFrame as useCanvasFrame, type RenderCallback } from '@react-three/fiber';
import { createContext, use, useLayoutEffect, useRef, type ReactNode } from 'react';
import type * as THREE from 'three';

const Active = createContext(true);

/** true si la escena que contiene al componente es la que se está viendo. */
export const useSceneActive = () => use(Active);

/** Igual que el `useFrame` de R3F, pero sólo corre mientras la escena se ve. */
export function useFrame(callback: RenderCallback, priority?: number) {
  const active = useSceneActive();
  const on = useRef(active);
  useLayoutEffect(() => {
    on.current = active;
  }, [active]);
  useCanvasFrame((state, dt, frame) => {
    if (on.current) callback(state, dt, frame);
  }, priority);
}

/** Cuántas partes de una escena todavía esperan texturas o modelos (ver `World`). */
export interface Pending {
  n: number;
  /** La escena que contiene a ésta: también tiene que enterarse. */
  up?: Pending | null;
}
const PendingContext = createContext<Pending | null>(null);
export const usePending = () => use(PendingContext);
export function Suspended() {
  const p = use(PendingContext);
  useLayoutEffect(() => {
    for (let x = p; x; x = x.up ?? null) x.n++;
    return () => {
      for (let x = p; x; x = x.up ?? null) x.n--;
    };
  }, [p]);
  return null;
}

const SLOT = { slot: true };

/** Una de las escenas del canvas: con `active` apagado no se dibuja ni se actualiza. */
export function SceneSlot({ active, pending, groupRef, children }: { active: boolean; pending?: Pending; groupRef?: (g: THREE.Group | null) => void; children: ReactNode }) {
  return (
    <group
      visible={active}
      userData={SLOT}
      ref={(g) => {
        if (g) {
          // three recorre las matrices de todo el árbol aunque no se vea: las ocultas se saltean
          const update = Object.getPrototypeOf(g).updateMatrixWorld as (force?: boolean) => void;
          g.updateMatrixWorld = (force) => {
            if (g.visible) update.call(g, force);
          };
        }
        groupRef?.(g);
      }}
    >
      <PendingContext value={pending ?? null}>
        <Active value={active}>{children}</Active>
      </PendingContext>
    </group>
  );
}
