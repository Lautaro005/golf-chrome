// Raíz de la UI: decide qué pantalla mostrar según el estado global.

import { useEffect } from 'react';
import { setVolume, unlockAudio } from '../audio/sfx';
import { GameInput } from '../render/GameScene';
import { useGamepad } from '../render/gamepad';
import { Stage } from '../render/Stage';
import { useApp } from '../state/store';
import { clearInviteHash, readInvite } from './actions';
import { Toasts } from './common';
import { FinalPanel, Hud } from './Hud';
import { Lobby } from './Lobby';
import { TutorialComplete } from './Tutorial';
import { CreateRoom, JoinRoom, MainMenu } from './Menu';
import { HelpModal } from './Modals';
import { SettingsModal } from './Settings';

export function App() {
  // al cambiar el idioma se vuelve a dibujar toda la UI (los textos salen de t())
  useApp((s) => s.prefs.lang);
  const screen = useApp((s) => s.screen);
  const session = useApp((s) => s.session);
  const room = useApp((s) => s.room);
  const settingsOpen = useApp((s) => s.settingsOpen);
  const helpOpen = useApp((s) => s.helpOpen);
  useGamepad();

  useEffect(() => {
    setVolume(useApp.getState().prefs.volume);
    // link de invitación (#join=CODIGO&pw=...): al abrir la página o si se pega con la página abierta
    const checkInvite = () => {
      const inv = readInvite();
      if (!inv) return;
      clearInviteHash();
      if (useApp.getState().session) return; // ya está en una sala
      useApp.getState().set({ invite: inv, screen: 'join' });
    };
    checkInvite();
    window.addEventListener('hashchange', checkInvite);
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    // avisar al resto si se cierra la pestaña
    const bye = () => useApp.getState().session?.end('left');
    window.addEventListener('pagehide', bye);
    return () => {
      window.removeEventListener('pagehide', bye);
      window.removeEventListener('hashchange', checkInvite);
    };
  }, []);

  const inRoom = screen === 'room' && !!session && !!room;
  const playing = inRoom && room!.phase !== 'lobby' && room!.phase !== 'final';

  return (
    <>
      <Stage client={playing ? session!.client : null} />
      {screen === 'menu' && <MainMenu />}
      {screen === 'create' && <CreateRoom />}
      {screen === 'join' && <JoinRoom />}
      {inRoom && room!.phase === 'lobby' && !room!.settings.tutorial && <Lobby />}
      {inRoom && room!.phase === 'final' && (room!.settings.tutorial ? <TutorialComplete session={session!} /> : <FinalPanel session={session!} />)}
      {playing && (
        <>
          <GameInput client={session!.client} />
          <Hud session={session!} />
        </>
      )}
      <Toasts />
      {settingsOpen && <SettingsModal />}
      {helpOpen && <HelpModal />}
    </>
  );
}
