// La partida en 3D. Se vuelve a montar la escena en cada hoyo (key = hole.key) y, si cambian los
// gráficos, sólo el escenario (ver `World`): las pelotas y la cámara siguen como estaban.

import { useEffect, useState } from 'react';
import { getCourse } from '../game/levels/courses';
import type { ClientController, HoleInfo } from '../game/match/ClientController';
import { useApp } from '../state/store';
import { AimGuide } from './AimGuide';
import { Balls } from './Balls';
import { CameraRig } from './CameraRig';
import { useGameControls } from './controls';
import { EventEffects } from './Effects';
import type { Quality } from './quality';
import { THEMES } from './theme';
import { TutorialBeacon } from './TutorialBeacon';
import { World, type NextLevel } from './World';

/** El hoyo actual del cliente, re-renderizando cuando cambia. */
export function useHole(client: ClientController): HoleInfo | null {
  const [hole, setHole] = useState<HoleInfo | null>(client.hole);
  useEffect(() => {
    setHole(client.hole);
    return client.onRoomChange(() => setHole(client.hole));
  }, [client]);
  return hole;
}

function HoleScene({ client, hole, q, next }: { client: ClientController; hole: HoleInfo; q: Quality; next: NextLevel | null }) {
  const room = useApp((s) => s.room);
  const theme = THEMES[getCourse(room?.settings.courseId ?? 'valle').theme];
  const players = room?.players ?? [];
  const cup = hole.layout.cup;
  return (
    <>
      <World layout={hole.layout} geo={hole.geo} theme={theme} getTime={() => client.renderTime()} q={q} next={next} seed={hole.courseHole + 1} holeNumber={hole.holeIdx + 1} />
      <Balls client={client} players={players} selfId={client.selfId} cup={cup} />
      <AimGuide client={client} layout={hole.layout} />
      <CameraRig client={client} layout={hole.layout} holeKey={hole.key} />
      {room?.settings.tutorial && <TutorialBeacon layout={hole.layout} />}
      <EventEffects client={client} cup={cup} theme={theme} />
    </>
  );
}

/** El hoyo que se está jugando (dentro del canvas de `Stage`). */
export function GameHole({ client, q, next }: { client: ClientController; q: Quality; next: NextLevel | null }) {
  const hole = useHole(client);
  return hole && <HoleScene key={hole.key} client={client} hole={hole} q={q} next={next} />;
}

/** Capa transparente encima del canvas que recibe el mouse, los dedos y el teclado. */
export function GameInput({ client }: { client: ClientController }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useGameControls(client, el);
  return <div ref={setEl} className="game-input" />;
}
