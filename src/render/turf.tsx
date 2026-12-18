// Pasto 3D de la cancha (calidades Alta y Ultra): capas finas apiladas ("shells") donde cada
// capa dibuja sólo la sección de cada brizna a esa altura. Se afina con la distancia. También los
// pastitos que crecen contra las barandas y las paredes.

import { useMemo } from 'react';
import * as THREE from 'three';
import { getCell, type HoleLayout } from '../game/levels/layout';
import { PHYS } from '../game/constants';
import { Meadow, type Plant } from './plants';
import type { Quality } from './quality';
import { WIND } from './plants';
import { rng } from './scenery/util';

/** Convierte el material del pasto en el de las capas (usa la misma textura y sombras). */
export function shellMaterial(base: THREE.MeshStandardMaterial, layers: number, cup: { x: number; z: number }, height = 0.06): THREE.MeshStandardMaterial {
  const prev = base.onBeforeCompile;
  const prevKey = base.customProgramCacheKey.bind(base);
  base.onBeforeCompile = (s, r) => {
    prev.call(base, s, r);
    s.uniforms.uWind = WIND;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLayer;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLayer = float(gl_InstanceID + 1) / ${layers.toFixed(1)};
        transformed.y += vLayer * ${height.toFixed(3)};`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLayer; uniform float uWind; float shLayer;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        {
          float dist = distance(vSP, cameraPosition);
          float thin = smoothstep(5., 13., dist);
          vec2 g = vSP.xz * 46.;
          float lean = sin((vSP.x + vSP.z) * 2.221441) > 0. ? 1. : -1.;
          vec2 sway = vec2(sin(uWind * 1.7 + vSP.x * 1.3), cos(uWind * 1.4 + vSP.z * 1.1)) * .06;
          g -= (vec2(.7071) * lean * .55 + sway) * vLayer * vLayer * 1.6;
          vec2 id = floor(g);
          float h = (.4 + .6 * sHash(id)) * (1. - thin);
          // alrededor del hoyo está cortado al ras
          h *= smoothstep(${PHYS.cupRadius.toFixed(2)}, ${(PHYS.cupRadius + 0.35).toFixed(2)}, distance(vSP.xz, vec2(${cup.x.toFixed(2)}, ${cup.z.toFixed(2)})));
          vec2 o = (vec2(sHash(id + 3.1), sHash(id + 7.7)) - .5) * .6;
          float rad = .5 * (1. - vLayer / max(h, .001));
          if (vLayer > h || length(fract(g) - .5 - o) > rad) discard;
          shLayer = mix(.72, 1.42, vLayer) * (.86 + .28 * sHash(id + 1.7));
        }`)
      .replace('float roughnessFactor = roughness * sRough;', 'diffuseColor.rgb *= shLayer; float roughnessFactor = 1.;');
  };
  base.customProgramCacheKey = () => `shell${layers}|${cup.x},${cup.z}|${prevKey()}`;
  return base;
}

const identity = new THREE.Matrix4();
export function TurfShells({ geometry, material, layers, shadows }: { geometry: THREE.BufferGeometry; material: THREE.Material; layers: number; shadows: boolean }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geometry, material, layers);
    for (let i = 0; i < layers; i++) m.setMatrixAt(i, identity);
    m.frustumCulled = false;
    m.receiveShadow = shadows;
    return m;
  }, [geometry, material, layers, shadows]);
  return <primitive object={mesh} />;
}

const GREEN = new Set(['grass', 'cup', 'tee', 'boost', 'jump', 'portal']);

/** Matas bajitas pegadas a las barandas y al pie de las paredes. */
export function TurfFringe({ layout, q, seed, color }: { layout: HoleLayout; q: Quality; seed: number; color?: string }) {
  const items = useMemo(() => {
    const r = rng(seed * 53 + 11);
    const out: Plant[] = [];
    const per = q.id === 'medium' ? 2 : 4;
    for (const c of layout.cells) {
      if (c.kind !== 'solid' || !GREEN.has(c.surface) || c.surface === 'jump' || c.surface === 'boost') continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = getCell(layout, c.x + dx, c.z + dz);
        const wall = n?.kind === 'solid' && n.surface === 'wall';
        if (!(wall || !n || n.kind === 'void')) continue;
        for (let i = 0; i < per; i++) {
          if (r() < 0.35) continue;
          const t = r();
          const off = 0.47 - r() * 0.05;
          const x = c.x + 0.5 + (dx ? dx * off : t - 0.5);
          const z = c.z + 0.5 + (dz ? dz * off : t - 0.5);
          const fx = x - c.x;
          const fz = z - c.z;
          const [nw, ne, se, sw] = c.corners;
          const y = (nw + (ne - nw) * fx) * (1 - fz) + (sw + (se - sw) * fx) * fz;
          out.push({ x, y, z, h: 0.12 + r() * (wall ? 0.16 : 0.1), rot: r() * 6.28, tint: 0.7 + r() * 0.35, cell: [0, 5, 6, 7][Math.floor(r() * 4)] });
        }
      }
    }
    return out.slice(0, 6000);
  }, [layout, q.id, seed]);
  return <Meadow items={items} q={q} color={color} far={[14, 24]} wind={0.06} />;
}

