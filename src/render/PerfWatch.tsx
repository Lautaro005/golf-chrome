// Mide los cuadros por segundo: los muestra si el jugador lo pide y, con la calidad en
// "Automática", baja un nivel cuando la partida no llega a verse fluida. Si bajar no sirvió
// (el navegador limita los cuadros, por ejemplo en ahorro de batería), vuelve al nivel anterior.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { useApp } from '../state/store';
import { QUALITY_ORDER, type QualityId } from './quality';

const MIN_FPS = 38;
/** Cuánto tiene que mejorar para que valga la pena haber bajado. */
const WORTH = 1.12;

/** Lo último que hizo el modo automático. */
const auto: { from: QualityId | null; fps: number; capped: boolean } = { from: null, fps: 0, capped: false };

export function PerfWatch({ playing, level }: { playing: boolean; level: QualityId }) {
  const showFps = useApp((s) => s.prefs.showFps);
  const label = useMemo(() => {
    const d = document.createElement('div');
    d.className = 'fps';
    return d;
  }, []);
  useEffect(() => {
    if (!showFps) return;
    document.body.appendChild(label);
    return () => label.remove();
  }, [showFps, label]);
  // `?debug`: golf.three = estado de three (gl, scene, camera, advance) para medir e inspeccionar
  const three = useThree((s) => s.get);
  useEffect(() => {
    const golf = (window as { golf?: Record<string, unknown> }).golf;
    if (golf) golf.three = three();
  }, [three]);
  const m = useRef({ t: 0, n: 0, age: 0, sum: 0, samples: 0, slow: 0 });
  // con cada nivel se mide de cero, sin contar el tirón del cambio
  useEffect(() => {
    m.current = { t: 0, n: 0, age: 0, sum: 0, samples: 0, slow: 0 };
  }, [level]);
  useFrame((_, dt) => {
    const s = m.current;
    // pestaña en segundo plano o un tirón de carga: no cuenta
    if (dt > 0.35 || document.hidden) {
      s.t = s.n = 0;
      return;
    }
    s.t += dt;
    s.n++;
    s.age += dt;
    if (s.t < 1) return;
    const fps = s.n / s.t;
    s.t = s.n = 0;
    if (showFps) label.textContent = `${Math.round(fps)} FPS`;
    const { prefs, autoQuality, setAutoQuality } = useApp.getState();
    // en el menú sólo se muestran: los bots de fondo no dicen cómo va a andar la partida
    if (!playing) {
      s.age = s.sum = s.samples = s.slow = 0;
      return;
    }
    if (prefs.quality !== 'auto') {
      auto.from = null;
      auto.capped = false;
      return;
    }
    if (auto.capped || s.age < 6) return;
    s.sum += fps;
    if (fps < MIN_FPS) s.slow++;
    if (++s.samples < 4) return;
    const mean = s.sum / s.samples;
    const slow = s.slow >= 3;
    s.sum = s.samples = s.slow = 0;
    if (auto.from && slow && mean < auto.fps * WORTH) {
      auto.capped = true;
      setAutoQuality(auto.from);
      return;
    }
    const i = QUALITY_ORDER.indexOf(autoQuality);
    if (slow && i > 0) {
      auto.from = autoQuality;
      auto.fps = mean;
      setAutoQuality(QUALITY_ORDER[i - 1]);
    } else auto.from = null;
  });
  return null;
}
