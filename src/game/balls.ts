// Catálogo de estilos de pelota (datos). El pintado de texturas vive en src/render/ballTextures.ts.

export interface BallStyle {
  id: string;
  name: string;
  /** Color dominante (UI, estela). */
  color: string;
  metalness: number;
  roughness: number;
  /** Intensidad emisiva (0 = sin brillo propio). */
  emissive: number;
}

export const BALL_STYLES: BallStyle[] = [
  { id: 'clasica', name: 'Clásica', color: '#f4f6fb', metalness: 0.0, roughness: 0.35, emissive: 0 },
  { id: 'cromo', name: 'Cromo', color: '#cfd8e6', metalness: 1.0, roughness: 0.08, emissive: 0 },
  { id: 'oro', name: 'Oro 24k', color: '#ffc94a', metalness: 1.0, roughness: 0.22, emissive: 0 },
  { id: 'neon', name: 'Neón', color: '#ff3df0', metalness: 0.1, roughness: 0.3, emissive: 0.9 },
  { id: 'fuego', name: 'Fuego', color: '#ff6a1f', metalness: 0.0, roughness: 0.5, emissive: 0.55 },
  { id: 'galaxia', name: 'Galaxia', color: '#7b5cff', metalness: 0.2, roughness: 0.4, emissive: 0.35 },
  { id: 'sandia', name: 'Sandía', color: '#38b34a', metalness: 0.0, roughness: 0.45, emissive: 0 },
  { id: 'playa', name: 'Playera', color: '#ff4b4b', metalness: 0.0, roughness: 0.4, emissive: 0 },
  { id: 'arcoiris', name: 'Arcoíris', color: '#4bd5ff', metalness: 0.0, roughness: 0.35, emissive: 0.15 },
  { id: 'damero', name: 'Damero', color: '#222222', metalness: 0.1, roughness: 0.3, emissive: 0 },
];

export const DEFAULT_BALL = 'clasica';

export function getBallStyle(id: string): BallStyle {
  return BALL_STYLES.find((b) => b.id === id) ?? BALL_STYLES[0];
}

export function isBallStyle(id: unknown): id is string {
  return typeof id === 'string' && BALL_STYLES.some((b) => b.id === id);
}
