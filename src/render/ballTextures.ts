// Texturas de los 10 estilos de pelota (equirectangulares 512×256) + miniaturas para la UI.

import * as THREE from 'three';
import { BALL_STYLES, getBallStyle } from '../game/balls';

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
    default:
      g.fillStyle = '#fff';
      g.fillRect(0, 0, W, H);
  }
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
  paint(style.id, g, e);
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

/** Miniatura circular (dataURL) para el selector de pelotas. */
export function ballThumb(id: string, size = 96): string {
  const key = `${id}:${size}`;
  const hit = thumbCache.get(key);
  if (hit) return hit;
  const src = document.createElement('canvas');
  src.width = W;
  src.height = H;
  paint(getBallStyle(id).id, src.getContext('2d')!, null);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.save();
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  g.clip();
  g.drawImage(src, W * 0.25, 0, W * 0.5, H, 0, 0, size, size);
  const shade = g.createRadialGradient(size * 0.36, size * 0.3, size * 0.05, size / 2, size / 2, size * 0.62);
  shade.addColorStop(0, 'rgba(255,255,255,0.55)');
  shade.addColorStop(0.35, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = shade;
  g.fillRect(0, 0, size, size);
  g.restore();
  const url = c.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}

export const ALL_BALL_IDS = BALL_STYLES.map((b) => b.id);
