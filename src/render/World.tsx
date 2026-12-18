// Todo lo "estático" de un hoyo: cielo, bruma, sol, escenografía y la cancha.
// Lo usan la partida y el fondo animado del menú.

import { useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import type { HoleGeometry } from '../game/levels/geometry';
import type { HoleLayout } from '../game/levels/layout';
import { Suspended, useSceneActive } from './active';
import { preloadThemeAssets } from './assets';
import { CourseView } from './CourseView';
import type { Quality } from './quality';
import { BosqueScenery } from './scenery/Bosque';
import { CumbresScenery } from './scenery/Cumbres';
import { DesiertoScenery } from './scenery/Desierto';
import { OrbitaScenery } from './scenery/Orbita';
import { ValleScenery } from './scenery/Valle';
import { VolcanScenery } from './scenery/Volcan';
import { Sky, Sun } from './sky';
import type { ThemePalette } from './theme';

export function World({
  layout, geo, theme, getTime, q, seed = 1, holeNumber, children,
}: {
  layout: HoleLayout;
  geo: HoleGeometry;
  theme: ThemePalette;
  getTime: () => number;
  q: Quality;
  seed?: number;
  holeNumber?: number;
  children?: ReactNode;
}) {
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, (layout.minY + layout.maxY) / 2, layout.d / 2], [layout]);
  const size = Math.max(layout.w, layout.d);
  useEffect(() => preloadThemeAssets(theme, q), [theme, q]);
  return (
    <>
      <Fog theme={theme} />
      <Sun theme={theme} center={center} size={size} q={q} />
      <Suspense fallback={<Suspended />}>
        <Sky theme={theme} q={q} />
        <CourseView layout={layout} geo={geo} theme={theme} getTime={getTime} q={q} seed={seed} holeNumber={holeNumber} />
      </Suspense>
      <Suspense fallback={<Suspended />}>
        <Scenery layout={layout} theme={theme} seed={seed} q={q} />
      </Suspense>
      {children}
    </>
  );
}

/** La bruma es de toda la escena de three: la pone la que se está viendo. */
function Fog({ theme }: { theme: ThemePalette }) {
  const scene = useThree((s) => s.scene);
  const active = useSceneActive();
  useLayoutEffect(() => {
    if (!active) return;
    const fog = new THREE.FogExp2(0xffffff, theme.fog.density);
    fog.color.setRGB(...theme.fog.color);
    scene.fog = fog;
    return () => {
      if (scene.fog === fog) scene.fog = null;
    };
  }, [active, scene, theme]);
  return null;
}

function Scenery({ layout, theme, seed, q }: { layout: HoleLayout; theme: ThemePalette; seed: number; q: Quality }) {
  const groundY = layout.minY - (theme.groundDepth ?? 0);
  switch (theme.id) {
    case 'valle':
      return <ValleScenery layout={layout} groundY={groundY} seed={seed} q={q} />;
    case 'orbita':
      return <OrbitaScenery layout={layout} theme={theme} q={q} />;
    case 'bosque':
      return <BosqueScenery layout={layout} groundY={groundY} seed={seed} q={q} />;
    case 'desierto':
      return <DesiertoScenery layout={layout} groundY={groundY} seed={seed} q={q} />;
    case 'cumbres':
      return <CumbresScenery layout={layout} groundY={groundY} seed={seed} q={q} />;
    case 'volcan':
      return <VolcanScenery layout={layout} groundY={groundY} seed={seed} q={q} />;
  }
}
