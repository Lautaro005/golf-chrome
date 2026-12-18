// El único canvas 3D de la página: adentro viven los fondos del menú (ya armados) y, cuando se
// juega, el hoyo. Al compartirlo, texturas y shaders que cargó la pantalla de inicio ya están
// en la placa cuando arranca la partida.

import { Canvas, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import { getCourse } from '../game/levels/courses';
import type { CourseId } from '../game/levels/types';
import type { ClientController } from '../game/match/ClientController';
import { useApp } from '../state/store';
import { Particles } from './Effects';
import { GameHole } from './GameScene';
import { MenuScenes } from './MenuScenes';
import { PerfWatch } from './PerfWatch';
import { Post } from './Post';
import { QUALITY, useDpr, useQuality } from './quality';
import { THEMES } from './theme';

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
  const level = useQuality();
  const playing = !!client;
  // los fondos no necesitan Ultra
  const menuQ = level.id === 'ultra' ? QUALITY.high : level;
  const q = playing ? level : menuQ;
  const dpr = useDpr(q);
  const fade = useRef<HTMLDivElement>(null);
  const [backdrop, setBackdrop] = useState<CourseId>('valle');
  const played = useApp((s) => s.room?.settings.courseId);
  const form = useApp((s) => s.previewCourse);
  const preview = played ?? form;
  const theme = THEMES[getCourse(playing ? (played ?? 'valle') : backdrop).theme];
  return (
    <div className={'stage' + (playing ? ' playing' : '')}>
      <Canvas
        key={level.id}
        shadows={q.shadowMap ? 'percentage' : false}
        dpr={dpr}
        camera={{ fov: 45, near: 0.1, far: 900, position: [0, 12, 12] }}
        gl={{ antialias: !q.post, powerPreference: 'high-performance' }}
      >
        <PerfWatch playing={playing} />
        <Lens fov={playing ? 55 : 45} />
        <MenuScenes q={menuQ} active={!playing} preview={preview} fade={fade} onTheme={setBackdrop} />
        {client && <GameHole client={client} q={level} />}
        <Particles />
        <Post theme={theme} q={q} />
      </Canvas>
      <div ref={fade} className="stage-fade on" />
    </div>
  );
}
