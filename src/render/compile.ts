// Compilar un shader frena todo mientras dura. Acá se compilan por adelantado los de una escena
// escondida, en segundo plano, para que mostrarla después no tenga tirón.

import * as THREE from 'three';
import type { Quality } from './quality';

/** El shader depende de a dónde se dibuja: con posprocesado es una textura, sin él la pantalla. */
const offscreen = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });

/**
 * Compila lo de `group`, y lo que no es de ningún escenario (pelotas, partículas), tal como se va
 * a dibujar cuando `group` se muestre en lugar de sus hermanos con el nivel `q`. Se resuelve cuando
 * terminó; mientras tanto se sigue dibujando normalmente.
 */
export function compileAhead(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, group: THREE.Object3D, q: Quality): Promise<unknown> {
  const { enabled } = gl.shadowMap;
  const tone = gl.toneMapping;
  const target = gl.getRenderTarget();
  const before = group.parent!.children.map((o) => [o, o.visible] as const);
  // `compile` toma las luces de lo visible en la escena y los materiales de `only`
  const only = new THREE.Object3D();
  const shared = (o: THREE.Object3D, cb: (o: THREE.Object3D) => void) => {
    if (o.userData.slot && o !== group.parent) return;
    cb(o);
    for (const child of o.children) shared(child, cb);
  };
  only.traverse = (cb) => {
    group.traverse(cb);
    shared(scene, cb);
  };
  try {
    for (const [o] of before) if (o.userData.slot) o.visible = o === group;
    gl.shadowMap.enabled = q.shadowMap > 0;
    gl.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    gl.setRenderTarget(q.post ? offscreen : null);
    return gl.compileAsync(only, camera, scene);
  } finally {
    for (const [o, visible] of before) o.visible = visible;
    gl.shadowMap.enabled = enabled;
    gl.toneMapping = tone;
    gl.setRenderTarget(target);
  }
}
