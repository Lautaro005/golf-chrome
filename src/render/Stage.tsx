// El único canvas 3D de la página: adentro viven los fondos del menú (ya armados) y, cuando se
// juega, el hoyo. Al compartirlo, texturas y shaders que cargó la pantalla de inicio ya están
// en la placa cuando arranca la partida.

import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { getCourse } from '../game/levels/courses';
import type { CourseId } from '../game/levels/types';
import type { ClientController } from '../game/match/ClientController';
import { useApp } from '../state/store';
import { releaseLevels } from './assets';
import { Particles } from './Effects';
import { GameHole } from './GameScene';
import { MenuScenes } from './MenuScenes';
import { PerfWatch } from './PerfWatch';
import { Post } from './Post';
import { QUALITY, useDpr, useQuality, type Quality, type QualityId } from './quality';
import { THEMES } from './theme';
import type { NextLevel } from './World';

/** Siempre el mismo tipo: si cambiara al apagarlas, habría que compilar todos los shaders de nuevo. */
const SHADOWS = { on: { enabled: true, type: THREE.PCFShadowMap }, off: { enabled: false, type: THREE.PCFShadowMap } };

/** Lente: el menú usa un ángulo más cerrado que la partida. */
function Lens({ fov }: { fov: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.fov = fov;
    if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [camera, fov]);
  return null;
}

/** `client` = partida en curso; sin partida se ven los fondos del menú. */
export function Stage({ client }: { client: ClientController | null }) {
  const playing = !!client;
  const fade = useRef<HTMLDivElement>(null);
  const [backdrop, setBackdrop] = useState<CourseId | null>(null);
  const played = useApp((s) => s.room?.settings.courseId);
  const form = useApp((s) => s.previewCourse);
  const preview = played ?? form;
  const course = playing ? (played ?? 'valle') : backdrop;
  const theme = THEMES[getCourse(course ?? 'valle').theme];

  // Al elegir otro nivel se sigue dibujando con el de antes mientras `World` arma el nuevo al lado;
  // cuando está listo se cambia todo junto: ni pantalla de carga ni hueco.
  const want = useQuality();
  const [level, setLevel] = useState(want);
  // los fondos no necesitan Ultra
  const forMenu = (l: Quality) => (l.id === 'ultra' ? QUALITY.high : l);
  const menuQ = forMenu(level);
  const q = playing ? level : menuQ;
  const wantQ = playing ? want : forMenu(want);
  const next = useMemo<NextLevel | null>(() => (wantQ === q ? null : { q: wantQ, onReady: () => setLevel(want) }), [wantQ, q, want]);
  useEffect(() => {
    if (want !== level && (!next || !course)) setLevel(want); // no hay nada que preparar
  }, [want, level, next, course]);
  const dpr = useDpr(q);
  // corre después de desmontar lo del nivel anterior
  const using = [level.id, menuQ.id, want.id, wantQ.id].join();
  useEffect(() => releaseLevels(using.split(',') as QualityId[]), [using]);
  return (
    <div className={'stage' + (playing ? ' playing' : '')}>
      <Canvas
        shadows={q.shadowMap ? SHADOWS.on : SHADOWS.off}
        dpr={dpr}
        camera={{ fov: 45, near: 0.1, far: 900, position: [0, 12, 12] }}
        // no se puede cambiar con el canvas andando y los niveles sin posprocesado lo necesitan
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <PerfWatch playing={playing} level={level.id} />
        <Lens fov={playing ? 55 : 45} />
        <MenuScenes q={menuQ} next={playing ? null : next} active={!playing} preview={preview} fade={fade} onTheme={setBackdrop} />
        {client && <GameHole client={client} q={level} next={next} />}
        <Particles />
        <Post theme={theme} q={q} />
      </Canvas>
      <div ref={fade} className="stage-fade on" />
    </div>
  );
}
