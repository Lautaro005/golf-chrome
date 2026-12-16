// Potencia (0..1) necesaria para que la pelota ruede `dist` unidades en pasto plano.
// Medido con scripts/measure-power.ts: si se cambia PHYS.maxShotSpeed, PHYS.powerCurve o la
// fricción, volver a medir y actualizar la tabla. La usan el bot (solve-holes) y el menú.

const TABLE: [number, number][] = [
  [0, 0], [0.96, 0.2], [2.54, 0.3], [4.82, 0.4], [7.72, 0.5], [11.15, 0.6], [17.19, 0.75], [24.15, 0.9], [29.25, 1],
];

export function powerFor(dist: number): number {
  for (let i = 1; i < TABLE.length; i++) {
    if (dist <= TABLE[i][0]) {
      const [d0, p0] = TABLE[i - 1];
      const [d1, p1] = TABLE[i];
      return p0 + ((dist - d0) / (d1 - d0)) * (p1 - p0);
    }
  }
  return 1;
}
