<div align="center">

# ⛳ Golf Chrome

**Minigolf 3D multijugador en el navegador.** Sin instalar nada, sin cuentas y sin servidores: armás una sala, pasás el link y a jugar.

[![Página](https://github.com/Lautaro005/golf-chrome/actions/workflows/pages.yml/badge.svg)](https://github.com/Lautaro005/golf-chrome/actions/workflows/pages.yml)
[![Última versión](https://img.shields.io/github/v/release/Lautaro005/golf-chrome?label=versi%C3%B3n)](https://github.com/Lautaro005/golf-chrome/releases/latest)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green.svg)](LICENSE)

### [▶ Jugar ahora](https://lautaro005.github.io/golf-chrome/)

<img src="docs/menu.jpg" alt="Menú principal de Golf Chrome" width="800">

</div>

## Qué tiene

- **Multijugador de hasta 8 personas**, todos jugando el hoyo a la vez. Las pelotas chocan entre sí (se puede apagar).
- **Salas con código, link de invitación y contraseña opcional.** También hay **práctica solo**, sin conexión.
- **2 mapas de 25 hoyos cada uno:**
  - 🌿 **Valle Esmeralda**: islas de pasto sobre las nubes, agua, arena, molinos, rampas y terrazas.
  - 🌌 **Órbita Neón**: hielo, portales, trampolines, campos de fuerza y obstáculos que se mueven.
- **Partidas de 9 a 25 hoyos**, en orden o al azar, con **1:30 por hoyo** (configurable).
- **Modo espectador:** cuando embocás, mirás a los que siguen jugando. En el hoyo siguiente todos vuelven a jugar.
- **Tabla de puntajes** (Tab), resultados de cada hoyo y podio al final.
- **10 estilos de pelota** y el nombre de cada jugador sobre su pelota.

<table>
  <tr>
    <td><img src="docs/sala.jpg" alt="Configuración de la sala"></td>
    <td><img src="docs/juego.jpg" alt="Un hoyo de Órbita Neón"></td>
  </tr>
</table>

## Cómo jugar

1. Entrá a **https://lautaro005.github.io/golf-chrome/**, poné tu nombre y elegí una pelota.
2. **Crear sala:** elegís el mapa, la cantidad de hoyos, el orden, el tiempo por hoyo, si hay choques entre pelotas, el máximo de jugadores y una contraseña opcional. Después compartís el código o el **link de invitación** (ya lleva la contraseña).
3. **Unirse a una sala:** abrí el link que te pasaron, o poné el código y la contraseña a mano.
4. El anfitrión aprieta **Empezar partida**.

### Controles

| Acción | Cómo |
|---|---|
| Tirar | Click izquierdo, arrastrar hacia atrás (más lejos = más fuerte) y soltar |
| Tirar con medidor | Mantener Espacio y soltar |
| Girar la cámara | Click derecho + arrastrar, A/D o flechas · W/S para inclinar · rueda para el zoom |
| Tabla de puntajes | Mantener Tab |
| Vista aérea | F |
| Cambiar a quién mirás | Q / E (cuando ya embocaste) |
| Volver a la última posición (+1 golpe) | Mantener R |
| Menú | Esc |

En **Ajustes** podés cambiar a modo "swing" (la fuerza sale de la velocidad del mouse), la sensibilidad, el volumen y la calidad gráfica.

### Reglas

- Máximo **12 golpes** por hoyo. Caerse al agua o al vacío, o reiniciar con R, suma **+1**.
- Si se acaba el tiempo, se anotan tus golpes **+2**, con un mínimo de par+2 y un máximo de 12.
- Quien entra con la partida empezada juega desde el hoyo actual y suma par+3 en cada hoyo que se perdió.
- Gana el que tenga **menos golpes en total**.

## Cómo funciona

Es una página estática: no hay servidor del juego.

- **Conexión:** los jugadores se encuentran a través de relays públicos (Nostr) con [Trystero](https://github.com/dmotz/trystero). Después la partida va **directo entre navegadores** por WebRTC.
- **Física:** el navegador del **anfitrión** corre la física ([Rapier](https://rapier.rs/)) y manda el estado 20 veces por segundo. Los demás mandan sus tiros y ven la partida interpolada.
- **Gráficos:** [three.js](https://threejs.org/) con [React Three Fiber](https://r3f.docs.pmnd.rs/). Los sonidos se sintetizan en el momento, sin archivos de audio.

**Límites:**
- Si el anfitrión se va, la partida termina.
- En redes con NAT muy estricto (algunas redes de empresas o facultades) puede no conectar, porque no hay servidor TURN.
- Los demás jugadores pueden ver tu dirección IP, como en cualquier juego P2P.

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
| `npm test` | Tests: física, partida en red simulada y validación de los 50 hoyos |
| `npm run typecheck` | Chequeo de tipos de TypeScript |
| `npm run build` | Build de producción en `dist/` |
| `npm run preview` | Sirve el build para probarlo |
| `npx tsx scripts/check-levels.ts` | Valida el formato de los hoyos y que se puedan completar |
| `npm run solve` | Un bot juega cada hoyo con la física real y dice si el par está bien |

Para probar:
- **Multijugador en una sola compu:** abrí `http://localhost:5199/?net=local` en dos pestañas. Una crea la sala y la otra abre el link de invitación.
- **Herramientas de prueba:** con `?debug` en la URL (por ejemplo `?net=local&debug`) quedan disponibles en la consola del navegador para mover pelotas, cerrar hoyos o tirar.

La documentación técnica (arquitectura, formato de los hoyos, cómo agregar mapas o pelotas) está en [CLAUDE.md](CLAUDE.md).

### Estructura

```
src/
  game/      lógica pura en TypeScript: física, reglas, partida, hoyos (testeable sin navegador)
    levels/courses/   los 25 hoyos de cada mapa, dibujados en ASCII
  net/       conexión: Trystero (online), BroadcastChannel (?net=local) y sesión host/cliente
  render/    escena 3D con React Three Fiber
  ui/        menú, sala, HUD y tablas
tests/       tests con Vitest
scripts/     validador de hoyos y bot que los juega
```

## Publicación y versiones

Todo lo hacen los workflows de GitHub Actions (`.github/workflows/`):

| Workflow | Cuándo corre | Qué hace |
|---|---|---|
| **Página** (`pages.yml`) | Push a `main` y pull requests | Typecheck, tests y build. Si es un push a `main`, publica `dist/` en GitHub Pages. |
| **Versiones** (`release.yml`) | Al subir un tag `vX.Y.Z` | Verifica que el tag coincida con `package.json`, corre los tests, arma un zip con el build y crea la release con las notas del [CHANGELOG](CHANGELOG.md). |

Para sacar una versión nueva:

1. Anotá los cambios en `CHANGELOG.md` bajo `## [Sin publicar]`. Cambiá ese título por la versión y la fecha (por ejemplo `## [0.2.0] - 2027-01-10`) y commiteá.
2. Subí la versión y creá el tag:
   ```bash
   npm version minor
   ```
   Usá `patch` para arreglos, `minor` para cosas nuevas y `major` para cambios grandes. El comando actualiza `package.json` y crea el commit y el tag `v0.2.0`.
3. Subí todo:
   ```bash
   git push --follow-tags
   ```
   La página se actualiza sola y la release aparece en **Releases**. La versión se ve abajo en el menú del juego.

Si cambiás los mensajes de red (`src/game/match/protocol.ts`), subí también `NET.protocol` en `src/game/constants.ts`. Así una pestaña vieja no puede entrar a una sala nueva: le avisa que actualice la página.

El zip de cada release funciona en cualquier hosting estático (Netlify, Cloudflare Pages, un servidor propio). No anda abriendo `index.html` directo desde el disco: necesita servirse por http(s).

## Seguridad

Para reportar una vulnerabilidad, mirá [SECURITY.md](SECURITY.md). No abras un issue público.

## Licencia

[MIT](LICENSE). Golf Chrome es un juego original: los hoyos, los gráficos y los sonidos están hechos para este proyecto.
