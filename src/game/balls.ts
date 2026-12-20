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
  { id: 'luna', name: 'Luna', color: '#b9b7b0', metalness: 0.0, roughness: 0.75, emissive: 0 },
  { id: 'tierra', name: 'Tierra', color: '#2b8fc4', metalness: 0.0, roughness: 0.4, emissive: 0 },
  { id: 'gigante', name: 'Gigante gaseoso', color: '#d9a56f', metalness: 0.0, roughness: 0.5, emissive: 0 },
  { id: 'magma', name: 'Magma', color: '#ff5a1a', metalness: 0.0, roughness: 0.7, emissive: 1.1 },
  { id: 'hielo', name: 'Hielo', color: '#9fdcf5', metalness: 0.05, roughness: 0.08, emissive: 0 },
  { id: 'marmol', name: 'Mármol', color: '#e9e6e1', metalness: 0.0, roughness: 0.15, emissive: 0 },
  { id: 'madera', name: 'Madera', color: '#c07f45', metalness: 0.0, roughness: 0.55, emissive: 0 },
  { id: 'futbol', name: 'Fútbol', color: '#f2f2f2', metalness: 0.0, roughness: 0.4, emissive: 0 },
  { id: 'basquet', name: 'Básquet', color: '#e0701f', metalness: 0.0, roughness: 0.7, emissive: 0 },
  { id: 'tenis', name: 'Tenis', color: '#d4ea3a', metalness: 0.0, roughness: 0.9, emissive: 0 },
  { id: 'bola8', name: 'Bola 8', color: '#3a3d46', metalness: 0.0, roughness: 0.1, emissive: 0 },
  { id: 'ojo', name: 'Ojo', color: '#4fb8a6', metalness: 0.0, roughness: 0.12, emissive: 0 },
  { id: 'panda', name: 'Panda', color: '#e9e7e2', metalness: 0.0, roughness: 0.6, emissive: 0 },
  { id: 'tigre', name: 'Tigre', color: '#f59a2c', metalness: 0.0, roughness: 0.6, emissive: 0 },
  { id: 'vaquita', name: 'Vaquita de San Antonio', color: '#e3261b', metalness: 0.0, roughness: 0.2, emissive: 0 },
  { id: 'dona', name: 'Dona', color: '#ff7fb6', metalness: 0.0, roughness: 0.3, emissive: 0 },
  { id: 'frutilla', name: 'Frutilla', color: '#e8202e', metalness: 0.0, roughness: 0.35, emissive: 0 },
  { id: 'caramelo', name: 'Caramelo', color: '#ff4d68', metalness: 0.0, roughness: 0.15, emissive: 0 },
  { id: 'circuito', name: 'Circuito', color: '#2dffb0', metalness: 0.2, roughness: 0.4, emissive: 0.9 },
  { id: 'disco', name: 'Bola de espejos', color: '#cfd9ea', metalness: 0.95, roughness: 0.12, emissive: 0 },
];

export const DEFAULT_BALL = 'clasica';

export function getBallStyle(id: string): BallStyle {
  return BALL_STYLES.find((b) => b.id === id) ?? BALL_STYLES[0];
}

export function isBallStyle(id: unknown): id is string {
  return typeof id === 'string' && BALL_STYLES.some((b) => b.id === id);
}
