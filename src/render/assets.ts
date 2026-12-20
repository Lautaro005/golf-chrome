// Assets reales (CC0: Poly Haven y ambientCG — ver src/assets/CREDITS.md). Vite los copia con
// hash a dist/assets, así funcionan bajo cualquier subcarpeta (Pages). Cada uno se carga una
// sola vez por tamaño y se comparte entre hoyos. Los hooks suspenden hasta que están listos.

import { use } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ThemeId } from '../game/levels/types';
import type { Quality, QualityId } from './quality';

import deadTreeTrunk from '../assets/models/dead_tree_trunk.glb?url';
import fern from '../assets/models/fern_02.glb?url';
import boulderA from '../assets/models/namaqualand_boulder_02.glb?url';
import boulderB from '../assets/models/namaqualand_boulder_05.glb?url';
import quiverTree from '../assets/models/quiver_tree_02.glb?url';
import mossRocks from '../assets/models/rock_moss_set_01.glb?url';
import barrel from '../assets/models/wooden_barrels_01.glb?url';
import cannon from '../assets/models/cannon_01.glb?url';
import chest from '../assets/models/treasure_chest.glb?url';
import ship from '../assets/models/ship_pinnace.glb?url';
import stump from '../assets/models/tree_stump_01.glb?url';

const urls = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k.replace(/^.*\/|\.webp$/g, ''), v]));
const SURFACE_URLS = urls(import.meta.glob<string>('../assets/surfaces/*.webp', { query: '?url', import: 'default', eager: true }));
const PLANT_URLS = urls(import.meta.glob<string>('../assets/plants/*.webp', { query: '?url', import: 'default', eager: true }));
const SKY_URLS = urls(import.meta.glob<string>('../assets/sky/*.webp', { query: '?url', import: 'default', eager: true }));

/**
 * Superficies: color `<nombre>.webp` + `<nombre>_n.webp` (R,G = normal, B = rugosidad).
 * El número es el color medio (lineal): sirve para teñir sin oscurecer.
 */
export const SURF_MEAN = {
  turf: [0.103, 0.1786, 0.0209],
  meadow: [0.0966, 0.1734, 0.0195],
  snow: [0.5757, 0.5823, 0.586],
  ice: [0.0775, 0.1092, 0.1108],
  bunkerSand: [0.2191, 0.1678, 0.106],
  planks: [0.1881, 0.0977, 0.0407],
  greyPlanks: [0.1424, 0.1229, 0.0988],
  stoneWall: [0.183, 0.1706, 0.1474],
  cliff: [0.2137, 0.134, 0.0773],
  redCliff: [0.2052, 0.0886, 0.0329],
  greyCliff: [0.3704, 0.314, 0.2524],
  pebbles: [0.1824, 0.1537, 0.1226],
  plates: [0.0867, 0.0868, 0.0867],
  bluePlate: [0.0233, 0.0492, 0.0734],
  mossyRock: [0.1399, 0.1339, 0.0878],
  mossyWall: [0.0833, 0.0634, 0.0361],
  forestFloor: [0.1905, 0.1178, 0.039],
  bark: [0.0837, 0.0689, 0.0425],
  sandstone: [0.3953, 0.3078, 0.2184],
  dunes: [0.2126, 0.1594, 0.1363],
  moon: [0.1956, 0.173, 0.1435],
  basalt: [0.0141, 0.0109, 0.0083],
  lavaWall: [0.0477, 0.038, 0.032],
  bamboo: [0.2127, 0.1351, 0.0806],
  palmBark: [0.3237, 0.2728, 0.2184],
  lava: [0.1018, 0.0433, 0.0456],
} as const satisfies Record<string, readonly [number, number, number]>;
export type SurfName = keyof typeof SURF_MEAN;

export type PlantName = 'fir' | 'fir2' | 'jac' | 'oak' | 'bush' | 'bush2' | 'meadow';

export const MODELS = { deadTreeTrunk, fern, boulderA, boulderB, quiverTree, mossRocks, stump, barrel, cannon, chest, ship } as const;
export type ModelName = keyof typeof MODELS;

/** Promesa que anota su resultado: `use()` lo lee en el momento, sin suspender un instante. */
type Known<T> = Promise<T> & { status?: 'fulfilled'; value?: T };
function mark<T>(p: Known<T>, v: T): Promise<T> {
  p.status = 'fulfilled';
  p.value = v;
  return p;
}
function settled<T>(p: Promise<T>): Promise<T> {
  p.then((v) => mark(p, v), () => {});
  return p;
}

// Todo lo que depende del nivel gráfico se guarda con el nivel adelante en la clave, para poder
// soltar lo de los niveles que ya no se usan (ver `releaseLevels`).
const cache = new Map<string, { p: Promise<THREE.Texture>; ctl: AbortController }>();

/** Saca una entrada que falló, salvo que ya la haya reemplazado otra. */
const forget = <T>(map: Map<string, Promise<T>>, key: string, p: Promise<T>) => () => {
  if (map.get(key) === p) map.delete(key);
};

/** Textura desde una URL, achicada a `size` si es más grande (menos memoria en calidades bajas). */
function loadTexture(url: string, size: number, q: Quality, setup: (t: THREE.Texture) => void): Promise<THREE.Texture> {
  const key = `${q.id}|${url}`;
  const had = cache.get(key);
  if (had) return had.p;
  const ctl = new AbortController();
  const p = settled(
    (async () => {
      const blob = await (await fetch(url, { signal: ctl.signal })).blob();
      const opts: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      let img = await createImageBitmap(blob, opts);
      const k = size / Math.max(img.width, img.height);
      if (k < 1) {
        const small = await createImageBitmap(blob, { ...opts, resizeWidth: Math.round(img.width * k), resizeHeight: Math.round(img.height * k), resizeQuality: 'high' });
        img.close();
        img = small;
      }
      const t = new THREE.Texture(img as unknown as HTMLImageElement);
      t.flipY = false; // ya viene dada vuelta
      setup(t);
      t.needsUpdate = true;
      return t;
    })(),
  );
  p.catch(() => {
    if (cache.get(key)?.p === p) cache.delete(key);
  });
  cache.set(key, { p, ctl });
  return p;
}

const tiled = (q: Quality, srgb: boolean) => (t: THREE.Texture) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = q.anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
};

/** Una superficie lista para `surfaceMaterial`. */
export interface Surf {
  name: SurfName;
  map: THREE.Texture;
  /** Normal + rugosidad (no está en calidad baja). */
  nor?: THREE.Texture;
  mean: readonly [number, number, number];
}

const surfCache = new Map<string, Promise<Surf>>();
function loadSurf(name: SurfName, q: Quality): Promise<Surf> {
  const key = `${q.id}|${name}`;
  let p = surfCache.get(key);
  if (!p) {
    p = Promise.all([
      loadTexture(SURFACE_URLS[name], q.texSize, q, tiled(q, true)),
      q.normals ? loadTexture(SURFACE_URLS[`${name}_n`], q.texSize, q, tiled(q, false)) : undefined,
    ]).then(([map, nor]) => ({ name, map, nor, mean: SURF_MEAN[name] }));
    settled(p).catch(forget(surfCache, key, p));
    surfCache.set(key, p);
  }
  return p;
}

/** Varias superficies a la vez (suspende). `names` puede cambiar entre hoyos. */
const setCache = new Map<string, Promise<Record<string, Surf>>>();
export function useSurfs<N extends SurfName>(names: readonly N[], q: Quality): Record<N, Surf> {
  const uniq = [...new Set(names)].sort();
  const key = `${q.id}|${uniq.join()}`;
  let p = setCache.get(key);
  if (!p) {
    const list = uniq.map((n) => loadSurf(n, q) as Known<Surf>);
    const pack = (l: Surf[]) => Object.fromEntries(l.map((s) => [s.name, s]));
    const ready = list.every((s) => s.status === 'fulfilled') ? pack(list.map((s) => s.value!)) : null;
    p = ready ? mark(Promise.resolve(ready), ready) : Promise.all(list).then(pack);
    settled(p).catch(forget(setCache, key, p));
    setCache.set(key, p);
  }
  return use(p) as Record<N, Surf>;
}

const loadPlant = (name: PlantName, q: Quality) =>
  loadTexture(PLANT_URLS[name], q.texSize * 2, q, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(4, q.anisotropy);
  });
/** Atlas de tarjetas de una planta (suspende). */
export function usePlant(name: PlantName, q: Quality): THREE.Texture {
  return use(loadPlant(name, q));
}

const loadSky = (id: string, q: Quality) =>
  loadTexture(SKY_URLS[id], q.texSize * 4, q, (t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearFilter; // sin mipmaps: la costura de 360° no se nota
    t.generateMipmaps = false;
  });
/** Cielo fotografiado (media esfera de arriba); ver `sky.tsx` para la codificación. */
export function useSkyTexture(id: string, q: Quality): THREE.Texture {
  return use(loadSky(id, q));
}

const modelCache = new Map<ModelName, Promise<GLTF>>();
function loadModel(name: ModelName): Promise<GLTF> {
  let p = modelCache.get(name);
  if (!p) {
    p = new GLTFLoader().loadAsync(MODELS[name]);
    settled(p).catch(() => modelCache.delete(name));
    modelCache.set(name, p);
  }
  return p;
}
export function useModel(name: ModelName): GLTF {
  return use(loadModel(name));
}

/** Los modelos vienen con posiciones en enteros (pesan menos): se pasan a float para poder transformarlos. */
function floats(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const [name, a] of Object.entries(g.attributes)) {
    if (a.array instanceof Float32Array && !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}

/** Todas las mallas de un modelo (con su transformación horneada) para usar en InstancedMesh. */
export function modelParts(gltf: GLTF): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  const out: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = floats(m.geometry.clone());
    g.applyMatrix4(m.matrixWorld);
    out.push({ geometry: g, material: m.material as THREE.Material });
  });
  return out;
}

const THEME_ASSETS: Record<ThemeId, { surfs: SurfName[]; plants: PlantName[]; models: ModelName[] }> = {
  valle: { surfs: ['turf', 'meadow', 'bunkerSand', 'ice', 'pebbles', 'stoneWall', 'cliff', 'greyCliff', 'planks'], plants: ['jac', 'oak', 'fir', 'bush', 'meadow'], models: ['boulderA', 'boulderB'] },
  orbita: { surfs: ['plates', 'bluePlate', 'moon', 'greyCliff', 'ice'], plants: [], models: [] },
  bosque: { surfs: ['turf', 'forestFloor', 'bunkerSand', 'ice', 'pebbles', 'mossyWall', 'mossyRock', 'meadow', 'bark'], plants: ['fir', 'fir2', 'oak', 'bush', 'meadow'], models: ['fern', 'mossRocks', 'stump', 'deadTreeTrunk'] },
  desierto: { surfs: ['turf', 'dunes', 'bunkerSand', 'ice', 'pebbles', 'sandstone', 'redCliff', 'greyPlanks'], plants: ['bush2', 'meadow'], models: ['quiverTree', 'boulderA', 'boulderB', 'deadTreeTrunk'] },
  cumbres: { surfs: ['turf', 'snow', 'ice', 'pebbles', 'greyCliff', 'bark'], plants: ['fir', 'fir2'], models: ['boulderA', 'boulderB', 'deadTreeTrunk'] },
  volcan: { surfs: ['turf', 'bunkerSand', 'basalt', 'lavaWall', 'bamboo', 'palmBark', 'lava', 'planks', 'bark', 'greyCliff'], plants: ['bush', 'meadow'], models: ['cannon', 'barrel', 'chest', 'ship', 'boulderA', 'boulderB', 'fern', 'deadTreeTrunk'] },
};

/** Todo lo que baja un tema, para esperar a que esté (pantalla de carga) o mostrar el avance. */
export function themeAssets(id: ThemeId, q: Quality): Promise<unknown>[] {
  const a = THEME_ASSETS[id];
  return [
    ...a.surfs.map((s) => loadSurf(s, q)),
    ...a.plants.map((s) => loadPlant(s, q)),
    ...a.models.map(loadModel),
    ...(SKY_URLS[id] ? [loadSky(id, q)] : []),
  ];
}

/** Precarga los assets de un tema para que el cambio de hoyo no tenga saltos. */
export function preloadThemeAssets(theme: { id: ThemeId }, q: Quality) {
  for (const p of themeAssets(theme.id, q)) p.catch(() => {});
}

/** Suelta las texturas de los niveles gráficos que no están en `keep`, y corta las que seguían bajando. */
export function releaseLevels(keep: QualityId[]) {
  const old = (key: string) => !keep.some((id) => key.startsWith(id + '|'));
  for (const [key, { p, ctl }] of cache) {
    if (!old(key)) continue;
    cache.delete(key);
    ctl.abort();
    p.then((t) => t.dispose(), () => {});
  }
  for (const map of [surfCache, setCache]) for (const key of map.keys()) if (old(key)) map.delete(key);
}
