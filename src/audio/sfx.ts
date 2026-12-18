// Efectos de sonido sintetizados con WebAudio (sin archivos). volume 0..1 global.

type Sfx =
  | 'hit' | 'bounce' | 'cup' | 'splash' | 'fall' | 'boost' | 'jump' | 'portal' | 'bumper'
  | 'tick' | 'go' | 'ui' | 'join' | 'timeup' | 'cheer' | 'respawn'
  | 'geyser' | 'load' | 'fire' | 'flume' | 'blast';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 0.7;
let noiseBuf: AudioBuffer | null = null;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  if (master) master.gain.value = volume;
}

/** Llamar en el primer gesto del usuario (los navegadores bloquean el audio antes). */
export function unlockAudio() {
  ac();
}

function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  const len = c.sampleRate * 1.2;
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function env(_c: AudioContext, g: GainNode, t: number, a: number, peak: number, dec: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}

function tone(c: AudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(c, g, t, 0.005, peak, dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function burst(c: AudioContext, out: AudioNode, t: number, dur: number, peak: number, filterType: BiquadFilterType, f0: number, f1: number, q = 1) {
  const s = c.createBufferSource();
  s.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = filterType;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = c.createGain();
  env(c, g, t, 0.004, peak, dur);
  s.connect(f).connect(g).connect(out);
  s.start(t);
  s.stop(t + dur + 0.05);
}

/** Reproduce un efecto. `gain` 0..1 (ej. atenuación por distancia), `pan` -1..1. */
export function play(name: Sfx, gain = 1, pan = 0) {
  const c = ac();
  if (!c || !master || volume <= 0 || gain <= 0.01) return;
  const out = c.createGain();
  out.gain.value = gain;
  let node: AudioNode = out;
  if (pan && c.createStereoPanner) {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(p);
    node = p;
  }
  node.connect(master);
  const t = c.currentTime + 0.005;
  switch (name) {
    case 'hit':
      tone(c, out, 'triangle', 900, 260, t, 0.09, 0.7);
      burst(c, out, t, 0.05, 0.5, 'highpass', 3000, 1500);
      break;
    case 'bounce':
      tone(c, out, 'sine', 420, 180, t, 0.08, 0.45);
      burst(c, out, t, 0.04, 0.25, 'bandpass', 1200, 600, 2);
      break;
    case 'cup':
      [0, 0.07, 0.15].forEach((d, i) => tone(c, out, 'sine', 700 - i * 120, 500 - i * 100, t + d, 0.12, 0.45));
      [0, 0.12, 0.24].forEach((d, i) => tone(c, out, 'triangle', [784, 988, 1319][i], [784, 988, 1319][i], t + 0.32 + d, 0.22, 0.25));
      break;
    case 'splash':
      burst(c, out, t, 0.5, 0.6, 'lowpass', 2400, 300);
      tone(c, out, 'sine', 300, 90, t, 0.25, 0.3);
      break;
    case 'fall':
      tone(c, out, 'sine', 700, 80, t, 0.8, 0.35);
      break;
    case 'boost':
      burst(c, out, t, 0.35, 0.45, 'bandpass', 600, 4000, 3);
      tone(c, out, 'sawtooth', 200, 600, t, 0.25, 0.08);
      break;
    case 'jump':
      tone(c, out, 'square', 220, 880, t, 0.22, 0.12);
      tone(c, out, 'sine', 330, 990, t, 0.25, 0.3);
      break;
    case 'portal':
      tone(c, out, 'sine', 1200, 150, t, 0.4, 0.35);
      tone(c, out, 'triangle', 300, 1500, t + 0.05, 0.35, 0.15);
      break;
    case 'bumper':
      tone(c, out, 'square', 520, 520, t, 0.07, 0.18);
      tone(c, out, 'sine', 1040, 700, t, 0.15, 0.35);
      break;
    case 'tick':
      tone(c, out, 'sine', 1000, 1000, t, 0.06, 0.3);
      break;
    case 'go':
      tone(c, out, 'triangle', 523, 523, t, 0.12, 0.35);
      tone(c, out, 'triangle', 784, 784, t + 0.12, 0.25, 0.35);
      break;
    case 'ui':
      tone(c, out, 'sine', 660, 880, t, 0.06, 0.18);
      break;
    case 'join':
      tone(c, out, 'sine', 523, 784, t, 0.15, 0.25);
      break;
    case 'timeup':
      tone(c, out, 'sawtooth', 300, 120, t, 0.5, 0.2);
      break;
    case 'respawn':
      tone(c, out, 'sine', 400, 900, t, 0.15, 0.25);
      break;
    case 'geyser':
      burst(c, out, t, 0.75, 0.55, 'bandpass', 700, 2600, 0.8);
      burst(c, out, t + 0.05, 0.5, 0.3, 'highpass', 2500, 5000);
      tone(c, out, 'sine', 120, 420, t, 0.35, 0.3);
      break;
    case 'load':
      // la pelota cae en el caño y la mecha chispea
      tone(c, out, 'triangle', 240, 110, t, 0.16, 0.5);
      tone(c, out, 'square', 900, 620, t, 0.05, 0.1);
      for (let i = 0; i < 9; i++) burst(c, out, t + 0.15 + i * 0.095, 0.07, 0.12 + i * 0.012, 'highpass', 4200, 6500);
      break;
    case 'fire':
      burst(c, out, t, 0.7, 1, 'lowpass', 1800, 70);
      burst(c, out, t, 0.12, 0.6, 'highpass', 1200, 600);
      tone(c, out, 'sine', 130, 32, t, 0.55, 0.9);
      break;
    case 'flume':
      burst(c, out, t, 1.1, 0.4, 'bandpass', 500, 2200, 1.2);
      burst(c, out, t + 0.25, 0.9, 0.25, 'lowpass', 1600, 500);
      tone(c, out, 'sine', 500, 220, t, 0.8, 0.16);
      break;
    case 'blast':
      burst(c, out, t, 0.6, 0.8, 'lowpass', 1300, 60);
      tone(c, out, 'sine', 95, 28, t, 0.5, 0.7);
      for (let i = 0; i < 5; i++) burst(c, out, t + 0.12 + i * 0.07, 0.05, 0.14, 'bandpass', 900 + i * 260, 500, 3);
      break;
    case 'cheer':
      [523, 659, 784, 1047].forEach((f, i) => tone(c, out, 'triangle', f, f, t + i * 0.09, 0.3, 0.25));
      burst(c, out, t + 0.1, 0.9, 0.15, 'bandpass', 2500, 1800, 0.7);
      break;
  }
}
