// Piezas de escenografía instanciadas: arboledas (pinos y árboles de hojas generados con
// texturas reales), cactus y modelos de Poly Haven repartidos alrededor del hoyo.
// Todo se dibuja con InstancedMesh (1 draw call por parte y variante).

import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { modelParts, useModel, useTex, type ModelName, type TexName } from '../assets';
import { cactusTexture, firBranchTexture, leafyTemplate, pineTemplate, saguaroGeometry, windSway, WIND, type TreeTemplate } from './flora';
import { cameraFade, desaturateMap } from './util';

/** Una instancia: posición de la base, escala, giro en Y y brillo (variación de color). */
export interface Placement {
  x: number;
  y: number;
  z: number;
  s: number;
  rot: number;
  tint?: number;
  /** Inclinación (radianes) para troncos caídos o rocas. */
  tilt?: number;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpC = new THREE.Color();

function fillInstances(mesh: THREE.InstancedMesh, items: Placement[], scale = 1) {
  items.forEach((p, i) => {
    tmpE.set(p.tilt ?? 0, p.rot, (p.tilt ?? 0) * 0.4);
    tmpQ.setFromEuler(tmpE);
    tmpS.setScalar(p.s * scale);
    tmpP.set(p.x, p.y, p.z);
    tmpM.compose(tmpP, tmpQ, tmpS);
    mesh.setMatrixAt(i, tmpM);
    const t = p.tint ?? 1;
    mesh.setColorAt(i, tmpC.setRGB(t, t, t));
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function Instanced({ geometry, material, items, castShadow = false, receiveShadow = false, scale = 1 }: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: Placement[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  scale?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (ref.current) fillInstances(ref.current, items, scale);
  }, [items, scale]);
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} receiveShadow={receiveShadow} frustumCulled={false} />;
}

/** Avanza el reloj del viento (montar una sola vez por escena). */
export function WindClock() {
  useFrame((_, dt) => {
    WIND.value += Math.min(dt, 0.1);
  });
  return null;
}

/** Reparte las instancias entre `n` variantes de forma determinística. */
function split<T>(items: T[], n: number): T[][] {
  const out: T[][] = Array.from({ length: n }, () => []);
  items.forEach((it, i) => out[i % n].push(it));
  return out;
}

// ------------------------------------------------------------------ árboles
export function TreeGrove({ kind, items, bark, leafColor = '#ffffff', shadows, variants = 3, fade = [2.5, 6.5] }: {
  kind: 'pine' | 'leafy';
  items: Placement[];
  bark: TexName;
  leafColor?: string;
  shadows: boolean;
  variants?: number;
  fade?: [number, number];
}) {
  const barkTex = useTex(bark, 1);
  const leafCard = useTex('leavesCard', 1);
  const built = useMemo(() => {
    const templates: TreeTemplate[] = Array.from({ length: variants }, (_, i) => (kind === 'pine' ? pineTemplate(i + 1) : leafyTemplate(i + 1)));
    const trunkMat = cameraFade(
      new THREE.MeshStandardMaterial({ map: barkTex.map, normalMap: barkTex.normalMap, vertexColors: true, roughness: 0.95 }),
      fade[0], fade[1],
    );
    const leafMap = kind === 'pine' ? firBranchTexture() : leafCard.map;
    const leafMat = cameraFade(
      windSway(
        new THREE.MeshStandardMaterial({
          map: leafMap, color: leafColor, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85,
        }),
        kind === 'pine' ? 0.012 : 0.02,
        kind === 'pine' ? 10 : 7,
      ),
      fade[0], fade[1],
    );
    return { templates, trunkMat, leafMat };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, variants, barkTex, leafCard, leafColor, fade[0], fade[1]]);
  const groups = useMemo(() => split(items, built.templates.length), [items, built.templates.length]);
  return (
    <group>
      {built.templates.map((t, i) => (
        <group key={i}>
          <Instanced geometry={t.trunk} material={built.trunkMat} items={groups[i]} castShadow={shadows} receiveShadow={shadows} />
          <Instanced geometry={t.leaves} material={built.leafMat} items={groups[i]} castShadow={shadows} receiveShadow={shadows} />
        </group>
      ))}
    </group>
  );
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
        <Instanced key={i} geometry={g} material={built.mat} items={groups[i]} castShadow={shadows} receiveShadow={shadows} />
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ modelos reales
/** Instancia todas las mallas de un modelo glTF. `tint` multiplica el color del material. */
export function ModelScatter({ name, items, shadows, tint, desat, fade = [1.5, 4], sway }: {
  name: ModelName;
  items: Placement[];
  shadows: boolean;
  tint?: string;
  /** 0–1: le saca color a la textura antes del `tint`. */
  desat?: number;
  fade?: [number, number];
  /** Balanceo por viento (plantas): amplitud y alto de referencia. */
  sway?: [number, number];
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
        return { geometry, material: out };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gltf, tint, desat, fade[0], fade[1], sway?.[0], sway?.[1]],
  );
  return (
    <group>
      {parts.map((p, i) => (
        <Instanced key={i} geometry={p.geometry} material={p.material} items={items} castShadow={shadows} receiveShadow={shadows} />
      ))}
    </group>
  );
}
