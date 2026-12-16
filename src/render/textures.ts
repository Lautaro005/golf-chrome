// Texturas procedurales (canvas) → sin assets externos. Se dibujan en escala de grises
// claros para que el color del material las tiña.

import * as THREE from 'three';
import type { TexKind } from './theme';

const cache = new Map<string, THREE.Texture>();

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size: number, draw: (g: CanvasRenderingContext2D, size: number) => void, key: string, repeat = true): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

export function surfaceTexture(kind: TexKind): THREE.Texture | null {
  switch (kind) {
    case 'grass':
    case 'tee':
      return canvas(128, (g, s) => {
        g.fillStyle = '#f2f2f2';
        g.fillRect(0, 0, s, s);
        const r = rng(kind === 'tee' ? 7 : 3);
        for (let i = 0; i < 900; i++) {
          const x = r() * s;
          const y = r() * s;
          const l = 2 + r() * 5;
          const v = 200 + Math.floor(r() * 55);
          g.strokeStyle = `rgb(${v},${v},${v})`;
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (r() - 0.5) * 2, y - l);
          g.stroke();
        }
        if (kind === 'tee') {
          g.strokeStyle = 'rgba(255,255,255,0.55)';
          g.lineWidth = 4;
          g.strokeRect(2, 2, s - 4, s - 4);
        }
      }, 'tex-' + kind);
    case 'sand':
      return canvas(128, (g, s) => {
        g.fillStyle = '#f4f4f4';
        g.fillRect(0, 0, s, s);
        const r = rng(11);
        for (let i = 0; i < 2600; i++) {
          const v = 190 + Math.floor(r() * 65);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(r() * s, r() * s, 1 + r() * 1.5, 1 + r() * 1.5);
        }
      }, 'tex-sand');
    case 'ice':
      return canvas(128, (g, s) => {
        g.fillStyle = '#f7fbff';
        g.fillRect(0, 0, s, s);
        const r = rng(5);
        g.strokeStyle = 'rgba(255,255,255,0.9)';
        for (let i = 0; i < 18; i++) {
          g.lineWidth = 1 + r() * 2;
          const x = r() * s;
          const y = r() * s;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 20 + r() * 40, y + 20 + r() * 40);
          g.stroke();
        }
        g.strokeStyle = 'rgba(200,220,235,0.5)';
        g.lineWidth = 2;
        g.strokeRect(1, 1, s - 2, s - 2);
      }, 'tex-ice');
    case 'hedge':
      return canvas(128, (g, s) => {
        g.fillStyle = '#d8d8d8';
        g.fillRect(0, 0, s, s);
        const r = rng(17);
        for (let i = 0; i < 260; i++) {
          const v = 170 + Math.floor(r() * 85);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.beginPath();
          g.ellipse(r() * s, r() * s, 3 + r() * 6, 2 + r() * 4, r() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
      }, 'tex-hedge');
    case 'panel':
      return canvas(128, (g, s) => {
        g.fillStyle = '#e9ecf5';
        g.fillRect(0, 0, s, s);
        const grd = g.createLinearGradient(0, 0, s, s);
        grd.addColorStop(0, 'rgba(255,255,255,0.25)');
        grd.addColorStop(1, 'rgba(0,0,0,0.12)');
        g.fillStyle = grd;
        g.fillRect(0, 0, s, s);
        g.strokeStyle = '#9aa3c0';
        g.lineWidth = 6;
        g.strokeRect(0, 0, s, s);
        g.fillStyle = '#b5bdd6';
        for (const [x, y] of [[10, 10], [s - 10, 10], [10, s - 10], [s - 10, s - 10]]) {
          g.beginPath();
          g.arc(x, y, 3, 0, Math.PI * 2);
          g.fill();
        }
      }, 'tex-panel');
    case 'metal':
      return canvas(128, (g, s) => {
        g.fillStyle = '#dfe3ee';
        g.fillRect(0, 0, s, s);
        const r = rng(23);
        for (let i = 0; i < 140; i++) {
          const v = 200 + Math.floor(r() * 50);
          g.strokeStyle = `rgba(${v},${v},${v},0.8)`;
          g.beginPath();
          const y = r() * s;
          g.moveTo(0, y);
          g.lineTo(s, y + (r() - 0.5) * 3);
          g.stroke();
        }
      }, 'tex-metal');
    case 'gel':
      return canvas(128, (g, s) => {
        g.fillStyle = '#e6e6e6';
        g.fillRect(0, 0, s, s);
        g.strokeStyle = 'rgba(255,255,255,0.8)';
        g.lineWidth = 2;
        const R = 12;
        for (let y = -R; y < s + R; y += R * 1.5) {
          for (let x = -R; x < s + R; x += R * Math.sqrt(3)) {
            const ox = (Math.round(y / (R * 1.5)) % 2) * (R * Math.sqrt(3)) / 2;
            g.beginPath();
            for (let k = 0; k < 6; k++) {
              const a = (Math.PI / 3) * k + Math.PI / 6;
              const px = x + ox + Math.cos(a) * R * 0.9;
              const py = y + Math.sin(a) * R * 0.9;
              if (k) g.lineTo(px, py);
              else g.moveTo(px, py);
            }
            g.closePath();
            g.stroke();
          }
        }
      }, 'tex-gel');
    default:
      return null;
  }
}

/** Mapa emisivo para paneles / paredes del tema espacial (bordes que brillan). */
export function glowEdgesTexture(): THREE.Texture {
  return canvas(128, (g, s) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.strokeRect(3, 3, s - 6, s - 6);
  }, 'tex-glow-edges');
}

/** Franja horizontal brillante (laterales en el tema espacial). */
export function glowStripeTexture(): THREE.Texture {
  return canvas(64, (g, s) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff';
    g.fillRect(0, s * 0.82, s, s * 0.06);
  }, 'tex-glow-stripe');
}

export function chevronTexture(): THREE.Texture {
  return canvas(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 2; i++) {
      const y = s * 0.15 + i * s * 0.38;
      g.beginPath();
      g.moveTo(s * 0.12, y + s * 0.3);
      g.lineTo(s * 0.5, y);
      g.lineTo(s * 0.88, y + s * 0.3);
      g.lineTo(s * 0.88, y + s * 0.44);
      g.lineTo(s * 0.5, y + s * 0.14);
      g.lineTo(s * 0.12, y + s * 0.44);
      g.closePath();
      g.fill();
    }
  }, 'tex-chevron', true);
}

export function ringTexture(): THREE.Texture {
  return canvas(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    const c = s / 2;
    for (const [r, w, a] of [[0.44, 0.08, 1], [0.3, 0.06, 0.8], [0.16, 0.16, 0.9]] as const) {
      g.strokeStyle = `rgba(255,255,255,${a})`;
      g.lineWidth = s * w;
      g.beginPath();
      g.arc(c, c, s * r, 0, Math.PI * 2);
      g.stroke();
    }
  }, 'tex-ring', false);
}

export function swirlTexture(): THREE.Texture {
  return canvas(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    const c = s / 2;
    for (let arm = 0; arm < 4; arm++) {
      for (let i = 0; i < 90; i++) {
        const t = i / 90;
        const a = arm * (Math.PI / 2) + t * Math.PI * 2.2;
        const r = t * c * 0.95;
        g.fillStyle = `rgba(255,255,255,${(1 - t) * 0.85})`;
        g.beginPath();
        g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 2 + t * 9, 0, Math.PI * 2);
        g.fill();
      }
    }
    const grd = g.createRadialGradient(c, c, 0, c, c, c * 0.35);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  }, 'tex-swirl', false);
}

/** Flechas para zonas de fuerza (se desplazan con offset en el tiempo). */
export function arrowsTexture(): THREE.Texture {
  return canvas(64, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.15);
    g.lineTo(s * 0.8, s * 0.5);
    g.lineTo(s * 0.62, s * 0.5);
    g.lineTo(s * 0.62, s * 0.85);
    g.lineTo(s * 0.38, s * 0.85);
    g.lineTo(s * 0.38, s * 0.5);
    g.lineTo(s * 0.2, s * 0.5);
    g.closePath();
    g.fill();
  }, 'tex-arrows', true);
}

export function waterTexture(): THREE.Texture {
  return canvas(128, (g, s) => {
    g.fillStyle = '#cfcfcf';
    g.fillRect(0, 0, s, s);
    const r = rng(41);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.3 + r() * 0.5})`;
      g.lineWidth = 1 + r() * 2;
      const x = r() * s;
      const y = r() * s;
      g.beginPath();
      g.arc(x, y, 6 + r() * 16, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
  }, 'tex-water');
}

export function stripesTexture(a: string, b: string, n = 8): THREE.Texture {
  return canvas(128, (g, s) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? b : a;
      g.fillRect(0, (i * s) / n, s, s / n + 1);
    }
  }, `tex-stripes-${a}-${b}-${n}`);
}

export function hazardTexture(): THREE.Texture {
  return canvas(128, (g, s) => {
    g.fillStyle = '#ffcc00';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#1b1b1b';
    for (let i = -s; i < s * 2; i += 32) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 16, 0);
      g.lineTo(i + 16 - s, s);
      g.lineTo(i - s, s);
      g.closePath();
      g.fill();
    }
  }, 'tex-hazard');
}

export function plankTexture(): THREE.Texture {
  return canvas(128, (g, s) => {
    g.fillStyle = '#e9d2b0';
    g.fillRect(0, 0, s, s);
    const r = rng(9);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgba(120,70,30,${0.08 + r() * 0.1})`;
      g.fillRect(0, (i * s) / 4, s, s / 4 - 3);
      g.fillStyle = 'rgba(90,50,20,0.6)';
      g.fillRect(0, ((i + 1) * s) / 4 - 3, s, 3);
    }
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(110,60,25,${0.15 + r() * 0.2})`;
      g.beginPath();
      const y = r() * s;
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + 3, s * 0.6, y - 3, s, y);
      g.stroke();
    }
  }, 'tex-plank');
}

// ------------------------------------------------------------------ texturas "realistas" (con relieve)
// Se dibujan una vez (512 px), sin costuras, con un mapa de alturas del que sale el mapa de normales.
// Se aplican con UV de mundo (como las texturas reales de assets.ts) vía `SurfaceLook.proc`.

export type ProcTex = 'turf' | 'snow' | 'iceSheet';

const procCache = new Map<ProcTex, { map: THREE.Texture; normalMap: THREE.Texture }>();

/** Dibuja `fn` en (x, y) y en las copias desplazadas que hagan falta para que la textura no tenga costuras. */
function wrapped(s: number, x: number, y: number, margin: number, fn: (x: number, y: number) => void) {
  for (const ox of [-s, 0, s]) {
    if (x + ox < -margin || x + ox > s + margin) continue;
    for (const oy of [-s, 0, s]) {
      if (y + oy < -margin || y + oy > s + margin) continue;
      fn(x + ox, y + oy);
    }
  }
}

function heightToNormal(h: CanvasRenderingContext2D, s: number, strength: number): HTMLCanvasElement {
  const src = h.getImageData(0, 0, s, s).data;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const out = g.createImageData(s, s);
  const at = (x: number, y: number) => src[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * s + x) * 4;
      out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return c;
}

function makeTex(c: HTMLCanvasElement, color: boolean): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

function softBlob(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const grd = g.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, color);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

export function proceduralPair(kind: ProcTex): { map: THREE.Texture; normalMap: THREE.Texture } {
  const hit = procCache.get(kind);
  if (hit) return hit;
  const S = 512;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    return { c, g: c.getContext('2d', { willReadFrequently: true })! };
  };
  const color = mk();
  const height = mk();
  const r = rng(kind === 'turf' ? 41 : kind === 'snow' ? 43 : 47);
  let strength = 2;

  if (kind === 'turf') {
    // pasto corto de cancha: miles de hojitas en tonos distintos + manchas suaves (riego, pisadas)
    color.g.fillStyle = '#d9d9d2';
    color.g.fillRect(0, 0, S, S);
    height.g.fillStyle = '#5a5a5a';
    height.g.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      const x = r() * S, y = r() * S, rad = 40 + r() * 90;
      const light = r() < 0.5;
      wrapped(S, x, y, rad, (px, py) => softBlob(color.g, px, py, rad, light ? 'rgba(255,255,240,0.16)' : 'rgba(60,70,40,0.12)'));
    }
    for (let i = 0; i < 16000; i++) {
      const x = r() * S, y = r() * S;
      const len = 3 + r() * 7;
      const ang = -Math.PI / 2 + (r() - 0.5) * 1.3;
      const ex = Math.cos(ang) * len, ey = Math.sin(ang) * len;
      const v = r();
      // algunas hojitas más secas (amarillentas) y otras más oscuras
      const dry = r() < 0.12;
      const cr = Math.round(150 + v * 105 + (dry ? 25 : 0));
      const cg = Math.round(150 + v * 100 + (dry ? 12 : 0));
      const cb = Math.round(130 + v * 90 - (dry ? 30 : 0));
      const hv = Math.round(60 + v * 195);
      wrapped(S, x, y, 12, (px, py) => {
        color.g.strokeStyle = `rgb(${Math.min(255, cr)},${Math.min(255, cg)},${Math.max(0, cb)})`;
        color.g.lineWidth = 1 + r() * 0.8;
        color.g.beginPath();
        color.g.moveTo(px, py);
        color.g.lineTo(px + ex, py + ey);
        color.g.stroke();
        height.g.strokeStyle = `rgb(${hv},${hv},${hv})`;
        height.g.lineWidth = 1.2;
        height.g.beginPath();
        height.g.moveTo(px, py);
        height.g.lineTo(px + ex, py + ey);
        height.g.stroke();
      });
    }
    strength = 2.4;
  } else if (kind === 'snow') {
    // nieve: ondas de viento suaves, granitos y destellos
    color.g.fillStyle = '#f4f6fa';
    color.g.fillRect(0, 0, S, S);
    height.g.fillStyle = '#808080';
    height.g.fillRect(0, 0, S, S);
    for (let i = 0; i < 70; i++) {
      const x = r() * S, y = r() * S, rad = 30 + r() * 70;
      const up = r() < 0.5;
      wrapped(S, x, y, rad, (px, py) => softBlob(height.g, px, py, rad, up ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.3)'));
    }
    // ondas alargadas (viento)
    for (let i = 0; i < 40; i++) {
      const y0 = r() * S, x0 = r() * S, w = 60 + r() * 140;
      wrapped(S, x0, y0, w, (px, py) => {
        height.g.save();
        height.g.translate(px, py);
        height.g.rotate(-0.25 + r() * 0.1);
        height.g.scale(1, 0.18);
        softBlob(height.g, 0, 0, w, 'rgba(255,255,255,0.22)');
        height.g.restore();
      });
    }
    for (let i = 0; i < 9000; i++) {
      const v = Math.round(110 + r() * 145);
      height.g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      height.g.fillRect(r() * S, r() * S, 1.5, 1.5);
    }
    // el color sale del relieve: los valles quedan apenas celestes
    const hd = height.g.getImageData(0, 0, S, S).data;
    const cd = color.g.getImageData(0, 0, S, S);
    for (let i = 0; i < S * S; i++) {
      const hv = hd[i * 4] / 255;
      const shade = 0.86 + hv * 0.14;
      cd.data[i * 4] = 236 * shade;
      cd.data[i * 4 + 1] = 242 * shade;
      cd.data[i * 4 + 2] = 255 * Math.min(1, shade + 0.04);
    }
    color.g.putImageData(cd, 0, 0);
    for (let i = 0; i < 500; i++) {
      color.g.fillStyle = `rgba(255,255,255,${0.6 + r() * 0.4})`;
      color.g.fillRect(r() * S, r() * S, 1 + r(), 1 + r());
    }
    strength = 3.2;
  } else {
    // hielo: lámina con grietas finas, burbujas y vetas
    color.g.fillStyle = '#e9f5fc';
    color.g.fillRect(0, 0, S, S);
    height.g.fillStyle = '#b0b0b0';
    height.g.fillRect(0, 0, S, S);
    for (let i = 0; i < 18; i++) {
      const x = r() * S, y = r() * S, rad = 50 + r() * 110;
      wrapped(S, x, y, rad, (px, py) => softBlob(color.g, px, py, rad, r() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(150,190,215,0.18)'));
    }
    const crack = (x: number, y: number, ang: number, len: number, depth: number) => {
      let px = x, py = y;
      for (let k = 0; k < len; k++) {
        ang += (r() - 0.5) * 0.7;
        const nx = px + Math.cos(ang) * 6, ny = py + Math.sin(ang) * 6;
        const ax = px, ay = py;
        wrapped(S, ax, ay, 10, (qx, qy) => {
          color.g.strokeStyle = 'rgba(255,255,255,0.85)';
          color.g.lineWidth = 1;
          color.g.beginPath();
          color.g.moveTo(qx, qy);
          color.g.lineTo(qx + (nx - ax), qy + (ny - ay));
          color.g.stroke();
          height.g.strokeStyle = 'rgba(20,20,20,0.9)';
          height.g.lineWidth = 1.2;
          height.g.beginPath();
          height.g.moveTo(qx, qy);
          height.g.lineTo(qx + (nx - ax), qy + (ny - ay));
          height.g.stroke();
        });
        px = nx;
        py = ny;
        if (depth < 2 && r() < 0.12) crack(px, py, ang + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), len * 0.4, depth + 1);
      }
    };
    for (let i = 0; i < 9; i++) crack(r() * S, r() * S, r() * Math.PI * 2, 14 + r() * 20, 0);
    for (let i = 0; i < 140; i++) {
      const x = r() * S, y = r() * S, rad = 1 + r() * 2.5;
      color.g.fillStyle = 'rgba(255,255,255,0.7)';
      color.g.beginPath();
      color.g.arc(x, y, rad, 0, Math.PI * 2);
      color.g.fill();
    }
    strength = 1.6;
  }

  const normal = heightToNormal(height.g, S, strength);
  const pair = { map: makeTex(color.c, true), normalMap: makeTex(normal, false) };
  procCache.set(kind, pair);
  return pair;
}
