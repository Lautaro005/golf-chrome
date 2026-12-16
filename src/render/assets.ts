// Assets reales (CC0, Poly Haven — ver src/assets/CREDITS.md). Se importan con `?url` para
// que Vite los copie con hash a dist/assets y funcionen bajo cualquier subcarpeta (Pages).
// Las texturas y modelos se cargan una sola vez y se comparten entre hoyos.

import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ThemeId } from '../game/levels/types';

import aerialSand from '../assets/textures/aerial_sand.webp?url';
import aerialSandNor from '../assets/textures/aerial_sand_nor.webp?url';
import barkBrown from '../assets/textures/bark_brown_02.webp?url';
import barkBrownNor from '../assets/textures/bark_brown_02_nor.webp?url';
import forestLeaves from '../assets/textures/forest_leaves_02.webp?url';
import forestLeavesNor from '../assets/textures/forest_leaves_02_nor.webp?url';
import leavesCard from '../assets/textures/leaves_card.webp?url';
import mossyRock from '../assets/textures/mossy_rock.webp?url';
import mossyRockNor from '../assets/textures/mossy_rock_nor.webp?url';
import mossyStoneWall from '../assets/textures/mossy_stone_wall.webp?url';
import mossyStoneWallNor from '../assets/textures/mossy_stone_wall_nor.webp?url';
import pineBark from '../assets/textures/pine_bark.webp?url';
import pineBarkNor from '../assets/textures/pine_bark_nor.webp?url';
import redSandstone from '../assets/textures/red_sandstone_wall.webp?url';
import redSandstoneNor from '../assets/textures/red_sandstone_wall_nor.webp?url';
import rockFace from '../assets/textures/rock_face.webp?url';
import rockFaceNor from '../assets/textures/rock_face_nor.webp?url';
import sand from '../assets/textures/sand_01.webp?url';
import sandstoneBlocks from '../assets/textures/sandstone_blocks_05.webp?url';
import sandstoneBlocksNor from '../assets/textures/sandstone_blocks_05_nor.webp?url';

import deadTreeTrunk from '../assets/models/dead_tree_trunk.glb?url';
import fern from '../assets/models/fern_02.glb?url';
import boulderA from '../assets/models/namaqualand_boulder_02.glb?url';
import boulderB from '../assets/models/namaqualand_boulder_05.glb?url';
import quiverTree from '../assets/models/quiver_tree_02.glb?url';
import mossRocks from '../assets/models/rock_moss_set_01.glb?url';
import stump from '../assets/models/tree_stump_01.glb?url';

/** Texturas de color (con su mapa de normales si lo hay). */
export const TEX = {
  aerialSand: [aerialSand, aerialSandNor],
  barkBrown: [barkBrown, barkBrownNor],
  forestLeaves: [forestLeaves, forestLeavesNor],
  leavesCard: [leavesCard],
  mossyRock: [mossyRock, mossyRockNor],
  mossyStoneWall: [mossyStoneWall, mossyStoneWallNor],
  pineBark: [pineBark, pineBarkNor],
  redSandstone: [redSandstone, redSandstoneNor],
  rockFace: [rockFace, rockFaceNor],
  sand: [sand],
  sandstoneBlocks: [sandstoneBlocks, sandstoneBlocksNor],
} as const satisfies Record<string, readonly string[]>;
export type TexName = keyof typeof TEX;

export const MODELS = {
  deadTreeTrunk, fern, boulderA, boulderB, quiverTree, mossRocks, stump,
} as const;
export type ModelName = keyof typeof MODELS;

function prepare(t: THREE.Texture, color: boolean) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Carga (con Suspense) la textura y su normal. Siempre devuelve texturas nuevas que comparten imagen, para poder cambiar `repeat`. */
export function useTex(name: TexName, repeat = 1): { map: THREE.Texture; normalMap?: THREE.Texture } {
  const urls = TEX[name] as readonly string[];
  const loaded = useLoader(THREE.TextureLoader, urls as string[]);
  return useMemo(() => texPair(loaded, repeat), [loaded, repeat]);
}

/** Igual que useTex pero para varias texturas a la vez (los hooks no se pueden llamar en un bucle variable). */
export function useTexSet<K extends string>(names: Record<K, TexName | undefined>): Record<K, { map: THREE.Texture; normalMap?: THREE.Texture } | undefined> {
  const keys = Object.keys(names) as K[];
  const used = [...new Set(keys.map((k) => names[k]).filter(Boolean) as TexName[])].sort();
  const flat = used.flatMap((n) => TEX[n] as readonly string[]);
  const loaded = useLoader(THREE.TextureLoader, flat.length ? flat : [TEX.sand[0]]);
  return useMemo(() => {
    const out = {} as Record<K, { map: THREE.Texture; normalMap?: THREE.Texture } | undefined>;
    for (const k of keys) {
      const n = names[k];
      if (!n) continue;
      const at = flat.indexOf(TEX[n][0]);
      out[k] = texPair(loaded.slice(at, at + TEX[n].length), 1);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, used.join()]);
}

function texPair(loaded: THREE.Texture[], repeat: number) {
  const map = prepare(loaded[0].clone(), true);
  map.repeat.set(repeat, repeat);
  map.needsUpdate = true;
  let normalMap: THREE.Texture | undefined;
  if (loaded[1]) {
    normalMap = prepare(loaded[1].clone(), false);
    normalMap.repeat.set(repeat, repeat);
    normalMap.needsUpdate = true;
  }
  return { map, normalMap };
}

export function useModel(name: ModelName): GLTF {
  return useLoader(GLTFLoader, MODELS[name]);
}

/** Todas las mallas de un modelo (con su transformación horneada) para usar en InstancedMesh. */
export function modelParts(gltf: GLTF): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  const out: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    out.push({ geometry: g, material: m.material as THREE.Material });
  });
  return out;
}

const THEME_ASSETS: Record<ThemeId, { tex: TexName[]; models: ModelName[] }> = {
  valle: { tex: ['rockFace', 'barkBrown', 'pineBark', 'leavesCard'], models: [] },
  orbita: { tex: [], models: [] },
  bosque: { tex: ['mossyRock', 'mossyStoneWall', 'forestLeaves', 'barkBrown', 'pineBark', 'leavesCard'], models: ['fern', 'mossRocks', 'stump', 'deadTreeTrunk'] },
  desierto: { tex: ['redSandstone', 'sandstoneBlocks', 'aerialSand'], models: ['quiverTree', 'boulderA', 'boulderB', 'deadTreeTrunk'] },
  cumbres: { tex: ['rockFace', 'aerialSand', 'barkBrown', 'pineBark'], models: ['boulderA', 'boulderB', 'deadTreeTrunk'] },
};

/** Precarga los assets de un tema para que el cambio de hoyo no tenga saltos. */
export function preloadThemeAssets(theme: { id: ThemeId }) {
  const a = THEME_ASSETS[theme.id];
  for (const t of a.tex) useLoader.preload(THREE.TextureLoader, TEX[t] as unknown as string[]);
  for (const m of a.models) useLoader.preload(GLTFLoader, MODELS[m]);
}
