// Canvas 3D de la partida. Se vuelve a montar la escena en cada hoyo (key = hole.key).

import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { useEffect, useState } from 'react';
import { getCourse } from '../game/levels/courses';
import type { ClientController, HoleInfo } from '../game/match/ClientController';
import { useApp } from '../state/store';
import { AimGuide } from './AimGuide';
import { Balls } from './Balls';
import { CameraRig } from './CameraRig';
import { useGameControls } from './controls';
import { EventEffects, Particles } from './Effects';
import { THEMES } from './theme';
import { TutorialBeacon } from './TutorialBeacon';
import { World } from './World';

/** El hoyo actual del cliente, re-renderizando cuando cambia. */
export function useHole(client: ClientController): HoleInfo | null {
  const [hole, setHole] = useState<HoleInfo | null>(client.hole);
  useEffect(() => {
    setHole(client.hole);
    return client.onRoomChange(() => setHole(client.hole));
  }, [client]);
  return hole;
}

function HoleScene({ client, hole, high }: { client: ClientController; hole: HoleInfo; high: boolean }) {
  const room = useApp((s) => s.room);
  const theme = THEMES[getCourse(room?.settings.courseId ?? 'valle').theme];
  const players = room?.players ?? [];
  const cup = hole.layout.cup;
  return (
    <>
      <World layout={hole.layout} geo={hole.geo} theme={theme} getTime={() => client.renderTime()} high={high} seed={hole.courseHole + 1} holeNumber={hole.holeIdx + 1} />
      <Balls client={client} players={players} selfId={client.selfId} cup={cup} />
      <AimGuide client={client} layout={hole.layout} />
      <CameraRig client={client} layout={hole.layout} holeKey={hole.key} />
      {room?.settings.tutorial && <TutorialBeacon layout={hole.layout} />}
      <Particles />
      <EventEffects client={client} cup={cup} theme={theme} />
      {high && (
        <EffectComposer multisampling={4}>
          <Bloom intensity={theme.bloom} luminanceThreshold={0.82} luminanceSmoothing={0.2} mipmapBlur />
          <Vignette eskil={false} offset={0.25} darkness={0.55} />
        </EffectComposer>
      )}
    </>
  );
}

export function GameCanvas({ client }: { client: ClientController }) {
  const hole = useHole(client);
  const quality = useApp((s) => s.prefs.quality);
  const high = quality === 'high';
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useGameControls(client, el);
  return (
    <div ref={setEl} className="game-canvas">
      <Canvas
        shadows={high ? 'percentage' : false}
        dpr={high ? [1, 2] : [0.6, 1]}
        camera={{ fov: 55, near: 0.1, far: 900, position: [0, 12, 12] }}
        gl={{ antialias: !high, powerPreference: 'high-performance' }}
      >
        {hole && <HoleScene key={hole.key + quality} client={client} hole={hole} high={high} />}
      </Canvas>
    </div>
  );
}
