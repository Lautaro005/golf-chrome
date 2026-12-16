// Ajustes y "Cómo jugar".

import { setVolume } from '../audio/sfx';
import { useApp } from '../state/store';
import { Modal, Segmented } from './common';

export function SettingsModal() {
  const prefs = useApp((s) => s.prefs);
  const setPrefs = useApp((s) => s.setPrefs);
  const close = () => useApp.getState().set({ settingsOpen: false });
  return (
    <Modal title="Ajustes" onClose={close}>
      <div className="form-grid">
        <label>Volumen</label>
        <div className="row">
          <input
            type="range" min={0} max={1} step={0.05} value={prefs.volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setPrefs({ volume: v });
              setVolume(v);
            }}
          />
          <span className="num">{Math.round(prefs.volume * 100)}%</span>
        </div>

        <label>Modo de tiro</label>
        <div>
          <Segmented
            value={prefs.controlMode}
            options={[
              { value: 'drag', label: 'Arrastrar' },
              { value: 'swing', label: 'Swing' },
            ]}
            onChange={(v) => setPrefs({ controlMode: v })}
          />
          <p className="hint">
            {prefs.controlMode === 'drag'
              ? 'Mantené click y arrastrá hacia atrás: la distancia define la fuerza. Soltá para tirar.'
              : 'Mantené click, llevá el mouse hacia atrás y empujalo hacia adelante: la velocidad del empuje define la fuerza.'}
          </p>
        </div>

        <label>Sensibilidad de cámara</label>
        <div className="row">
          <input type="range" min={0.3} max={2.5} step={0.1} value={prefs.sensitivity} onChange={(e) => setPrefs({ sensitivity: Number(e.target.value) })} />
          <span className="num">{prefs.sensitivity.toFixed(1)}×</span>
        </div>

        <label>Calidad gráfica</label>
        <div>
          <Segmented
            value={prefs.quality}
            options={[
              { value: 'high', label: 'Alta' },
              { value: 'low', label: 'Liviana' },
            ]}
            onChange={(v) => setPrefs({ quality: v })}
          />
          <p className="hint">Liviana desactiva sombras, reflejos y brillo (bloom). Ideal para notebooks sin placa de video.</p>
        </div>
      </div>
    </Modal>
  );
}

export function HelpModal() {
  const close = () => useApp.getState().set({ helpOpen: false });
  return (
    <Modal title="Cómo jugar" onClose={close} wide>
      <div className="help">
        <section>
          <h3>Objetivo</h3>
          <p>
            Todos juegan el hoyo <b>al mismo tiempo</b>. Embocá con la menor cantidad de golpes antes de que se acabe el tiempo
            (1:30 por defecto). Gana quien tenga menos golpes al final del recorrido.
          </p>
        </section>
        <section>
          <h3>Controles</h3>
          <ul className="keys">
            <li><kbd>Click</kbd> + arrastrar hacia atrás → cargar el tiro, soltar → tirar</li>
            <li><kbd>Espacio</kbd> mantener → medidor de potencia, soltar → tirar</li>
            <li><kbd>A</kbd>/<kbd>D</kbd> o <kbd>←</kbd>/<kbd>→</kbd> → apuntar (girar cámara)</li>
            <li><kbd>W</kbd>/<kbd>S</kbd> o <kbd>↑</kbd>/<kbd>↓</kbd> → inclinar cámara · <kbd>Rueda</kbd> → zoom</li>
            <li><kbd>Click derecho</kbd> + arrastrar → girar la cámara libremente</li>
            <li><kbd>Tab</kbd> (mantener) → tabla de puntajes</li>
            <li><kbd>F</kbd> → vista aérea del hoyo</li>
            <li><kbd>R</kbd> (mantener) → volver al último lugar seguro (+1 golpe)</li>
            <li><kbd>Q</kbd>/<kbd>E</kbd> → cambiar a quién mirás como espectador</li>
            <li><kbd>Esc</kbd> → menú</li>
          </ul>
        </section>
        <section>
          <h3>Reglas</h3>
          <ul>
            <li>Máximo 12 golpes por hoyo. Si se acaba el tiempo sin embocar: golpes + 2 (mínimo par + 2).</li>
            <li>Caer al agua o al vacío suma 1 golpe y la pelota vuelve al último lugar donde estaba quieta.</li>
            <li>Cuando embocás pasás a modo espectador y podés mirar a los que siguen jugando.</li>
            <li>El hoyo termina cuando todos embocan o se acaba el tiempo.</li>
          </ul>
        </section>
        <section>
          <h3>Obstáculos</h3>
          <ul className="legend">
            <li><b>Arena</b>: frena mucho. <b>Hielo</b>: casi no frena.</li>
            <li><b>Flechas</b>: aceleran la pelota en esa dirección.</li>
            <li><b>Trampolín</b>: hace saltar la pelota.</li>
            <li><b>Portales</b>: entrás por uno y salís por su pareja del mismo color.</li>
            <li><b>Hongos/bumpers</b>: rebotan fuerte. <b>Molinetes y bloques móviles</b>: medí el tiempo.</li>
            <li><b>Viento / cintas</b>: empujan la pelota mientras está encima.</li>
          </ul>
        </section>
      </div>
    </Modal>
  );
}
