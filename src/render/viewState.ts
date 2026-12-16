// Estado de cámara / apuntado que cambia cada frame: vive fuera de React para no re-renderizar.

/** drag/swing = mouse o dedo, key = medidor (Espacio o A del joystick), pad = gatillo analógico. */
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
    keyStart: 0,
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

export function cancelAim() {
  view.aim.charging = false;
  view.aim.power = 0;
  view.aim.pull = 0;
  view.aim.samples = [];
}
