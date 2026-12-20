// Todo lo "estático" de un hoyo: cielo, bruma, sol, escenografía y la cancha.
// Lo usan la partida y el fondo animado del menú.

import { useFrame as useCanvasFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { HoleGeometry } from '../game/levels/geometry';
import type { HoleLayout } from '../game/levels/layout';
import { SceneSlot, Suspended, usePending, useSceneActive, type Pending } from './active';
import { preloadThemeAssets } from './assets';
import { compileAhead } from './compile';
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

interface WorldProps {
  layout: HoleLayout;
  geo: HoleGeometry;
  theme: ThemePalette;
  getTime: () => number;
  q: Quality;
  seed?: number;
  holeNumber?: number;
}

/** Cambio de nivel gráfico en curso: cuál viene y a quién avisarle que ya se puede mostrar. */
export interface NextLevel {
  q: Quality;
  onReady: () => void;
}

/**
 * El escenario con el nivel gráfico `q`. Si viene otro (`next`), se arma escondido al lado y se
 * avisa cuando tiene texturas y shaders listos; al pasar a ser `q` sólo se prende, y el viejo se va.
 */
export function World({ q, next, ...rest }: WorldProps & { next: NextLevel | null }) {
  const active = useSceneActive();
  return [q, ...(next ? [next.q] : [])].map((level) => (
    <Level key={level.id} active={active && level === q} onReady={level === q ? null : next!.onReady} q={level} {...rest} />
  ));
}

function Level({ active, onReady, ...props }: WorldProps & { active: boolean; onReady: (() => void) | null }) {
  const up = usePending();
  const pending = useMemo<Pending>(() => ({ n: 0, up }), [up]);
  const group = useRef<THREE.Group | null>(null);
  const three = useThree((s) => s.get);
  const wait = useRef({ calm: 0, asked: false });
  const ready = useRef(onReady);
  useLayoutEffect(() => {
    ready.current = onReady;
    return () => {
      ready.current = null;
    };
  }, [onReady]);
  useCanvasFrame(() => {
    const w = wait.current;
    if (!ready.current || w.asked || !group.current) return;
    w.calm = pending.n ? 0 : w.calm + 1;
    if (w.calm < 2) return;
    w.asked = true;
    const { gl, scene, camera } = three();
    const done = () => ready.current?.();
    compileAhead(gl, scene, camera, group.current, props.q).then(done, done);
  });
  return (
    <SceneSlot active={active} pending={pending} groupRef={(g) => { group.current = g; }}>
      <Scene {...props} />
    </SceneSlot>
  );
}

function Scene({ layout, geo, theme, getTime, q, seed = 1, holeNumber }: WorldProps) {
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
