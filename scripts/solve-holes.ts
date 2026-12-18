// "Bot profesional": busca con beam search la menor cantidad de golpes para embocar cada hoyo
// usando la MISMA física que el juego. Sirve para comprobar que todos los hoyos se pueden
// completar y para calibrar el par.
//
// Uso: npx tsx scripts/solve-holes.ts [valle|orbita|bosque|desierto|cumbres|volcan|tutorial] [desde] [hasta] [-v]
//   ej: npx tsx scripts/solve-holes.ts orbita 1 5   (sin mapa: todos menos el tutorial)

import { COURSES } from '../src/game/levels/courses';
import { buildGeometry } from '../src/game/levels/geometry';
import { getCell, parseHole, type HoleLayout } from '../src/game/levels/layout';
import { distanceToCup, neighbors } from '../src/game/levels/pathfind';
import { loadRapier } from '../src/game/sim/rapier';
import { Simulation } from '../src/game/sim/Simulation';
import { powerFor } from '../src/game/power';

const VERBOSE = process.argv.includes('-v');
const [courseArg, fromArg, toArg] = process.argv.slice(2).filter((a) => a !== '-v');
const BEAM = 4;
/** Golpes máximos que prueba el bot (los hoyos largos de Cumbres y Volcán son par 7-8). */
const MAX_DEPTH = 11;
const ID = 'bot';

interface State { x: number; y: number; z: number; strokes: number; score: number; path: string[] }

function rot(dx: number, dz: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [dx * c - dz * s, dx * s + dz * c];
}

function shotsFor(L: HoleLayout, dist: Int32Array, st: State): [number, number, number][] {
  const out: [number, number, number][] = [];
  const add = (tx: number, tz: number, angles: number[], factors: number[]) => {
    const dx = tx - st.x;
    const dz = tz - st.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    for (const a of angles) {
      const [rx, rz] = rot(dx / d, dz / d, a);
      for (const f of factors) out.push([rx, rz, Math.min(1, Math.max(0.05, powerFor(d) * f))]);
    }
  };
  // 1) directo al hoyo
  add(L.cup.x, L.cup.z, [-6, -3, -1.5, 0, 1.5, 3, 6], [0.85, 1, 1.15, 1.35]);
  // 2) puntos intermedios siguiendo el campo de distancias
  let c = getCell(L, Math.floor(st.x), Math.floor(st.z));
  const idx = (cc: { x: number; z: number }) => cc.z * L.w + cc.x;
  // hasta 30 celdas por el camino: en los hoyos largos un tiro a fondo rueda ~29
  const marks = new Set([2, 4, 6, 9, 13, 18, 24, 30]);
  for (let k = 1; c && k <= 30; k++) {
    const here = dist[idx(c)];
    if (here <= 0) break;
    let best = null;
    for (const n of neighbors(L, c)) {
      const dn = dist[idx(n)];
      if (dn >= 0 && dn < here && (!best || dn < dist[idx(best)])) best = n;
    }
    if (!best) break;
    const jumpy = Math.abs(best.x - c.x) > 1 || Math.abs(best.z - c.z) > 1;
    c = best;
    if (marks.has(k) || jumpy) add(c.x + 0.5, c.z + 0.5, [-4, 0, 4], [0.8, 1, 1.25]);
    if (jumpy) break;
  }
  // 3) barrido grueso en todas las direcciones
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const p of [0.3, 0.55, 0.8, 1]) out.push([Math.cos(a), Math.sin(a), p]);
  }
  return out;
}

function simulate(sim: Simulation, st: State, shot: [number, number, number]) {
  sim.placeBall(ID, st.x, st.y, st.z);
  if (!sim.shoot(ID, shot[0], shot[1], shot[2])) return null;
  for (let i = 0; i < 120 * 25; i++) {
    const evs = sim.step();
    for (const e of evs) {
      if (e.type === 'holed') return { holed: true as const };
      if (e.type === 'oob') return null;
    }
    if (sim.status(ID) === 'rest') {
      const s = sim.snapshot(ID)!;
      return { holed: false as const, x: s.x, y: s.y, z: s.z };
    }
  }
  return null;
}

function fmtShot(st: State, shot: [number, number, number]) {
  const deg = Math.round((Math.atan2(shot[1], shot[0]) * 180) / Math.PI);
  return `desde (${st.x.toFixed(1)}, ${st.z.toFixed(1)}) dir ${deg}° pot ${(shot[2] * 100).toFixed(0)}%`;
}

async function main() {
  const R = await loadRapier();
  for (const course of Object.values(COURSES)) {
    if (courseArg ? course.id !== courseArg : course.id === 'tutorial') continue;
    const from = Number(fromArg ?? 1);
    const to = Number(toArg ?? course.holes.length);
    for (let h = from; h <= to; h++) {
      const def = course.holes[h - 1];
      if (!def) continue;
      const t0 = Date.now();
      const L = parseHole(def);
      const sim = new Simulation(R, L, { ballCollisions: false }, buildGeometry(L));
      sim.addBall(ID);
      const dist = distanceToCup(L);
      const cellScore = (x: number, z: number) => {
        const c = getCell(L, Math.floor(x), Math.floor(z));
        const d = c ? dist[c.z * L.w + c.x] : -1;
        return d < 0 ? Infinity : d + 0.04 * Math.hypot(x - L.cup.x, z - L.cup.z);
      };
      let frontier: State[] = [{ ...L.start, y: L.start.y + 0.21, strokes: 0, score: cellScore(L.start.x, L.start.z), path: [] }];
      let winPath: string[] = [];
      let solved = 0;
      let lucky = 0;
      let sims = 0;
      for (let depth = 1; depth <= MAX_DEPTH && !solved; depth++) {
        const next = new Map<string, State>();
        for (const st of frontier) {
          for (const shot of shotsFor(L, dist, st)) {
            sims++;
            const r = simulate(sim, st, shot);
            if (!r) continue;
            if (r.holed) {
              lucky ||= depth;
              // ¿es un tiro "humano"? tiene que seguir entrando con ±3° de puntería o ±10% de fuerza (3 de 4)
              let ok = 0;
              for (const [da, fp] of [[-3, 1], [3, 1], [0, 0.9], [0, 1.1]] as const) {
                const [rx, rz] = rot(shot[0], shot[1], da);
                const rr = simulate(sim, st, [rx, rz, Math.min(1, shot[2] * fp)]);
                sims++;
                if (rr?.holed) ok++;
              }
              if (ok >= 3) {
                solved = depth;
                winPath = [...st.path, fmtShot(st, shot) + ' → HOYO'];
                break;
              }
              continue;
            }
            const score = cellScore(r.x, r.z);
            if (!Number.isFinite(score)) continue;
            // casillas de 1,5: si no, los 4 mejores quedan pegados y no exploran otra cosa
            const key = `${Math.floor(r.x / 1.5)},${Math.floor(r.z / 1.5)}`;
            const prev = next.get(key);
            if (!prev || score < prev.score) next.set(key, { x: r.x, y: r.y, z: r.z, strokes: depth, score, path: [...st.path, fmtShot(st, shot) + ` → (${r.x.toFixed(1)}, ${r.z.toFixed(1)})`] });
          }
          if (solved) break;
        }
        const best = [...next.values()].sort((a, b) => a.score - b.score).slice(0, BEAM);
        if (!best.length) break;
        frontier = best;
      }
      sim.dispose();
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      const verdict = !solved ? (lucky ? 'solo con suerte' : 'NO RESUELTO') : solved > def.par ? 'PAR BAJO' : solved < def.par - 1 ? 'par alto' : 'ok';
      const line = `${course.id} ${String(h).padStart(2)} ${def.name.padEnd(22)} par ${def.par}  bot ${solved || '-'} (suerte ${lucky || '-'})  ${verdict.padEnd(16)} ${sims} tiros ${secs}s`;
      console.log(line);
      // si no lo completa, hasta dónde llegó el mejor intento
      if (!solved) winPath = [...frontier[0].path, `(se quedó a ${frontier[0].score.toFixed(0)} celdas del hoyo)`];
      if (VERBOSE) for (const p of winPath) console.log('      ' + p);
    }
  }
}

main();
