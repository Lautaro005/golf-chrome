// Piezas de escenografía instanciadas: cactus y modelos de Poly Haven repartidos alrededor del
// hoyo. Todo se dibuja con InstancedMesh (1 draw call por parte y variante).

import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { modelParts, useModel, type ModelName } from '../assets';
import type { Plant } from '../plants';
import { cactusTexture, saguaroGeometry, windSway } from './flora';
import { cameraFade, desaturateMap, snowOnTop } from './util';

/** Igual que una planta (`h` = escala) + inclinación en radianes para troncos caídos o rocas. */
export interface Placement extends Plant {
  tilt?: number;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpC = new THREE.Color();

function fillInstances(mesh: THREE.InstancedMesh, items: Placement[]) {
  items.forEach((p, i) => {
    tmpE.set(p.tilt ?? 0, p.rot, (p.tilt ?? 0) * 0.4);
    tmpQ.setFromEuler(tmpE);
    mesh.setMatrixAt(i, tmpM.compose(tmpP.set(p.x, p.y, p.z), tmpQ, tmpS.setScalar(p.h)));
    const t = p.tint ?? 1;
    mesh.setColorAt(i, tmpC.setRGB(t, t, t));
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export function Instanced({ geometry, material, items, shadows = false }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Placement[]; shadows?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (ref.current) fillInstances(ref.current, items);
  }, [items]);
  if (!items.length) return null;
  return <instancedMesh key={items.length} ref={ref} args={[geometry, material, items.length]} castShadow={shadows} receiveShadow={shadows} frustumCulled={false} />;
}

/** Reparte las instancias entre `n` variantes de forma determinística. */
function split<T>(items: T[], n: number): T[][] {
  const out: T[][] = Array.from({ length: n }, () => []);
  items.forEach((it, i) => out[i % n].push(it));
  return out;
}

// ------------------------------------------------------------------ cactus
export function Saguaros({ items, shadows }: { items: Placement[]; shadows: boolean }) {
  const built = useMemo(() => {
    const geos = [1, 2, 3, 4].map((s) => saguaroGeometry(s));
    const mat = cameraFade(new THREE.MeshStandardMaterial({ map: cactusTexture(), vertexColors: true, roughness: 0.75 }), 2, 5);
    return { geos, mat };
  }, []);
  const groups = useMemo(() => split(items, built.geos.length), [items, built.geos.length]);
  return (
    <group>
      {built.geos.map((g, i) => (
        <Instanced key={i} geometry={g} material={built.mat} items={groups[i]} shadows={shadows} />
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ modelos reales
/** Instancia todas las mallas de un modelo glTF. `tint` multiplica el color del material. */
export function ModelScatter({ name, items, shadows, tint, desat, fade = [1.5, 4], sway, snow }: {
  name: ModelName;
  items: Placement[];
  shadows: boolean;
  tint?: string;
  /** 0–1: le saca color a la textura antes del `tint`. */
  desat?: number;
  fade?: [number, number];
  /** Balanceo por viento (plantas): amplitud y alto de referencia. */
  sway?: [number, number];
  /** Nieve acumulada en las caras que miran hacia arriba. */
  snow?: boolean;
}) {
  const gltf = useModel(name);
  const parts = useMemo(
    () =>
      modelParts(gltf).map(({ geometry, material }) => {
        const m = (material as THREE.MeshStandardMaterial).clone();
        if (tint) m.color = new THREE.Color(tint);
        if (m.map) m.map.anisotropy = 4;
        if (m.alphaTest > 0 || m.transparent) {
          m.transparent = false;
          m.alphaTest = Math.max(0.4, m.alphaTest);
          m.side = THREE.DoubleSide;
        }
        let out: THREE.Material = cameraFade(desat ? desaturateMap(m, desat) : m, fade[0], fade[1]);
        if (sway) out = windSway(out, sway[0], sway[1]);
        if (snow) out = snowOnTop(out);
        return { geometry, material: out };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gltf, tint, desat, fade[0], fade[1], sway?.[0], sway?.[1], snow],
  );
  return (
    <group>
      {parts.map((p, i) => (
        <Instanced key={i} geometry={p.geometry} material={p.material} items={items} shadows={shadows} />
      ))}
    </group>
  );
}
