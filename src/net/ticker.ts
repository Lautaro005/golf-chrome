// Reloj que no se frena en pestañas en segundo plano.
/**
 * Llama a cb cada `ms`. En el navegador usa un Web Worker como reloj: los timers de una pestaña
 * en segundo plano se frenan a 1 por segundo (o menos), y si el anfitrión cambia de pestaña la
 * partida se congelaría para todos. Los mensajes de un worker no se frenan.
 */
export function startTicker(cb: () => void, ms: number): () => void {
  if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
    try {
      const src = `const id = setInterval(() => postMessage(0), ${ms}); onmessage = () => { clearInterval(id); close(); };`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(url);
      URL.revokeObjectURL(url);
      w.onmessage = () => cb();
      return () => {
        w.postMessage(0);
        w.terminate();
      };
    } catch {
      // CSP u otro bloqueo: seguimos con setInterval
    }
  }
  const id = setInterval(cb, ms);
  return () => clearInterval(id);
}
