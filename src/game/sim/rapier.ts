import RAPIER from '@dimforge/rapier3d-compat';

export type Rapier = typeof RAPIER;

let loading: Promise<Rapier> | null = null;

/** Inicializa el WASM de Rapier una sola vez (funciona en navegador y en Node). */
export function loadRapier(): Promise<Rapier> {
  if (!loading) {
    loading = RAPIER.init().then(() => RAPIER);
  }
  return loading;
}
