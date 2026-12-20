// Texturas de los estilos de pelota (equirectangulares 512×256) + miniaturas para la UI.
// Algunos se dibujan en un canvas plano (`paint`); los que necesitan la forma de la esfera, punto
// por punto (`BALL_PAINTS`).

import * as THREE from 'three';
import { getBallStyle } from '../game/balls';
import { BALL_PAINTS, type RGB, type Shade } from './ballPaints';

const W = 512;
const H = 256;
const texCache = new Map<string, { map: THREE.Texture; emissive?: THREE.Texture }>();
const thumbCache = new Map<string, string>();

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function dimples(g: CanvasRenderingContext2D, color: string, alpha: number) {
  g.fillStyle = color;
  g.globalAlpha = alpha;
  for (let row = 0; row < 16; row++) {
    const y = (row + 0.5) * (H / 16);
    const lat = Math.abs(y / H - 0.5) * Math.PI;
    const count = Math.max(6, Math.round(32 * Math.cos(lat)));
    for (let i = 0; i < count; i++) {
      const x = ((i + (row % 2) * 0.5) * W) / count;
      g.beginPath();
      g.ellipse(x, y, (W / count) * 0.28, 4.5, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

let dimpleTex: THREE.DataTexture | null = null;
/** Relieve de los hoyuelos (mapa de normales), con la misma grilla que `dimples`. */
export function dimpleNormals(): THREE.DataTexture {
  if (dimpleTex) return dimpleTex;
  const w = 1024;
  const h = 512;
  const data = new Uint8Array(w * h * 4);
  const ROWS = 16;
  for (let y = 0; y < h; y++) {
    const row = Math.floor((y / h) * ROWS);
    const lat = Math.abs((row + 0.5) / ROWS - 0.5) * Math.PI;
    const count = Math.max(6, Math.round(32 * Math.cos(lat)));
    const dy = ((y / h) * ROWS - row - 0.5) * 2;
    for (let x = 0; x < w; x++) {
      const u = (x / w) * count - (row % 2) * 0.5;
      const dx = (u - Math.round(u)) * 2;
      const d = Math.hypot(dx, dy) / 0.84;
      const k = d < 1 ? Math.sin(d * Math.PI) * 0.6 : 0;
      const i = (y * w + x) * 4;
      // DataTexture: la primera fila es v = 0 (abajo); la grilla es simétrica
      data[i] = 128 + (d > 0 ? (dx / (d * 0.84)) * k * 127 : 0);
      data[i + 1] = 128 + (d > 0 ? (dy / (d * 0.84)) * k * 127 : 0);
      data[i + 2] = 255 * Math.sqrt(Math.max(0, 1 - k * k)) * 0.5 + 127;
      data[i + 3] = 255;
    }
  }
  dimpleTex = new THREE.DataTexture(data, w, h);
  dimpleTex.wrapS = THREE.RepeatWrapping;
  dimpleTex.magFilter = THREE.LinearFilter;
  dimpleTex.minFilter = THREE.LinearMipmapLinearFilter;
  dimpleTex.generateMipmaps = true;
  dimpleTex.anisotropy = 4;
  dimpleTex.needsUpdate = true;
  return dimpleTex;
}

function paint(id: string, g: CanvasRenderingContext2D, e: CanvasRenderingContext2D | null) {
  const r = rng(id.length * 97 + id.charCodeAt(0));
  switch (id) {
    case 'clasica': {
      g.fillStyle = '#f7f8fb';
      g.fillRect(0, 0, W, H);
      dimples(g, '#c9cfdb', 0.55);
      g.fillStyle = '#e33';
      g.font = 'bold 34px sans-serif';
      g.fillText('GC', W * 0.22, H * 0.56);
      break;
    }
    case 'cromo': {
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(0.5, '#c4ccd8');
      grd.addColorStop(1, '#f2f4f8');
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
      dimples(g, '#9aa4b4', 0.18);
      break;
    }
    case 'oro': {
      g.fillStyle = '#ffd36b';
      g.fillRect(0, 0, W, H);
      dimples(g, '#b8871d', 0.3);
      break;
    }
    case 'neon': {
      g.fillStyle = '#ff2fe6';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#40003a';
      for (let i = 0; i < 6; i++) g.fillRect((i * W) / 6, 0, 10, H);
      g.fillRect(0, H / 2 - 5, W, 10);
      if (e) {
        e.fillStyle = '#ff40ee';
        e.fillRect(0, 0, W, H);
        e.fillStyle = '#000';
        for (let i = 0; i < 6; i++) e.fillRect((i * W) / 6, 0, 10, H);
        e.fillRect(0, H / 2 - 5, W, 10);
      }
      break;
    }
    case 'fuego': {
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#ffe066');
      grd.addColorStop(0.45, '#ff7b1c');
      grd.addColorStop(1, '#c41212');
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) {
        const x = r() * W;
        g.fillStyle = `rgba(255,${200 + Math.floor(r() * 55)},80,0.65)`;
        g.beginPath();
        g.moveTo(x, H);
        g.quadraticCurveTo(x + 20 - r() * 40, H * (0.4 + r() * 0.3), x + 6, H * (0.15 + r() * 0.3));
        g.quadraticCurveTo(x + 18, H * 0.7, x + 30, H);
        g.fill();
      }
      if (e) {
        e.drawImage(g.canvas, 0, 0);
        e.globalCompositeOperation = 'multiply';
        e.fillStyle = '#888';
        e.fillRect(0, 0, W, H);
      }
      break;
    }
    case 'galaxia': {
      const grd = g.createLinearGradient(0, 0, W, H);
      grd.addColorStop(0, '#120634');
      grd.addColorStop(0.5, '#3a1580');
      grd.addColorStop(1, '#0b1f5c');
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 14; i++) {
        const x = r() * W;
        const y = r() * H;
        const rad = 30 + r() * 60;
        const n = g.createRadialGradient(x, y, 0, x, y, rad);
        n.addColorStop(0, `rgba(${150 + Math.floor(r() * 100)},80,255,0.45)`);
        n.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = n;
        g.fillRect(0, 0, W, H);
      }
      if (e) {
        e.fillStyle = '#000';
        e.fillRect(0, 0, W, H);
      }
      for (let i = 0; i < 260; i++) {
        const x = r() * W;
        const y = r() * H;
        const s = r() < 0.08 ? 2.2 : 1;
        g.fillStyle = '#fff';
        g.fillRect(x, y, s, s);
        if (e) {
          e.fillStyle = '#fff';
          e.fillRect(x, y, s, s);
        }
      }
      break;
    }
    case 'sandia': {
      g.fillStyle = '#5ccf5a';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#1f6b2a';
      for (let i = 0; i < 10; i++) {
        const x0 = (i * W) / 10;
        g.beginPath();
        g.moveTo(x0, 0);
        for (let y = 0; y <= H; y += 16) g.lineTo(x0 + Math.sin(y * 0.15 + i) * 8 + 10, y);
        for (let y = H; y >= 0; y -= 16) g.lineTo(x0 + Math.sin(y * 0.15 + i) * 8 + 26, y);
        g.closePath();
        g.fill();
      }
      break;
    }
    case 'playa': {
      const cols = ['#ff4b4b', '#ffffff', '#2f7bff', '#ffd23f', '#ffffff', '#34c46b'];
      cols.forEach((c, i) => {
        g.fillStyle = c;
        g.fillRect((i * W) / 6, 0, W / 6 + 1, H);
      });
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, W, 18);
      g.fillRect(0, H - 18, W, 18);
      break;
    }
    case 'arcoiris': {
      const cols = ['#ff4d4d', '#ff9f1c', '#ffe14d', '#4dd96b', '#4bd5ff', '#6a6aff', '#c45cff'];
      const n = cols.length * 2;
      for (let i = 0; i < n; i++) {
        g.fillStyle = cols[i % cols.length];
        g.fillRect((i * W) / n, 0, W / n + 1, H);
      }
      if (e) {
        e.fillStyle = '#222';
        e.fillRect(0, 0, W, H);
      }
      break;
    }
    case 'damero': {
      const nx = 12;
      const ny = 6;
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          g.fillStyle = (x + y) % 2 ? '#141414' : '#f5f5f5';
          g.fillRect((x * W) / nx, (y * H) / ny, W / nx + 1, H / ny + 1);
        }
      }
      break;
    }
    case 'circuito': {
      g.fillStyle = '#07231d';
      g.fillRect(0, 0, W, H);
      if (e) {
        e.fillStyle = '#000';
        e.fillRect(0, 0, W, H);
      }
      const STEP = 16;
      const both = (color: string, draw: (c: CanvasRenderingContext2D) => void) => {
        for (const c of e ? [g, e] : [g]) {
          c.strokeStyle = c.fillStyle = color;
          // repetido a los costados para que no se corte en la costura
          for (const dx of [-W, 0, W]) {
            c.save();
            c.translate(dx, 0);
            draw(c);
            c.restore();
          }
        }
      };
      for (let i = 0; i < 46; i++) {
        let x = Math.floor(r() * (W / STEP)) * STEP;
        let y = STEP + Math.floor(r() * (H / STEP - 1)) * STEP;
        const path: [number, number][] = [[x, y]];
        let way = Math.floor(r() * 4) * 2;
        for (let n = 2 + Math.floor(r() * 4); n > 0; n--) {
          const len = (1 + Math.floor(r() * 4)) * STEP;
          x += Math.round(Math.cos((way * Math.PI) / 4)) * len;
          y = Math.max(STEP, Math.min(H - STEP, y + Math.round(Math.sin((way * Math.PI) / 4)) * len));
          path.push([x, y]);
          way += r() < 0.5 ? 1 : -1;
        }
        both(i % 5 ? '#2dffb0' : '#ffd23f', (c) => {
          c.lineWidth = 3;
          c.lineJoin = 'round';
          c.beginPath();
          path.forEach(([px, py], k) => (k ? c.lineTo(px, py) : c.moveTo(px, py)));
          c.stroke();
          for (const [px, py] of [path[0], path[path.length - 1]]) {
            c.beginPath();
            c.arc(px, py, 5.5, 0, Math.PI * 2);
            c.fill();
          }
        });
      }
      break;
    }
    default:
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
  }
}

/** Pinta un estilo punto por punto en la textura (y en la del brillo, si tiene). */
function paintSphere(shade: Shade, g: CanvasRenderingContext2D, e: CanvasRenderingContext2D | null) {
  const map = g.createImageData(W, H);
  const glows = e?.createImageData(W, H);
  const glow: RGB = [0, 0, 0];
  for (let py = 0; py < H; py++) {
    const lat = ((py + 0.5) / H) * Math.PI;
    const ring = Math.sin(lat);
    for (let px = 0; px < W; px++) {
      const lon = ((px + 0.5) / W - 0.5) * Math.PI * 2;
      const c = shade(Math.sin(lon) * ring, Math.cos(lat), Math.cos(lon) * ring, glow);
      const i = (py * W + px) * 4;
      for (let k = 0; k < 3; k++) {
        map.data[i + k] = c[k] * 255;
        if (glows) glows.data[i + k] = glow[k] * 255;
      }
      map.data[i + 3] = 255;
      if (glows) glows.data[i + 3] = 255;
    }
  }
  g.putImageData(map, 0, 0);
  if (glows) e!.putImageData(glows, 0, 0);
}

export function ballTextures(id: string): { map: THREE.Texture; emissive?: THREE.Texture } {
  const hit = texCache.get(id);
  if (hit) return hit;
  const style = getBallStyle(id);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  let ec: HTMLCanvasElement | null = null;
  let e: CanvasRenderingContext2D | null = null;
  if (style.emissive > 0) {
    ec = document.createElement('canvas');
    ec.width = W;
    ec.height = H;
    e = ec.getContext('2d')!;
  }
  const shade = BALL_PAINTS[style.id]?.();
  if (shade) paintSphere(shade, g, e);
  else paint(style.id, g, e);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  let emissive: THREE.Texture | undefined;
  if (ec) {
    // estilos con brillo sin mapa propio: usar la textura base
    const blank = e!.getImageData(0, 0, 1, 1).data[3] === 0;
    emissive = new THREE.CanvasTexture(blank ? c : ec);
    emissive.colorSpace = THREE.SRGBColorSpace;
  }
  const res = { map, emissive };
  texCache.set(id, res);
  return res;
}

/** Color de un estilo en cada punto de la esfera, para las miniaturas. */
function shadeOf(id: string): Shade {
  const direct = BALL_PAINTS[id]?.();
  if (direct) return direct;
  const src = document.createElement('canvas');
  src.width = W;
  src.height = H;
  const g = src.getContext('2d', { willReadFrequently: true })!;
  paint(id, g, null);
  const { data } = g.getImageData(0, 0, W, H);
  return (x, y, z) => {
    const px = Math.min(W - 1, Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 0.5) * W));
    const py = Math.min(H - 1, Math.floor((Math.acos(Math.min(1, Math.max(-1, y))) / Math.PI) * H));
    const i = (py * W + px) * 4;
    return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
  };
}

/** Desde dónde se mira la pelota de la miniatura: un poco de arriba. */
const TILT = 0.3;

/** Miniatura redonda (dataURL) para el selector de pelotas: la esfera vista de frente. */
export function ballThumb(id: string, size = 96): string {
  const key = `${id}:${size}`;
  const hit = thumbCache.get(key);
  if (hit) return hit;
  const shade = shadeOf(getBallStyle(id).id);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const R = size / 2 - 1;
  const glow: RGB = [0, 0, 0];
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sx = (px + 0.5 - size / 2) / R;
      const sy = (size / 2 - py - 0.5) / R;
      const out = Math.hypot(sx, sy);
      const cover = Math.min(1, Math.max(0, (1 - out) * R + 0.5)); // borde suavizado
      if (!cover) continue;
      const k = out > 1 ? 1 / out : 1;
      const sz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
      const rgb = shade(sx * k, sy * k * Math.cos(TILT) + sz * Math.sin(TILT), sz * Math.cos(TILT) - sy * k * Math.sin(TILT), glow);
      const i = (py * size + px) * 4;
      for (let n = 0; n < 3; n++) img.data[i + n] = rgb[n] * 255;
      img.data[i + 3] = cover * 255;
    }
  }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const shadeG = g.createRadialGradient(size * 0.36, size * 0.3, size * 0.05, size / 2, size / 2, size * 0.62);
  shadeG.addColorStop(0, 'rgba(255,255,255,0.5)');
  shadeG.addColorStop(0.35, 'rgba(255,255,255,0)');
  shadeG.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = shadeG;
  g.fillRect(0, 0, size, size);
  const url = c.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}
