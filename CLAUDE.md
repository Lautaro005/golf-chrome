# CLAUDE.md — Golf Chrome

Minigolf 3D multijugador P2P en el navegador (juego original, del género de Golf It!). Todo el texto visible va en español rioplatense.

## Comandos
- `npm run dev` → http://localhost:5199 (`?net=local` = salas entre pestañas del mismo navegador, sin internet)
- `npm test` (vitest: física, partida, 125 hoyos + tutorial) · `npm run typecheck` · `npm run build` (estático en `dist/`, `base: './'`)
- `npx tsx scripts/check-levels.ts [valle|orbita|bosque|desierto|cumbres|tutorial] [n]` → valida formato y camino tee→hoyo (sin argumento: todos los de `COURSES`, tutorial incluido)
- `npx tsx scripts/measure-power.ts` → cuánto rueda la pelota con cada potencia; si cambia `PHYS.maxShotSpeed` o la fricción, actualizar la tabla de `src/game/power.ts` (la usan el solver y los bots del menú)
- `npm run solve -- [valle|orbita|bosque|desierto|cumbres|tutorial] [desde] [hasta] [-v]` → bot que juega cada hoyo con la física real; dice si se completa y si el par está bien (`ok` = par igual al bot o bot+1; `-v` muestra los tiros). Prueba hasta 11 golpes y apunta hasta 30 celdas adelante por el camino (hoyos largos).
- `?debug` en la URL → `window.golf = { store, session(), view }` en la consola (`view` = cámara/apuntado). En el host: `golf.session().host.debug.sim.placeBall(id, x, y, z)` mueve una pelota, `golf.session().host.startMatch()` arranca, `golf.session().host.endHole(true)` cierra el hoyo por tiempo, `golf.session().client.swing(dx, dz, potencia)` tira. Ojo: dejar la pelota a mano en el cuenco del hoyo la hace rodar sola.

## Arquitectura
- `src/game/` TS puro (testeable sin navegador)
  - `constants.ts` física (PHYS: `maxShotSpeed` 21 ≈ 29 u rodando a fondo), reglas (RULES: 12 golpes máx, 90 s por hoyo, 9–25 hoyos, `oobPenalty` 0 = caer al agua/vacío no suma, `resetPenalty` 1 = R suma +1), cámara
  - `levels/` formato ASCII → `layout.ts` (parseo, alturas, mods), `geometry.ts` (colisionadores/mallas), `pathfind.ts` (BFS), `courses/{valle,orbita,bosque,desierto,cumbres}.ts` (25 hoyos c/u; bosque y desierto son más largos y tienen atajos de trickshot; cumbres son senderos de ~130–150 celdas, todos par 7, con 5–7 tramos y curvas con ventisquero para que no se doblen de un rebote)
  - `sim/Simulation.ts` física: piso analítico (interpolación bilineal) + Rapier sólo para paredes, barandas, hongos, postes, molinos y bloques cinemáticos y choque entre pelotas. Fricción de rodado propia. Fuera de límites (agua/vacío) = vuelve a la última posición segura sin castigo (`placeBall(..., setSafe=false)` sirve para probarlo).
  - `match/` `HostController` (autoridad: corre la simulación, fases lobby→intro→play→results→final, puntajes, espectadores) y `ClientController` (interpola snapshots a 20 Hz con ~110 ms de retraso). `scoring.ts`: tope de golpes `maxStrokesFor(par)` = max(12, par+5); timeout = min(tope, max(golpes+2, par+2)); el que entra tarde suma par+3 por hoyo perdido; `holeTimeScale(par)` = los hoyos de par 6+ tienen más tiempo (par 7 = ×1,5).
  - `RoomSettings.tutorial` (sólo sin conexión, lo arma `startTutorial()` en `ui/actions.ts`): sin reloj, sin tope de golpes, resultados cortos. El curso `courses/tutorial.ts` (1 hoyo, `TUTORIAL_ZONES` = estaciones) está en `COURSES` pero no en `COURSE_LIST` (no se elige en la sala).
- `src/net/` `transport.ts` (MemoryHub para tests, BroadcastChannel para `?net=local`), `trystero.ts` (WebRTC P2P online), `session.ts` (une host/cliente; el host también juega vía loopback), `ticker.ts` (reloj en un Web Worker)
  - Pestañas en segundo plano: el navegador frena sus `setInterval` (1 por segundo o menos). Por eso el bucle del host y el latido de `?net=local` usan `startTicker` (Web Worker), si no la partida se congela cuando el anfitrión cambia de pestaña o los demás lo dan por desconectado.
  - Si el host pierde de vista a un cliente (corte breve), el cliente vuelve a mandar `hello` solo y el host le devuelve sus puntajes (`departed` en `HostController`). Si no vuelve a entrar en 20 s, su sesión termina con "Se perdió la conexión".
- `src/render/` React Three Fiber: `GameScene`, `World` (elige escenario por tema, todo bajo `Suspense`), `CourseView`, `Cup` (hoyo recortado en el piso por shader + bandera de tela con el número), `Environment` (cielo, luces, Valle/Órbita), `Balls`, `CameraRig`, `AimGuide`, `Effects` (partículas+sonidos), `MenuBackdrop` (demo con 4 bots), `TutorialBeacon` (luz verde que marca la estación del tutorial, en `view.beacon`)
  - Entrada: `controls.ts` (mouse, teclado y táctil: un dedo = arrastre para tirar, dos dedos = girar/inclinar y pellizcar = zoom; el segundo dedo cancela el tiro) y `gamepad.ts` (Gamepad API, mapeo standard; en el hoyo apunta/tira, fuera del hoyo mueve el foco entre botones con navegación espacial: A = click, B = Escape). `useApp.input` (`mouse`/`touch`/`pad`) cambia solo según lo último que se usó y adapta las ayudas del HUD, la ventana Cómo jugar y el tutorial. En pantallas táctiles la calidad arranca en baja.
  - `theme.ts`: paleta por mapa. `style` (`natural`/`neon`), `bumperStyle` (`cylinder`/`mushroom`/`cactus`/`rock`), `alpine` (postes de tronco, molinos de troncos y bloques de hielo con nieve arriba), `groundDepth` (si está, los faldones bajan hasta el suelo y la cancha es una meseta) y, en cada superficie, `img`/`imgScale` = textura real con UV de mundo, `proc` = textura procedural con relieve de `textures.ts` (`turf`/`snow`/`iceSheet`, 512 px + mapa de normales) y `desat` = le saca color a la textura antes de teñirla (`desaturateMap` en `scenery/util.ts`).
  - `assets.ts`: imports `?url` de `src/assets/` (modelos .glb y texturas .webp CC0 de Poly Haven, créditos en `src/assets/CREDITS.md`), `useTex`/`useTexSet`/`useModel` (con Suspense) y `preloadThemeAssets`.
  - `scenery/`: `flora.ts` (pinos, árboles de hojas, arbustos, saguaros y biznagas generados por código + balanceo por viento), `parts.tsx` (`TreeGrove`, `Saguaros`, `ModelScatter` con InstancedMesh), `common.tsx` (suelo, partículas, haces de luz), `Bosque.tsx`, `Desierto.tsx`, `util.ts` (`FreeSpace` = lugares libres alrededor de la cancha, `cameraFade` = los objetos pegados a la cámara se desvanecen para no tapar la pelota).
  - Para sumar assets: bajarlos (CC0), simplificarlos con glTF Transform (`simplify` + texturas WebP 512) a `src/assets/`, registrarlos en `assets.ts` y en CREDITS.md.
  - `Balls.tsx`: los nombres sobre las pelotas son `div.ball-label` propios, proyectados a mano en cada frame (no se usa drei `Html`: daba errores de desmontaje en React 19).
  - `CameraRig.tsx`: si una baranda o pared tapa la pelota, la cámara sube lo justo para verla (`clearHeight`).
  - `AimGuide.tsx`: flecha + puntos que siguen el relieve; se dibujan sin prueba de profundidad para que nunca queden tapados.
- `src/ui/` menú (barra lateral: nombre, carrusel de pelotas, Crear/Unirse/Práctica, Cómo jugar + Ajustes), lobby, HUD, tabla (Tab), modales; `common.tsx` (`Carousel` genérico con flechas, `BallCarousel`, `Modal`, `Segmented`), `icons.tsx` (íconos SVG propios), `Tutorial.tsx` (pasos del tutorial guiado según la estación a la que llegó la pelota, textos por dispositivo con `[[tecla]]` y `**negrita**`), `TouchControls.tsx` (botones táctiles: girar, vista aérea, volver); `src/state/store.ts` (zustand, persiste nombre/pelota/ajustes)
- `src/game/balls.ts` los 10 estilos de pelota; `src/audio/sfx.ts` sonidos sintetizados (sin archivos)

## Cómo diseñar un hoyo (`courses/*.ts`)
1 carácter = 1 unidad; x = columna, z = fila (hacia abajo = sur).
- `tiles`: `' '` vacío con baranda · `_` vacío SIN baranda (la pelota cae) · `.` piso · `S` salida · `H` hoyo · `#` pared/seto (+0.8) · `~` agua (−0.7) · `:` arena · `=` hielo · `*` hongo chico · `o` poste · `^ > v <` flechas · `J` trampolín · `P/p`, `Q/q` portales (mayúscula entra, minúscula sale) · otras mayúsculas = marcadores para entidades
- `heights` (opcional, misma forma): `0-9`, `a-f` = nivel ×0.5 · `-` rampa en X · `|` rampa en Z (interpola entre los extremos planos)
- `entities`: `spinner{at,length,speed,arms,phase}`, `slider{from,to,size,period,phase}`, `force{cells,dir,strength}`, `bumper{at,radius}`
- `mods`: `bowl`/`hill {at,radius,depth}` (cuencos y lomas; un marcador repetido usa el centro de todas sus celdas) · `portalExit: { P: 'N' }`
- Regla de diseño: que la línea recta tee→hoyo NO esté abierta (si no, es hoyo en uno trivial). Después de tocar un hoyo: `check-levels` + `npm run solve` (el bot no debería tener `par alto`/`NO RESUELTO`) + `npm test`.

## Agregar cosas
- Pelota: entrada en `src/game/balls.ts` (la textura sale de `render/ballTextures.ts`).
- Mapa nuevo: `courses/nuevo.ts` + registrarlo en `courses/index.ts` + `CourseId` en `levels/types.ts` + tema en `render/theme.ts` + escenario en `render/scenery/` (y el `switch` de `World.tsx`) + arte de la tarjeta en `styles.css` (`.course-card.<id> .course-art`) + assets en `THEME_ASSETS` (`assets.ts`).
- Trickshots (medido con la física actual): una rampa `|`/`-` de 4 celdas que sube 2 niveles salta un hueco `_` de 4 con ~80% de potencia; un trampolín `J` salta 5–7 celdas con 60%. El atajo es opcional: siempre tiene que existir un camino que se pueda rodar (check-levels lo exige).
- Regla/tiempo: `RULES` en `constants.ts`. Sensación de la física: `PHYS` (luego correr `npm run solve` porque cambia el par).

## Publicación y versiones
- GitHub Pages: `.github/workflows/pages.yml` publica `dist/` en cada push a `main` (en PRs solo chequea). En Settings → Pages la fuente tiene que ser "GitHub Actions".
- Versiones: anotar en `CHANGELOG.md` (sección `## [X.Y.Z] - fecha`) + `npm version patch|minor|major --no-git-tag-version` → commit → PR/merge a `main`. `.github/workflows/auto-tag.yml` crea el tag `vX.Y.Z` si falta y llama a `release.yml` (un tag creado con `GITHUB_TOKEN` no dispara otros workflows, por eso es una llamada directa). `release.yml` verifica que el tag coincida con `package.json`, corre tests y crea la release con el zip del build y las notas del CHANGELOG; si la release ya existe no hace nada. Sirve igual para cambios desde Claude Code en la nube.
- La ventana Changelog del menú lee `CHANGELOG.md` (`src/ui/changelog.ts`, import `?raw`): mantener el formato Keep a Changelog.
- La versión del menú sale de `package.json` (`__APP_VERSION__`, definida en `vite.config.ts`).
- Si cambian los mensajes de red, subir `NET.protocol` (constants.ts): los clientes con otra versión reciben "La sala usa otra versión del juego".

## Límites conocidos
- Si el host se va, la partida termina (no hay migración de host).
- Online usa los relays públicos de Trystero para encontrarse; detrás de NAT muy estrictos puede no conectar (no hay servidor TURN).
- Bundle ~2 MB gzip (Rapier trae su WASM embebido) + ~3 MB de modelos/texturas que se cargan por tema.
- `?net=local` sólo conecta pestañas del mismo navegador (BroadcastChannel); para probar entre compus hace falta el modo online.
