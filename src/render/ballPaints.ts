// Pelotas pintadas "sobre la esfera": el color sale de la dirección de cada punto, así el dibujo
// no tiene costura ni se estira en los polos. Sirven para la textura y, directo, para la miniatura.

export type RGB = [number, number, number];

/**
 * Color de un punto de la esfera (x derecha, y arriba, z hacia quien mira; largo 1), de 0 a 1.
 * `glow` (en negro) es lo que brilla solo; cuenta únicamente en los estilos con `emissive`.
 */
export type Shade = (x: number, y: number, z: number, glow: RGB) => RGB;

const hex = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as RGB;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const times = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0 antes de `a`, 1 después de `b`, suave en el medio. */
const step = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** 1 dentro de una línea de medio ancho `w` centrada en 0, con el borde suavizado. */
const line = (v: number, w: number, soft = 0.014) => 1 - step(w, w + soft, Math.abs(v));

function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function lattice(x: number, y: number, z: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruido suave de 0 a 1. */
function noise(x: number, y: number, z: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const fade = (f: number) => f * f * (3 - 2 * f);
  const u = fade(x - X), v = fade(y - Y), w = fade(z - Z);
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const a = i & 1, b = (i >> 1) & 1, c = i >> 2;
    sum += lattice(X + a, Y + b, Z + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  }
  return sum;
}

function fbm(x: number, y: number, z: number, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z) * amp;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 5.3;
    z = z * 2.03 + 9.7;
    amp *= 0.5;
  }
  return sum / (1 - amp * 2);
}

type Dir = [number, number, number];
const dir = (x: number, y: number, z: number): Dir => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

/** Puntos repartidos parejo por toda la esfera. `jitter` los desordena. */
function spread(n: number, jitter = 0, seed = 1): Dir[] {
  const r = random(seed);
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const s = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const j = () => (r() - 0.5) * jitter;
    return dir(Math.cos(a) * s + j(), y + j(), Math.sin(a) * s + j());
  });
}

const angleTo = (x: number, y: number, z: number, d: Dir) => Math.acos(Math.min(1, Math.max(-1, x * d[0] + y * d[1] + z * d[2])));

/** Distancia al borde entre los dos puntos más cercanos: cerca de 0 está la grieta. */
function crack(x: number, y: number, z: number, points: Dir[]) {
  let a = -2;
  let b = -2;
  for (const p of points) {
    const d = x * p[0] + y * p[1] + z * p[2];
    if (d > a) {
      b = a;
      a = d;
    } else if (d > b) b = d;
  }
  return Math.acos(Math.min(1, b)) - Math.acos(Math.min(1, a));
}

/** Cada estilo prepara lo suyo una vez y devuelve cómo se pinta cada punto. */
export const BALL_PAINTS: Record<string, () => Shade> = {
  luna: () => {
    const r = random(41);
    const craters = spread(46, 0.5, 9).map((d) => {
      const size = 0.06 + r() ** 3 * 0.28;
      return { d, size, near: Math.cos(size * 1.3) };
    });
    return (x, y, z) => {
      let v = 0.62 + (fbm(x * 5, y * 5, z * 5) - 0.5) * 0.4;
      v -= step(0.5, 0.62, fbm(x * 1.5 + 4, y * 1.5, z * 1.5)) * 0.2; // mares
      for (const c of craters) {
        if (x * c.d[0] + y * c.d[1] + z * c.d[2] < c.near) continue;
        const k = angleTo(x, y, z, c.d) / c.size;
        v += k < 0.8 ? -0.12 : k < 1 ? -0.12 + step(0.8, 1, k) * 0.28 : 0.16 * (1 - step(1, 1.3, k));
      }
      return [v, v * 0.985, v * 0.95];
    };
  },
  tierra: () => {
    const [deep, shallow, grass, sand, ice, cloud] = ['#0b3f86', '#2b8fc4', '#3d8f3c', '#c2a35c', '#eef6fb', '#ffffff'].map(hex);
    return (x, y, z) => {
      const h = fbm(x * 1.7 + 3.1, y * 1.7 + 8, z * 1.7 + 1, 5);
      const land = step(0.505, 0.525, h);
      const dry = step(0.42, 0.6, fbm(x * 2.4, y * 2.4 + 5, z * 2.4)) * (1 - step(0.35, 0.75, Math.abs(y)));
      let c = mix(mix(deep, shallow, step(0.36, 0.51, h)), mix(grass, sand, dry), land);
      c = mix(c, ice, step(0.83, 0.88, Math.abs(y) + (h - 0.5) * 0.3));
      const w = fbm(x * 2, y * 3, z * 2 + 20);
      return mix(c, cloud, step(0.52, 0.68, fbm(x * 3 + w * 2, y * 5, z * 3 + w * 2)) * 0.85);
    };
  },
  gigante: () => {
    const bands = ['#e9d3b0', '#c98f5c', '#f3e6cd', '#a8623a', '#dfb98a', '#f0dcbb', '#b87747', '#e4c79c'].map(hex);
    const storm = dir(0.25, -0.32, 0.9);
    const red = hex('#b23a1e');
    return (x, y, z) => {
      const swirl = fbm(x * 3, y * 9, z * 3) - 0.5;
      const near = angleTo(x, (y - storm[1]) * 1.6 + storm[1], z, storm);
      const at = (y + swirl * 0.16 + Math.max(0, 0.4 - near) * 0.25 * Math.sign(y - storm[1]) + 1) * 3.99;
      const i = Math.max(0, Math.min(bands.length - 1, Math.floor(at)));
      const c = mix(bands[i], bands[Math.min(bands.length - 1, i + 1)], step(0.55, 1, at - i));
      const eye = 1 - step(0.2, 0.28, near + swirl * 0.1);
      return mix(c, mix(red, bands[2], 0.35 + 0.35 * Math.sin(near * 45)), eye);
    };
  },
  magma: () => {
    const cells = spread(42, 0.6, 5);
    const [rock, ash, hot, core] = ['#1b1413', '#3a2c29', '#ff4a0a', '#ffd35a'].map(hex);
    return (x, y, z, glow) => {
      const n = fbm(x * 4, y * 4, z * 4) - 0.5;
      const d = crack(x + n * 0.35, y + n * 0.35, z - n * 0.35, cells);
      const heat = 1 - step(0.015, 0.14, d);
      const c = mix(hot, core, step(0.55, 1, heat));
      glow.splice(0, 3, ...times(c, heat));
      return mix(mix(rock, ash, clamp(n * 2 + 0.5)), c, heat);
    };
  },
  hielo: () => {
    const big = spread(16, 0.7, 3);
    const small = spread(70, 0.6, 8);
    const [deep, pale, frost] = ['#5fb4e0', '#c4ebfa', '#ffffff'].map(hex);
    return (x, y, z) => {
      const n = fbm(x * 2.5, y * 2.5, z * 2.5 + 7);
      const cracks = Math.max(1 - step(0.004, 0.03, crack(x + n * 0.2, y, z + n * 0.2, big)), 0.5 * (1 - step(0.002, 0.025, crack(x, y + n * 0.15, z, small))));
      return mix(mix(deep, pale, step(0.28, 0.7, n)), frost, Math.max(cracks * 0.9, step(0.6, 0.8, n) * 0.6));
    };
  },
  marmol: () => {
    const [white, cloud, vein, gold] = ['#f6f4f0', '#dcdad8', '#6d7079', '#b99657'].map(hex);
    return (x, y, z) => {
      const n = fbm(x * 2, y * 2, z * 2, 5);
      const at = (k: number, o: number) => Math.abs(Math.sin((x * 0.8 + y * 1.3 + z * 0.5) * k + (n - 0.5) * 11 + o));
      const c = mix(mix(white, cloud, step(0.45, 0.75, n)), vein, (1 - step(0, 0.16, at(2.6, 0))) * 0.75);
      return mix(c, gold, (1 - step(0, 0.05, at(1.7, 2))) * 0.8);
    };
  },
  madera: () => {
    const [light, dark, line1] = ['#d79a5b', '#a8642f', '#6b3a18'].map(hex);
    return (x, y, z) => {
      const ring = Math.hypot(y + 0.35, z - 0.5) * 7 + fbm(x * 1.2, y * 2, z * 2) * 3;
      const f = ring - Math.floor(ring);
      const grain = noise(x * 5, y * 46, z * 46);
      const c = mix(mix(light, dark, f * f * 0.9), line1, step(0.86, 0.97, f) * (1 - step(0.98, 1, f)) * 0.7);
      return times(c, 0.88 + grain * 0.2);
    };
  },
  futbol: () => {
    // icosaedro truncado: 12 pentágonos y 20 hexágonos, cada cara con su distancia al centro
    const g = (1 + Math.sqrt(5)) / 2;
    const faces: { d: Dir; far: number; pent: boolean }[] = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      for (const v of [[0, a, b * g], [a, b * g, 0], [b * g, 0, a]]) faces.push({ d: dir(v[0], v[1], v[2]), far: 2.32744, pent: true });
      for (const v of [[a / g, 0, b * g], [0, b * g, a / g], [b * g, a / g, 0]]) faces.push({ d: dir(v[0], v[1], v[2]), far: 2.26728, pent: false });
      for (const c of [-1, 1]) faces.push({ d: dir(a, b, c), far: 2.26728, pent: false });
    }
    const [white, black, seam] = ['#f7f7f7', '#17181c', '#8f949e'].map(hex);
    return (x, y, z) => {
      let best = -9, next = -9, pent = 0;
      for (const f of faces) {
        const k = (x * f.d[0] + y * f.d[1] + z * f.d[2]) / f.far;
        if (k > best) {
          next = best;
          best = k;
          pent = f.pent ? 1 : 0;
        } else if (k > next) next = k;
      }
      return mix(pent ? black : white, seam, 1 - step(0.003, 0.009, best - next));
    };
  },
  basquet: () => {
    const [skin, dark, seam] = ['#e0701f', '#b34e10', '#1d1310'].map(hex);
    return (x, y, z) => {
      const pebble = noise(x * 34, y * 34, z * 34);
      const bow = Math.abs(x) - (0.42 + y * y * 0.42);
      const l = Math.max(line(y, 0.018), line(x, 0.018), line(bow, 0.02));
      return mix(mix(skin, dark, pebble * 0.55), seam, l);
    };
  },
  tenis: () => {
    const [felt, shade, seam] = ['#d4ea3a', '#a9c21f', '#f6f8ee'].map(hex);
    return (x, y, z) => {
      const fuzz = fbm(x * 26, y * 26, z * 26, 2);
      return mix(mix(shade, felt, 0.25 + fuzz), seam, line((x - 0.85 * (y * y - z * z)) / 1.5, 0.035, 0.02));
    };
  },
  bola8: () => {
    const [black, white] = ['#101114', '#f7f5ef'].map(hex);
    return (x, y) => {
      const disc = 1 - step(0.46, 0.475, Math.hypot(x, y));
      const loop = (cy: number, r: number) => line(Math.hypot(x, y - cy) - r, 0.032, 0.014);
      return mix(black, white, disc * (1 - Math.max(loop(0.115, 0.085), loop(-0.095, 0.112))));
    };
  },
  ojo: () => {
    const [white, vein, rim, outer, inner, pupil] = ['#f8f4ee', '#c8372f', '#123a3a', '#1f8f86', '#b7e07a', '#08090b'].map(hex);
    return (x, y, z) => {
      const a = Math.acos(Math.min(1, Math.max(-1, z)));
      const around = Math.atan2(y, x);
      if (a < 0.62) {
        const fibers = noise(Math.cos(around) * 14, Math.sin(around) * 14, a * 4);
        let c = mix(inner, outer, step(0.2, 0.5, a + (fibers - 0.5) * 0.22));
        c = mix(c, rim, step(0.5, 0.58, a));
        c = mix(pupil, c, step(0.22, 0.25, a));
        c = mix(c, white, 1 - step(0.06, 0.09, Math.hypot(x + 0.16, y - 0.2)));
        return mix(c, white, step(0.59, 0.62, a));
      }
      const wiggle = fbm(x * 3, y * 3, z * 3) * 1.6;
      const thread = 1 - step(0, 0.09, Math.abs(Math.sin(around * 6 + wiggle * 5)));
      return mix(white, vein, thread * step(0.75, 1.9, a) * 0.8);
    };
  },
  panda: () => {
    const [fur, black, shine] = ['#f5f3ee', '#1a1a1e', '#ffffff'].map(hex);
    return (x, y, z) => {
      const s = Math.abs(x); // la cara es simétrica
      const spot = (d: Dir, r: number) => 1 - step(r, r + 0.03, angleTo(s, y, z, d));
      // mancha del ojo: un óvalo inclinado
      const ex = s - 0.33, ey = y - 0.14;
      const patch = (1 - step(0.95, 1.1, Math.hypot((ex * 0.8 + ey * 0.6) / 0.15, (ey * 0.8 - ex * 0.6) / 0.21))) * step(0, 0.1, z);
      const nose = (1 - step(0.95, 1.15, Math.hypot(x / 0.1, (y + 0.14) / 0.065))) * step(0, 0.1, z);
      const mouth = line(Math.hypot(s - 0.07, y + 0.22) - 0.07, 0.012) * step(0.2, 0.22, -y) * step(0, 0.1, z);
      const c = mix(fur, black, Math.max(spot(dir(0.66, 0.72, 0.2), 0.34), patch, nose, mouth, step(0.72, 0.76, -y)));
      return mix(c, shine, (1 - step(0.04, 0.06, Math.hypot(s - 0.31, y - 0.17))) * step(0, 0.1, z));
    };
  },
  tigre: () => {
    const [fur, deep, belly, stripe] = ['#f59a2c', '#dd6f14', '#fff1dc', '#1c1311'].map(hex);
    return (x, y, z) => {
      const n = fbm(x * 2.4, y * 2.4, z * 2.4) - 0.5;
      const c = mix(mix(deep, fur, step(-0.6, 0.4, y + n)), belly, step(0.5, 0.72, -y + n * 0.5));
      const s = Math.sin(y * 13 + Math.abs(x) * 5 + n * 9);
      const thin = step(0.06, 0.3, Math.abs(x)) * 0.9 - 0.25; // se afinan en el medio
      return mix(c, stripe, step(1 - thin, 1.12 - thin, s));
    };
  },
  vaquita: () => {
    const dots: [Dir, number][] = [
      [dir(0.5, 0.72, 0.42), 0.2], [dir(0.82, 0.3, 0.3), 0.17], [dir(0.45, 0.78, -0.4), 0.2],
      [dir(0.85, 0.35, -0.42), 0.2], [dir(0.5, 0.1, 0.85), 0.16], [dir(0.4, 0.3, -0.9), 0.17],
    ];
    const [red, dark, black, white] = ['#e3261b', '#a9120d', '#151517', '#f6f4ee'].map(hex);
    return (x, y, z) => {
      const s = Math.abs(x);
      let k = Math.max(line(x, 0.018), step(0.42, 0.46, -y));
      for (const [d, r] of dots) k = Math.max(k, 1 - step(r, r + 0.025, angleTo(s, y, z, d)));
      const head = step(0.8, 0.82, z - y * 0.25);
      const eye = 1 - step(0.09, 0.11, angleTo(s, y, z, dir(0.33, 0, 0.93)));
      return mix(mix(mix(dark, red, step(-0.5, 0.5, y)), black, Math.max(k, head)), white, eye);
    };
  },
  dona: () => {
    const r = random(77);
    const colors = ['#ffffff', '#ffd23f', '#4bd5ff', '#7bea7b', '#ff5a5a', '#a66bff'].map(hex);
    const sprinkles = spread(150, 0.35, 12).filter((d) => d[1] > 0.02).map((d) => {
      const a = r() * Math.PI;
      const side = dir(-d[2], 0, d[0]);
      const up = [d[1] * side[2], d[2] * side[0] - d[0] * side[2], -d[1] * side[0]];
      return { d, t: side.map((v, i) => v * Math.cos(a) + up[i] * Math.sin(a)) as Dir, c: colors[Math.floor(r() * colors.length)] };
    });
    const [dough, crust, glaze, light] = ['#e2b06c', '#b97a38', '#ff7fb6', '#ffb3d4'].map(hex);
    return (x, y, z) => {
      const around = Math.atan2(z, x);
      const n = fbm(x * 4, y * 4, z * 4);
      const edge = -0.1 + 0.1 * Math.sin(around * 5) + 0.06 * Math.sin(around * 8 + 1);
      let c = mix(dough, crust, clamp(n * 0.9 - 0.1));
      c = mix(c, crust, 1 - step(0, 0.07, Math.abs(y - edge + 0.03)));
      c = mix(c, mix(glaze, light, step(0.5, 0.75, n)), step(edge, edge + 0.02, y));
      if (y > edge) {
        for (const s of sprinkles) {
          if (x * s.d[0] + y * s.d[1] + z * s.d[2] < 0.99) continue;
          const p = [x - s.d[0], y - s.d[1], z - s.d[2]];
          const along = Math.max(-0.06, Math.min(0.06, p[0] * s.t[0] + p[1] * s.t[1] + p[2] * s.t[2]));
          c = mix(c, s.c, 1 - step(0.02, 0.032, Math.hypot(p[0] - s.t[0] * along, p[1] - s.t[1] * along, p[2] - s.t[2] * along)));
        }
      }
      return c;
    };
  },
  frutilla: () => {
    const seeds = spread(130);
    const [red, deep, pit, seed, leaf, vein] = ['#e8202e', '#b30f22', '#8d0c1c', '#ffd77a', '#3fa63a', '#7fd160'].map(hex);
    return (x, y, z) => {
      const top = Math.acos(Math.min(1, Math.max(-1, y)));
      const petal = Math.abs(Math.cos(Math.atan2(z, x) * 3.5));
      const reach = 0.28 + petal ** 1.5 * 0.5;
      if (top < reach) return mix(leaf, vein, step(0.97, 1, petal) * 0.8 + step(reach - 0.05, reach, top) * 0.3);
      let c = mix(red, deep, step(0.2, 1, -y));
      for (const s of seeds) {
        if (x * s[0] + y * s[1] + z * s[2] < 0.99) continue;
        const h = Math.hypot(x - s[0], z - s[2]);
        const k = Math.hypot(h / 0.032, (y - s[1]) / 0.055);
        c = mix(mix(c, pit, (1 - step(1, 1.7, k)) * 0.7), seed, 1 - step(0.75, 1, k));
      }
      return c;
    };
  },
  caramelo: () => {
    const [red, white, blush] = ['#e21b3c', '#fffaf5', '#ffd9dd'].map(hex);
    return (x, y, z) => {
      // el remolino mira de frente
      const s = Math.sin(Math.atan2(y, x) * 6 + Math.acos(Math.min(1, Math.max(-1, z))) * 3.2);
      return mix(mix(white, blush, step(-1, 0, s) * 0.6), red, step(-0.05, 0.1, s));
    };
  },
  disco: () => {
    const [gap, silver] = ['#2c303b', '#dfe6f2'].map(hex);
    const tints = ['#ff9ad8', '#8fd4ff', '#ffe08a', '#b6a4ff'].map(hex);
    const ROWS = 18;
    return (x, y, z) => {
      const v = (Math.acos(Math.min(1, Math.max(-1, y))) / Math.PI) * ROWS;
      const row = Math.min(ROWS - 1, Math.floor(v));
      const count = Math.max(4, Math.round(2 * ROWS * Math.sin(((row + 0.5) / ROWS) * Math.PI)));
      const u = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) * count;
      const col = Math.floor(u) % count;
      const k = lattice(row, col, 3);
      const tile = times(k > 0.72 ? mix(silver, tints[Math.floor(k * 997) % tints.length], 0.75) : silver, 0.55 + lattice(col, row, 8) * 0.45);
      const border = Math.min(u - Math.floor(u), 1 - (u - Math.floor(u)), v - row, 1 - (v - row));
      return mix(gap, tile, step(0.04, 0.12, border));
    };
  },
};
