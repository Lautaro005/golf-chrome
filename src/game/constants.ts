// Constantes globales del juego. Todo lo que afecta la "sensación" de la física
// está acá para poder afinarlo sin tocar la lógica. Unidades: 1 = 1 celda del mapa ASCII.

export const GRID = {
  /** Altura de un "nivel" de la capa de alturas (dígito 1 = 0.5 unidades). */
  levelH: 0.5,
  /** Altura de un bloque de pared '#' por encima de su base. */
  wallH: 0.8,
  /** Profundidad del fondo de un charco de agua respecto del piso. */
  waterDepth: 0.7,
  /** Nivel visual de la superficie del agua respecto del piso. */
  waterSurface: -0.22,
  /** Baranda automática sobre bordes que dan al vacío. */
  railH: 0.42,
  railT: 0.18,
};

export const PHYS = {
  /** Paso fijo de simulación (s). */
  dt: 1 / 120,
  gravity: 12,
  ballRadius: 0.2,
  cupRadius: 0.36,
  /** Velocidad máxima de un tiro al 100% de potencia (u/s). */
  maxShotSpeed: 21,
  /** Exponente de la curva potencia → velocidad (más control en tiros cortos). */
  powerCurve: 1.5,
  /** Amortiguación lineal "de aire" de Rapier. */
  airDamping: 0.04,
  /** Amortiguación proporcional a la velocidad cuando rueda sobre el piso. */
  rollDamping: 0.5,
  /** Velocidad por debajo de la cual la pelota puede quedarse quieta. */
  stopSpeed: 0.14,
  /** Tiempo quieta para considerarse "en reposo" (puede volver a tirar). */
  restTime: 0.28,
  /** Velocidad máxima a la que entra al hoyo (más rápido "pasa de largo"). */
  cupMaxSpeed: 6.2,
  /** Radio y fuerza del "imán" suave del hoyo. */
  cupMagnetRadius: 0.75,
  cupMagnetAccel: 2.6,
  /** Restituciones (rebote). */
  wallRestitution: 0.62,
  floorRestitution: 0.05,
  ballRestitution: 0.75,
  /** Bumpers (hongos, cactus): velocidad normal mínima de salida. 0.1.2: +25 % (antes 8.5). */
  bumperSpeed: 10.6,
  /** Boost: velocidad objetivo y aceleración. */
  boostSpeed: 14,
  boostAccel: 70,
  /** Jump pad: velocidad vertical de salida. */
  jumpSpeed: 7.6,
  /** Tiempo de animación al caer al agua / vacío antes de reaparecer (s). */
  oobDelay: 0.9,
  /** Tiempo máximo que un tiro puede durar antes de forzar reposo (s). */
  maxShotDuration: 25,
};

/** Coeficiente de fricción de rodadura (desaceleración = mu * g) por superficie. */
export const SURFACE_MU: Record<string, number> = {
  grass: 0.1,
  tee: 0.1,
  cup: 0.1,
  wall: 0.1,
  boost: 0.1,
  jump: 0.1,
  portal: 0.1,
  force: 0.1,
  sand: 0.75,
  ice: 0.012,
  water: 0.6,
};

/** Amortiguación extra por superficie (se suma a rollDamping). */
export const SURFACE_DAMP: Record<string, number> = {
  sand: 2.2,
  ice: -0.42,
};

export const RULES = {
  /** Tope de golpes por hoyo. Al llegarse, el jugador termina el hoyo con ese puntaje. */
  maxStrokes: 12,
  /** Penalidad al terminarse el tiempo sin embocar (se suma a los golpes). */
  timeoutPenalty: 2,
  /** Penalidad por caer al agua / vacío (desde la v0.1.1 no suma: solo se pierde el tiro). */
  oobPenalty: 0,
  /** Penalidad por volver al último lugar seguro con R. */
  resetPenalty: 1,
  introMs: 3200,
  resultsMs: 7000,
  defaultTimeLimit: 90,
  minHoles: 9,
  maxHoles: 25,
  maxPlayers: 8,
};

export const NET = {
  protocol: 5,
  appId: 'golf-chrome.game/v1',
  /** Servidores públicos de Nostr que presentan a los jugadores para la conexión directa. */
  signalRelays: [
    'wss://relay.ditto.pub',
    'wss://relay.primal.net',
    'wss://nostr.overmind.lol',
    'wss://relay.mostro.network',
    'wss://relay.fundstr.me',
    'wss://bucket.coracle.social',
    'wss://relay.guggero.org',
  ],
  /** Brokers MQTT públicos por los que pasa la partida (cifrada) si no hay conexión directa, en orden de preferencia. */
  brokers: ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'],
  /** Snapshots por segundo enviados a la red. */
  snapRate: 20,
  /** Retardo de interpolación en clientes (s): el normal y hasta dónde crece si la red no acompaña. */
  interpDelay: 0.11,
  maxInterpDelay: 0.55,
  /** Cada cuánto se reenvía el estado completo de la sala (ms). */
  roomHeartbeatMs: 2000,
};

/** Colores por slot de jugador (etiquetas, tabla, estela). */
export const PLAYER_COLORS = [
  '#ff5d8f', '#36c5ff', '#ffd23f', '#7cff6b', '#b18cff', '#ff9248', '#3ef0c8', '#f0f0f0',
];
