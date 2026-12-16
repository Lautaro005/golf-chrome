// Todo lo "estático" de un hoyo: cielo, niebla, luces, reflejos, escenografía y la cancha.
// Lo usan la partida y el fondo animado del menú.

import type { ReactNode } from 'react';
import type { HoleGeometry } from '../game/levels/geometry';
import type { HoleLayout } from '../game/levels/layout';
import { CourseView } from './CourseView';
import { Lights, OrbitaScenery, ReflectionEnv, SkyDome, ValleScenery } from './Environment';
import type { ThemePalette } from './theme';

export function World({
  layout, geo, theme, getTime, high, seed = 1, children,
}: {
  layout: HoleLayout;
  geo: HoleGeometry;
  theme: ThemePalette;
  getTime: () => number;
  high: boolean;
  seed?: number;
  children?: ReactNode;
}) {
  const center: [number, number, number] = [layout.w / 2, (layout.minY + layout.maxY) / 2, layout.d / 2];
  const size = Math.max(layout.w, layout.d);
  return (
    <>
      <fog attach="fog" args={[theme.fog.color, theme.fog.near + size * 0.4, theme.fog.far + size]} />
      <SkyDome theme={theme} />
      <Lights theme={theme} center={center} size={size} shadows={high} />
      {high && <ReflectionEnv theme={theme} />}
      {theme.id === 'valle' ? <ValleScenery center={center} size={size} seed={seed} /> : <OrbitaScenery center={center} size={size} />}
      <CourseView layout={layout} geo={geo} theme={theme} getTime={getTime} shadows={high} />
      {children}
    </>
  );
}
