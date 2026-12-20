// Pantalla de carga. El dibujo está en index.html (se ve antes de que baje el juego); acá se le
// avisa cuánto falta. Es DOM directo, sin React: mientras se arman los fondos el hilo principal
// está ocupado y las animaciones tienen que seguir solas (sólo transform y opacity).

import { t } from '../i18n';
import { useApp } from '../state/store';

const TIPS: [string, string][] = [
  ['Mantené Espacio y regulá la fuerza con W y S.', 'Hold Space and set the power with W and S.'],
  ['Con F ves todo el hoyo desde arriba.', 'Press F to see the whole hole from above.'],
  ['Caer al agua no suma golpe: volvés al último lugar seguro.', 'Falling in the water is not a penalty: you go back to the last safe spot.'],
  ['La arena frena muchísimo. El hielo, casi nada.', 'Sand slows you down a lot. Ice barely does.'],
  ['Las rampas de los atajos se saltan casi a fondo.', 'Shortcut ramps need almost full power.'],
  ['¿Atrapado? Mantené R para volver atrás (+1).', 'Stuck? Hold R to go back (+1).'],
  ['El clic derecho gira la cámara sin tirar.', 'Right click turns the camera without shooting.'],
];
/** Si tarda (conexión o compu lenta), se ofrece entrar sin esperar, con los gráficos en Baja. */
const SKIP_AFTER = 9000;

const $ = (id: string) => document.getElementById(id);
let root: HTMLElement | null = null;
let open = false;
let value = 0;
let tipTimer = 0;
let skipTimer = 0;
let hideTimer = 0;
let skippedFlag = false;
let resolveSkip: () => void = () => {};

function tip() {
  const el = $('splash-tip');
  if (!el) return;
  el.classList.remove('on');
  setTimeout(() => {
    const [es, en] = TIPS[Math.floor(Math.random() * TIPS.length)];
    el.textContent = t(es, en);
    el.classList.add('on');
  }, 350);
}

function close() {
  clearInterval(tipTimer);
  clearTimeout(skipTimer);
  root?.classList.add('out');
  hideTimer = window.setTimeout(() => {
    if (root) root.hidden = true;
  }, 900);
  open = false;
}

export const splash = {
  /** Se resuelve si la persona elige no esperar. */
  skipped: new Promise<void>(() => {}),
  wasSkipped: () => skippedFlag,

  show() {
    root = $('splash');
    if (!root || open) return;
    open = true;
    value = 0;
    skippedFlag = false;
    splash.skipped = new Promise((r) => (resolveSkip = r));
    clearTimeout(hideTimer);
    root.hidden = false;
    root.classList.remove('out', 'done');
    splash.progress(0.08, t('Preparando la cancha…', 'Getting the course ready…'));
    tip();
    tipTimer = window.setInterval(tip, 5200);
    const skip = $('splash-skip') as HTMLButtonElement | null;
    if (skip) {
      skip.textContent = t('Entrar igual, con gráficos bajos', 'Enter anyway, with Low graphics');
      skip.hidden = true;
      skip.onclick = () => {
        skippedFlag = true;
        const { prefs, setPrefs, toast } = useApp.getState();
        if (prefs.quality !== 'low') {
          setPrefs({ quality: 'low' });
          toast(t('Gráficos en Baja. Se cambian en Ajustes.', 'Graphics set to Low. You can change them in Settings.'));
        }
        resolveSkip();
        close();
      };
      skipTimer = window.setTimeout(() => (skip.hidden = false), SKIP_AFTER);
    }
  },

  progress(k: number, text?: string) {
    if (!root || !open) return;
    value = Math.max(value, Math.min(1, k));
    root.style.setProperty('--p', value.toFixed(3));
    $('splash-bar')?.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    const pct = $('splash-pct');
    if (pct) pct.textContent = `${Math.round(value * 100)}%`;
    const label = $('splash-text');
    if (label && text) label.textContent = text;
  },

  finish() {
    if (!root || !open) return;
    splash.progress(1, t('¡Listo!', 'Ready!'));
    root.classList.add('done'); // la pelota cae en el hoyo
    clearTimeout(skipTimer);
    const skip = $('splash-skip');
    if (skip) skip.hidden = true;
    setTimeout(close, 1150);
  },
};
