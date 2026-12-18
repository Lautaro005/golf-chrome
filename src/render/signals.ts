// Avisos cortos de los eventos de la partida hacia los obstáculos que se dibujan (el cañón se
// carga y dispara). Así `CourseView` no necesita saber nada de jugadores ni de la red.

type Kind = 'load' | 'fire';
const log: { kind: Kind; x: number; z: number; at: number }[] = [];

export function signal(kind: Kind, x: number, z: number) {
  log.push({ kind, x, z, at: performance.now() });
  if (log.length > 24) log.shift();
}

/** Segundos desde el último aviso de ese tipo a menos de `r` unidades (Infinity si no hubo). */
export function since(kind: Kind, x: number, z: number, r = 3): number {
  for (let i = log.length - 1; i >= 0; i--) {
    const s = log[i];
    if (s.kind === kind && Math.hypot(s.x - x, s.z - z) < r) return (performance.now() - s.at) / 1000;
  }
  return Infinity;
}
