// Estado de cámara / apuntado que cambia cada frame: vive fuera de React para no re-renderizar.

/** drag/swing = mouse o dedo, key = Espacio (o A del joystick) + W/S, pad = gatillo analógico. */
export type AimSource = 'drag' | 'swing' | 'key' | 'pad';

export const view = {
  yaw: 0,
  pitch: 0.38,
  dist: 6.5,
  /** Vista aérea del hoyo (tecla F / botón). */
  overview: false,
  keys: new Set<string>(),
  aim: {
    charging: false,
    source: 'drag' as AimSource,
    power: 0,
    /** swing: cuánto se tiró hacia atrás (0..1). */
    pull: 0,
    startX: 0,
    startY: 0,
    lastY: 0,
    samples: [] as { t: number; y: number }[],
    /** Espacio/A: hacia dónde empuja el joystick la potencia (−1..1) y cuánto hace que se mantiene. */
    padDir: 0,
    ramp: 0,
    /** Puntero (mouse o dedo) que está cargando el tiro. */
    pointerId: -1,
    lastX: 0,
    /** Última potencia usada (para mostrar en el HUD tras el tiro). */
    lastShotPower: 0,
    lastShotAt: 0,
  },
  camDrag: { active: false, x: 0, y: 0 },
  /** Clave del hoyo para el que ya se inicializó la cámara. */
  holeKey: '',
  /** Momento (performance.now) en que empezó la intro del hoyo actual. */
  introAt: 0,
  /** true mientras el jugador local puede tirar (lo calcula el CameraRig cada frame). */
  canShoot: false,
  /** Posición de la pelota seguida (para el HUD / sonido posicional). */
  focus: { x: 0, y: 0, z: 0 },
  resetHoldStart: 0,
  /** Tutorial: centro (x, z) de la próxima estación, donde se dibuja la luz guía. */
  beacon: null as null | { x: number; z: number },
  /** Tutorial: cuánto giró la cámara en total (rad), para el paso "Mirá alrededor". */
  yawTravel: 0,
  /** Tutorial: se usó la vista aérea alguna vez. */
  usedOverview: false,
};

export function aimDir(): { dx: number; dz: number } {
  return { dx: -Math.sin(view.yaw), dz: -Math.cos(view.yaw) };
}

export function yawFromDir(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

/**
 * Tiro con Espacio (o A): la potencia arranca en 0 y la manejan W/S (o flechas / stick).
 * Un toque corto mueve ~1 %; manteniendo acelera y va de 0 a 100 % en poco más de un segundo.
 */
export function startKeyAim() {
  view.aim.charging = true;
  view.aim.source = 'key';
  view.aim.power = 0;
  view.aim.padDir = 0;
  view.aim.ramp = 0;
}

export function stepKeyAim(dt: number) {
  const a = view.aim;
  if (!a.charging || a.source !== 'key') return;
  const held = (...codes: string[]) => (codes.some((c) => view.keys.has(c)) ? 1 : 0);
  const dir = Math.min(1, Math.max(-1, held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') + a.padDir));
  if (!dir) {
    a.ramp = 0;
    return;
  }
  a.ramp = Math.min(1, a.ramp + dt / 0.45);
  a.power = Math.min(1, Math.max(0, a.power + dir * dt * (0.22 + 0.83 * a.ramp)));
}

export function cancelAim() {
  view.aim.charging = false;
  view.aim.power = 0;
  view.aim.pull = 0;
  view.aim.samples = [];
}
