// Posprocesado según la calidad: oclusión ambiental, brillo de las luces, revelado de película
// (tone mapping), un toque de contraste y viñeta. Sin posprocesado, el revelado lo hace el renderer.

import { useThree } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useLayoutEffect, type JSX } from 'react';
import * as THREE from 'three';
import type { Quality } from './quality';
import type { ThemePalette } from './theme';

export function Post({ theme, q }: { theme: ThemePalette; q: Quality }) {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    gl.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = theme.light.exposure;
  }, [gl, q, theme]);
  if (!q.post) return null;
  const neon = theme.style === 'neon';
  const effects: JSX.Element[] = [];
  if (q.ao) effects.push(<N8AO key="ao" quality={q.ao.quality} halfRes={q.ao.halfRes} aoRadius={0.7} distanceFalloff={0.5} intensity={neon ? 1.5 : 1.6} color="#0a0d10" />);
  if (q.bloom) effects.push(<Bloom key="bloom" intensity={theme.bloom} luminanceThreshold={neon ? 1 : 1.6} luminanceSmoothing={0.3} mipmapBlur />);
  effects.push(
    <ToneMapping key="tone" mode={ToneMappingMode.ACES_FILMIC} />,
    <HueSaturation key="sat" saturation={neon ? 0.05 : 0.12} />,
    <BrightnessContrast key="con" contrast={0.08} />,
    <Vignette key="vig" eskil={false} offset={0.28} darkness={0.45} />,
  );
  return (
    <EffectComposer multisampling={q.msaa} key={q.id}>
      {effects}
    </EffectComposer>
  );
}
