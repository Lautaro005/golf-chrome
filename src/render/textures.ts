// Texturas procedurales (canvas) → sin assets externos. Se dibujan en escala de grises
// claros para que el color del material las tiña.

import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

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
