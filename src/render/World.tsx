// Todo lo "estático" de un hoyo: cielo, niebla, luces, reflejos, escenografía y la cancha.
// Lo usan la partida y el fondo animado del menú.

import { Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { preloadThemeAssets } from './assets';
import type { HoleGeometry } from '../game/levels/geometry';
import type { HoleLayout } from '../game/levels/layout';
import { CourseView } from './CourseView';
import { Lights, OrbitaScenery, ReflectionEnv, SkyDome, ValleScenery } from './Environment';
import { BosqueScenery } from './scenery/Bosque';
import { CumbresScenery } from './scenery/Cumbres';
import { DesiertoScenery } from './scenery/Desierto';
import type { ThemePalette } from './theme';

export function World({
  layout, geo, theme, getTime, high, seed = 1, holeNumber, children,
}: {
  layout: HoleLayout;
  geo: HoleGeometry;
  theme: ThemePalette;
  getTime: () => number;
  high: boolean;
  seed?: number;
  holeNumber?: number;
  children?: ReactNode;
}) {
  const center = useMemo<[number, number, number]>(() => [layout.w / 2, (layout.minY + layout.maxY) / 2, layout.d / 2], [layout]);
  const size = Math.max(layout.w, layout.d);
  useEffect(() => preloadThemeAssets(theme), [theme]);
  return (
    <>
      <fog attach="fog" args={[theme.fog.color, theme.fog.near + size * 0.4, theme.fog.far + size]} />
      <SkyDome theme={theme} />
      <Lights theme={theme} center={center} size={size} shadows={high} />
      {high && <ReflectionEnv theme={theme} />}
      <Suspense fallback={null}>
        <Scenery layout={layout} theme={theme} center={center} size={size} seed={seed} high={high} />
      </Suspense>
      <Suspense fallback={null}>
        <CourseView layout={layout} geo={geo} theme={theme} getTime={getTime} shadows={high} holeNumber={holeNumber} />
      </Suspense>
      {children}
    </>
  );
}

function Scenery({ layout, theme, center, size, seed, high }: {
  layout: HoleLayout;
  theme: ThemePalette;
  center: [number, number, number];
  size: number;
  seed: number;
  high: boolean;
}) {
  const groundY = layout.minY - (theme.groundDepth ?? 0);
  switch (theme.id) {
    case 'valle':
      return <ValleScenery center={center} size={size} seed={seed} high={high} />;
    case 'orbita':
      return <OrbitaScenery center={center} size={size} />;
    case 'bosque':
      return <BosqueScenery layout={layout} groundY={groundY} seed={seed} high={high} />;
    case 'desierto':
      return <DesiertoScenery layout={layout} groundY={groundY} seed={seed} high={high} />;
    case 'cumbres':
      return <CumbresScenery layout={layout} groundY={groundY} seed={seed} high={high} />;
  }
}
