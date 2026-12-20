<div align="center">

# ⛳ Golf Chrome

**Minigolf 3D multijugador en el navegador.** Sin instalar nada y sin cuentas: armás una sala, pasás el link y a jugar.

[![Página](https://github.com/Lautaro005/golf-chrome/actions/workflows/pages.yml/badge.svg)](https://github.com/Lautaro005/golf-chrome/actions/workflows/pages.yml)
[![Última versión](https://img.shields.io/github/v/release/Lautaro005/golf-chrome?label=versi%C3%B3n)](https://github.com/Lautaro005/golf-chrome/releases/latest)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green.svg)](LICENSE)

### [▶ Jugar ahora](https://lautaro005.github.io/golf-chrome/)

<img src="docs/menu.jpg" alt="Menú principal de Golf Chrome" width="800">

</div>

## Qué tiene

- **Multijugador de hasta 8 personas**, todos jugando el hoyo a la vez. Las pelotas chocan entre sí (se puede apagar).
- **Salas con código, link de invitación y contraseña opcional.** También hay **práctica solo**, sin conexión.
- **6 mapas de 25 hoyos cada uno (150 hoyos):**
  - 🌿 **Valle Esmeralda**: islas de pasto sobre las nubes, agua, arena, molinos, rampas y terrazas.
  - 🌌 **Órbita Neón**: hielo, portales, trampolines, campos de fuerza y obstáculos que se mueven.
  - 🌲 **Bosque Antiguo**: mesetas de roca con musgo entre pinos gigantes, arroyos, hongos, troncos huecos y saltos sobre quebradas.
  - 🏜️ **Cañón del Sol**: mesetas de arenisca sobre las dunas, salares, viento de arena, oasis, cuevas y cañones.
  - 🏔️ **Cumbres Nevadas**: senderos largos de montaña en zigzag (≈7 golpes por hoyo), con ventisqueros, hielo, puentes y bordes sin baranda.
  - 🌋 **Isla del Volcán**: una isla tropical en erupción, con cañones, toboganes, géiseres, péndulos, rocas que ruedan, discos giratorios y bombas de lava (par 7 a 9).
- **Hoyos largos con atajos de trickshot** en Bosque y Cañón: rampas que vuelan sobre quebradas, trampolines, flechas y portales. El camino seguro siempre existe; el atajo ahorra golpes si sale.
- **Escenarios con modelos, cielos y texturas reales** (CC0 de [Poly Haven](https://polyhaven.com) y [ambientCG](https://ambientcg.com)), pasto con volumen, agua con espuma, árboles que se mueven con el viento y una bandera de tela que flamea.
- **Cuatro niveles de calidad gráfica** (Baja, Media, Alta y Ultra) y uno automático que se adapta a tu equipo. Se cambian en cualquier momento, también en plena partida, sin volver a cargar.
- **En español y en inglés:** arranca en el idioma del navegador y se cambia en Ajustes.
- **Partidas de 9 a 25 hoyos**, en orden o al azar, con **1:30 por hoyo** (lo elige el anfitrión; la sala avisa si puede quedar corto para el mapa).
- **Modo espectador:** cuando embocás, mirás a los que siguen jugando. En el hoyo siguiente todos vuelven a jugar.
- **Tabla de puntajes** (Tab), resultados de cada hoyo y podio al final.
- **30 estilos de pelota** y el nombre de cada jugador sobre su pelota.
- **Tutorial guiado** ("Cómo jugar" → "Jugar tutorial"): un hoyo que te enseña todo, paso a paso.
- **Se juega con mouse y teclado, en el celular o con joystick.** Las ayudas en pantalla cambian según lo que uses.

<table>
  <tr>
    <td><img src="docs/volcan.jpg" alt="La Boca del Cráter, un hoyo de Isla del Volcán"></td>
    <td><img src="docs/volcan-tobogan.jpg" alt="El tobogán de bambú de Isla del Volcán"></td>
  </tr>
  <tr>
    <td><img src="docs/bosque.jpg" alt="Un hoyo de Bosque Antiguo"></td>
    <td><img src="docs/desierto.jpg" alt="Un hoyo de Cañón del Sol"></td>
  </tr>
  <tr>
    <td><img src="docs/sala.jpg" alt="Configuración de la sala con el carrusel de mapas"></td>
    <td><img src="docs/juego.jpg" alt="Un hoyo de Órbita Neón"></td>
  </tr>
  <tr>
    <td><img src="docs/cumbres.jpg" alt="Un hoyo con rocas en Cumbres Nevadas"></td>
    <td><img src="docs/valle.jpg" alt="Un hoyo con hongos en Valle Esmeralda"></td>
  </tr>
</table>

## Cómo jugar

1. Entrá a **https://lautaro005.github.io/golf-chrome/**, poné tu nombre y elegí una pelota.
2. **Crear sala:** elegís el mapa, la cantidad de hoyos, el orden, el tiempo por hoyo, si hay choques entre pelotas, el máximo de jugadores y una contraseña opcional. Después compartís el código o el **link de invitación** (ya lleva la contraseña).
3. **Unirse a una sala:** abrí el link que te pasaron, o poné el código y la contraseña a mano.
4. El anfitrión aprieta **Empezar partida**.

### Controles

| Acción | Mouse y teclado | Celular / tablet | Joystick |
|---|---|---|---|
| Tirar | Click izquierdo, arrastrar hacia atrás (más lejos = más fuerte) y soltar | Un dedo: arrastrar hacia atrás y soltar | RT: la fuerza es lo que apretás, soltá para tirar |
| Tirar regulando la fuerza | Mantener Espacio, W sube y S baja la fuerza, soltar para tirar | — | Mantener A, stick izquierdo o cruceta ▲▼, soltar para tirar |
| Apuntar | A/D o flechas (un toque corto = ajuste fino) | Arrastre hacia los costados | Stick izquierdo · LB/RB ajuste fino |
| Cámara | Click derecho + arrastrar · W/S inclinar · rueda zoom | Dos dedos (girar e inclinar) · pellizcar zoom · botones ⟲ ⟳ | Stick derecho · cruceta ▲▼ zoom |
| Cancelar el tiro | Click derecho o Esc | Volver el dedo al punto de partida | B |
| Vista aérea | F | Botón del ojo | Y |
| Volver a la última posición (+1 golpe) | Mantener R | Mantener el botón de volver | Mantener X |
| Tabla de puntajes | Mantener Tab | Mantener el botón de la lista | Mantener Select |
| Cambiar a quién mirás | Q / E (cuando ya embocaste) | Flechas del cartel de espectador | LB / RB |
| Menú | Esc | Botón ☰ | Start |

Con el joystick también se manejan los menús: cruceta o stick para moverse, A para elegir y B para volver. En el celular conviene jugar con la pantalla acostada.

En **Ajustes** hay tres secciones: General (idioma y volumen), Gráficos (calidad, resolución y cuadros por segundo) y Controles (modo "swing", donde la fuerza sale de la velocidad del mouse, y sensibilidad).

### Reglas

- Máximo **12 golpes** por hoyo (o par + 5 en los hoyos de par alto).
- Caerse al agua, a la lava o al vacío **no suma golpes de castigo**: la pelota vuelve al último lugar donde estaba quieta (el tiro sí cuenta). Reiniciar con R suma **+1**.
- Si se acaba el tiempo, se anotan tus golpes **+2**, con un mínimo de par+2 y el tope de golpes del hoyo como máximo.
- Quien entra con la partida empezada juega desde el hoyo actual y suma par+3 en cada hoyo que se perdió.
- Gana el que tenga **menos golpes en total**.

## Cómo funciona

Es una página estática: no hay servidor del juego.

- **Conexión:** los jugadores se encuentran a través de relays públicos (Nostr) con [Trystero](https://github.com/dmotz/trystero). Después la partida va **directo entre navegadores** por WebRTC. Si las dos redes no se pueden conectar directo, pasa cifrada por un relay público (MQTT): la sala lo marca con "por relay" y los tiros se ven con algo más de medio segundo de demora.
- **Física:** el navegador del **anfitrión** corre la física ([Rapier](https://rapier.rs/)) y manda el estado 20 veces por segundo. Los demás mandan sus tiros y ven la partida interpolada.
- **Gráficos:** [three.js](https://threejs.org/) con [React Three Fiber](https://r3f.docs.pmnd.rs/). Cielos, texturas, rocas y plantas son assets CC0 de [Poly Haven](https://polyhaven.com) y [ambientCG](https://ambientcg.com) optimizados para la web (lista en [src/assets/CREDITS.md](src/assets/CREDITS.md)). Los hongos, cactus, palmeras, montañas, el volcán, el agua y el movimiento de la lava se generan por código. Los sonidos se sintetizan en el momento, sin archivos de audio.

**Límites:**
- Si el anfitrión se va, la partida termina.
- Los relays son servicios públicos y gratuitos de terceros. Si están caídos o tu red los bloquea (algunas empresas o facultades), puede no conectar.
- Con conexión directa, los demás jugadores pueden ver tu dirección IP, como en cualquier juego P2P.

Más detalles en [SECURITY.md](SECURITY.md).

## Desarrollo

Necesitás **Node.js 22.12 o más nuevo**.

```bash
npm ci
npm run dev
```

Se abre en http://localhost:5199.

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en vivo |
| `npm test` | Tests: física, partida en red simulada y validación de los 150 hoyos y el tutorial |
| `npm run typecheck` | Chequeo de tipos de TypeScript |
| `npm run build` | Build de producción en `dist/` |
| `npm run preview` | Sirve el build para probarlo |
| `npx tsx scripts/check-levels.ts` | Valida el formato de los hoyos y que se puedan completar |
| `npm run solve` | Un bot juega cada hoyo con la física real y dice si el par está bien |
| `npx tsx scripts/measure-power.ts` | Mide cuánto rueda la pelota con cada potencia (para calibrar `powerFor`) |

Para probar:
- **Multijugador en una sola compu:** abrí `http://localhost:5199/?net=local` en dos pestañas. Una crea la sala y la otra abre el link de invitación.
- **Conexión por relay:** con `?net=relay` en la URL no se intenta la conexión directa, como si las redes no pudieran verse.
- **Herramientas de prueba:** con `?debug` en la URL (por ejemplo `?net=local&debug`) quedan disponibles en la consola del navegador para mover pelotas, cerrar hoyos o tirar.

La documentación técnica (arquitectura, formato de los hoyos, cómo agregar mapas o pelotas) está en [CLAUDE.md](CLAUDE.md).

### Estructura

```
src/
  game/      lógica pura en TypeScript: física, reglas, partida, hoyos (testeable sin navegador)
    levels/courses/   los 25 hoyos de cada mapa, dibujados en ASCII
  assets/    modelos (.glb), cielos, texturas y plantas (.webp) CC0, con sus créditos
  i18n/      idiomas: español e inglés
  net/       conexión: directa (Trystero), por relay (MQTT), entre pestañas (?net=local) y sesión host/cliente
  render/    escena 3D con React Three Fiber
    scenery/  escenarios: árboles, cactus y modelos instanciados, suelo, partículas
  ui/        menú, sala, HUD y tablas
tests/       tests con Vitest
scripts/     validador de hoyos y bot que los juega
```

## Publicación y versiones

Todo lo hacen los workflows de GitHub Actions (`.github/workflows/`):

| Workflow | Cuándo corre | Qué hace |
|---|---|---|
| **Página** (`pages.yml`) | Push a `main` y pull requests | Typecheck, tests y build. Si es un push a `main`, publica `dist/` en GitHub Pages. |
| **Tag automático** (`auto-tag.yml`) | Push a `main` | Lee la versión de `package.json`. Si el tag `vX.Y.Z` no existe, lo crea y publica la release (llama a `release.yml`). |
| **Versiones** (`release.yml`) | Al subir un tag `vX.Y.Z`, desde `auto-tag.yml` o a mano | Verifica que el tag coincida con `package.json`, corre los tests, arma un zip con el build y crea la release con las notas del [CHANGELOG](CHANGELOG.md). Si la release ya existe, no hace nada. |

Para sacar una versión nueva:

1. Anotá los cambios en `CHANGELOG.md` (y su versión en inglés, `CHANGELOG.en.md`) bajo `## [Sin publicar]`. Cambiá ese título por la versión y la fecha (por ejemplo `## [0.2.0] - 2027-01-10`).
2. Subí la versión en `package.json` (y `package-lock.json`) sin crear el tag:
   ```bash
   npm version minor --no-git-tag-version
   ```
   Usá `patch` para arreglos, `minor` para cosas nuevas y `major` para cambios grandes.
3. Commiteá y llevá el cambio a `main` (push directo o merge de un PR). **El tag y la release se crean solos** cuando llega a `main`, y la página se actualiza. La versión se ve abajo en el menú del juego.

Esto funciona igual si el cambio lo hace Claude Code en la nube: alcanza con que el PR suba la versión y el CHANGELOG. También se puede seguir haciendo a mano (`npm version minor` + `git push --follow-tags`); en ese caso el tag ya existe y `auto-tag.yml` no hace nada.

Si cambiás los mensajes de red (`src/game/match/protocol.ts`), subí también `NET.protocol` en `src/game/constants.ts`. Así una pestaña vieja no puede entrar a una sala nueva: le avisa que actualice la página.

El zip de cada release funciona en cualquier hosting estático (Netlify, Cloudflare Pages, un servidor propio). No anda abriendo `index.html` directo desde el disco: necesita servirse por http(s).

## Seguridad

Para reportar una vulnerabilidad, mirá [SECURITY.md](SECURITY.md). No abras un issue público.

## Licencia

[MIT](LICENSE). Golf Chrome es un juego original: los hoyos, los gráficos y los sonidos están hechos para este proyecto. Los modelos y texturas de `src/assets/` son CC0 de [Poly Haven](https://polyhaven.com) y [ambientCG](https://ambientcg.com) (ver [CREDITS.md](src/assets/CREDITS.md)).
