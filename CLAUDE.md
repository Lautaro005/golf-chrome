# CLAUDE.md — Golf Chrome

Minigolf 3D multijugador P2P en el navegador (juego original, del género de Golf It!). Todo el texto visible va en español rioplatense.

## Comandos
- `npm run dev` → http://localhost:5199 (`?net=local` = salas entre pestañas del mismo navegador, sin internet)
- `npm test` (vitest: física, partida, 50 hoyos) · `npm run typecheck` · `npm run build` (estático en `dist/`, `base: './'`)
- `npx tsx scripts/check-levels.ts [valle|orbita] [n]` → valida formato y camino tee→hoyo
- `npm run solve -- [valle|orbita] [desde] [hasta] [-v]` → bot que juega cada hoyo con la física real; dice si se completa y si el par está bien (`-v` muestra los tiros)
- `?debug` en la URL → `window.golf = { store, session() }` en la consola. En el host: `golf.session().host.debug.sim.placeBall(id, x, y, z)` mueve una pelota, `golf.session().host.startMatch()` arranca, `golf.session().host.endHole(true)` cierra el hoyo por tiempo, `golf.session().client.swing(dx, dz, potencia)` tira. Ojo: dejar la pelota a mano en el cuenco del hoyo la hace rodar sola.

## Arquitectura
- `src/game/` TS puro (testeable sin navegador)
  - `constants.ts` física (PHYS), reglas (RULES: 12 golpes máx, 90 s por hoyo, 9–25 hoyos, fases), cámara
  - `levels/` formato ASCII → `layout.ts` (parseo, alturas, mods), `geometry.ts` (colisionadores/mallas), `pathfind.ts` (BFS), `courses/{valle,orbita}.ts` (25 hoyos c/u)
  - `sim/Simulation.ts` física: piso analítico (interpolación bilineal) + Rapier sólo para paredes, barandas, hongos, postes, molinos y bloques cinemáticos y choque entre pelotas. Fricción de rodado propia. Fuera de límites = +1 y vuelve a la última posición segura.
  - `match/` `HostController` (autoridad: corre la simulación, fases lobby→intro→play→results→final, puntajes, espectadores) y `ClientController` (interpola snapshots a 20 Hz con ~110 ms de retraso). `scoring.ts`: timeout = min(12, max(golpes+2, par+2)); el que entra tarde suma par+3 por hoyo perdido.
- `src/net/` `transport.ts` (MemoryHub para tests, BroadcastChannel para `?net=local`), `trystero.ts` (WebRTC P2P online), `session.ts` (une host/cliente; el host también juega vía loopback), `ticker.ts` (reloj en un Web Worker)
  - Pestañas en segundo plano: el navegador frena sus `setInterval` (1 por segundo o menos). Por eso el bucle del host y el latido de `?net=local` usan `startTicker` (Web Worker), si no la partida se congela cuando el anfitrión cambia de pestaña o los demás lo dan por desconectado.
  - Si el host pierde de vista a un cliente (corte breve), el cliente vuelve a mandar `hello` solo y el host le devuelve sus puntajes (`departed` en `HostController`). Si no vuelve a entrar en 20 s, su sesión termina con "Se perdió la conexión".
- `src/render/` React Three Fiber: `GameScene`, `World`, `CourseView`, `Environment` (escenarios Valle/Órbita), `Balls`, `CameraRig`, `AimGuide`, `controls.ts` (input), `Effects` (partículas+sonidos), `MenuBackdrop` (demo con 4 bots)
  - `Balls.tsx`: los nombres sobre las pelotas son `div.ball-label` propios, proyectados a mano en cada frame (no se usa drei `Html`: daba errores de desmontaje en React 19).
  - `CameraRig.tsx`: si una baranda o pared tapa la pelota, la cámara sube lo justo para verla (`clearHeight`).
  - `AimGuide.tsx`: flecha + puntos que siguen el relieve; se dibujan sin prueba de profundidad para que nunca queden tapados.
- `src/ui/` menú, lobby, HUD, tabla (Tab), modales; `src/state/store.ts` (zustand, persiste nombre/pelota/ajustes)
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
- Mapa nuevo: `courses/nuevo.ts` + registrarlo en `courses/index.ts` + `CourseId` en `levels/types.ts` + tema en `render/theme.ts` y escenario en `Environment.tsx`.
- Regla/tiempo: `RULES` en `constants.ts`. Sensación de la física: `PHYS` (luego correr `npm run solve` porque cambia el par).

## Publicación y versiones
- GitHub Pages: `.github/workflows/pages.yml` publica `dist/` en cada push a `main` (en PRs solo chequea). En Settings → Pages la fuente tiene que ser "GitHub Actions".
- Versiones: anotar en `CHANGELOG.md` → `npm version patch|minor|major` → `git push --follow-tags`. `.github/workflows/release.yml` verifica que el tag coincida con `package.json`, corre tests y crea la release con el zip del build y las notas de esa versión del CHANGELOG.
- La versión del menú sale de `package.json` (`__APP_VERSION__`, definida en `vite.config.ts`).
- Si cambian los mensajes de red, subir `NET.protocol` (constants.ts): los clientes con otra versión reciben "La sala usa otra versión del juego".

## Límites conocidos
- Si el host se va, la partida termina (no hay migración de host).
- Online usa los relays públicos de Trystero para encontrarse; detrás de NAT muy estrictos puede no conectar (no hay servidor TURN).
- Bundle ~2 MB gzip (Rapier trae su WASM embebido).
- `?net=local` sólo conecta pestañas del mismo navegador (BroadcastChannel); para probar entre compus hace falta el modo online.
