import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { useApp } from './state/store';
import { view } from './render/viewState';

// ?debug en la URL: expone el estado en window.golf para probar desde la consola
// (ej: golf.session().host.debug.sim.placeBall(...)). No se activa en uso normal.
if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { golf: unknown }).golf = { store: useApp, session: () => useApp.getState().session, view };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
