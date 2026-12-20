# Cambios

Todos los cambios importantes de Golf Chrome se anotan acá.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones usan [SemVer](https://semver.org/lang/es/).
El workflow de versiones copia la sección de cada versión en las notas de su release de GitHub.

## [Sin publicar]

## [0.1.5] - 2026-12-20

### Agregado
- **20 pelotas nuevas** (ahora son 30): Luna, Tierra, Gigante gaseoso, Magma, Hielo, Mármol, Madera, Fútbol, Básquet, Tenis, Bola 8, Ojo, Panda, Tigre, Vaquita de San Antonio, Dona, Frutilla, Caramelo, Circuito y Bola de espejos.
- **Conexión de respaldo:** si dos redes no se pueden conectar directo, la partida pasa sola por un relay público, cifrada. En la sala, ese jugador aparece con la marca "por relay". Se juega igual, con los tiros un poco más demorados.

### Cambiado
- **Cambiar los gráficos ya no vuelve a cargar todo:** seguís viendo el juego mientras se prepara el nivel nuevo y después cambia de una vez, sin pantalla de carga. En plena partida la pelota, la cámara y el reloj siguen como estaban.
- "Entrar igual", en la pantalla de carga, ahora entra con los **gráficos en Baja** para que arranque enseguida. Se cambian en Ajustes.
- Las miniaturas de las pelotas se ven como esferas, y la pelota elegida queda en el centro del carrusel.
- Los mensajes de error al entrar a una sala distinguen si no se encontró la sala o si no hay salida a internet.

### Corregido
- **Salas entre redes distintas:** quien entraba con el link desde otra red se quedaba en "Buscando la sala" y terminaba en error.
- El botón "Entrar igual" aparecía arriba a la derecha y descentrado: ahora está centrado debajo de la barra.
- Los avisos largos ya no se cortan en pantallas angostas.

## [0.1.4] - 2026-12-18

### Agregado
- Mapa nuevo **Isla del Volcán** (25 hoyos, par 7 a 9): una isla tropical al atardecer con el volcán en erupción, un río de lava que baja al mar, palmeras, antorchas, columnas de basalto y un barco anclado. Es el mapa más largo y el que más cosas tiene para jugar.
- **Nueve obstáculos nuevos**, todos con su animación, sonido y explicación en "Cómo jugar" → Obstáculos:
  - **Cañón**: entrás rodando, se prende la mecha y te dispara hasta el blanco.
  - **Tobogán** de bambú con agua: te lleva de una meseta a otra.
  - **Géiser**: burbujea y escupe. Algunos te lanzan a otra parte; los demás te corren.
  - **Péndulo**: una roca colgada que barre el paso.
  - **Rocas que ruedan** de una cueva a otra.
  - **Columnas de basalto** que suben y bajan.
  - **Disco giratorio**: te arrastra mientras estás encima.
  - **Bombas de lava**: el blanco rojo del piso avisa dónde van a caer.
  - **Chorros de vapor**: empujan de a ratos.
- **Lava**: funciona como el agua. Volvés al último lugar seguro y no suma golpe.
- **Pantalla de carga**: al entrar, el juego baja y prepara todo con una pelota que avanza hacia el hoyo y consejos. Si la conexión es lenta, se puede entrar igual.

### Cambiado
- **Los fondos del menú ya no se traban** al pasar de uno a otro: quedan listos durante la pantalla de carga (los seis, o tres en celulares y en calidad Baja). Al crear una sala, el fondo muestra el mapa que elegís.
- La partida usa la misma escena 3D que el menú, así que no vuelve a cargar lo que ya está listo.
- **Girar con A/D o las flechas es más suave**: un toque corto mueve apenas para apuntar fino, manteniendo acelera de a poco y al soltar frena sin saltos. Los botones táctiles giran igual.
- **"Ver todos los mapas"** se abre dentro de la misma ventana, con la flecha de volver y el título, tanto al crear la sala como en la sala. Ya no se sale de la página.
- Versión de protocolo 4: las salas de la 0.1.4 no se mezclan con las de versiones anteriores.

## [0.1.3] - 2026-12-17

### Agregado
- **Español e inglés**: el juego detecta el idioma del navegador y arranca en ese. Se cambia en Ajustes → General, sin recargar. Están traducidos los menús, las ayudas, el tutorial, los nombres y consejos de los hoyos y este changelog.
- **Gráficos más realistas** en todos los mapas y en el tutorial:
  - Cielos, pasto, arena, nieve, hielo, madera, piedra y roca con texturas fotográficas con relieve (CC0 de [Poly Haven](https://polyhaven.com) y [ambientCG](https://ambientcg.com), ver `src/assets/CREDITS.md`).
  - Pasto con volumen en la cancha, matas, flores y árboles nuevos, terreno con lomas y montañas, y acantilados con relieve.
  - Sombras suaves donde se juntan el piso y las paredes, agua con espuma en la orilla, brillo en las luces y corrección de color.
- **Calidad Ultra** y calidad **Automática**: elige el nivel según tu equipo y baja uno si la partida va trabada. Cada nivel (Baja, Media, Alta, Ultra) prende más o menos efectos, pasto y árboles.
- En Ajustes: resolución de 50 a 100 % y opción para ver los cuadros por segundo.
- Aviso en la sala cuando el tiempo elegido puede quedar corto para el mapa, con un botón para usar el recomendado.

### Cambiado
- **Tiro con Espacio**: la fuerza ya no sube y baja sola. Mantené Espacio, subila con W y bajala con S, y soltá para tirar. Con el joystick es igual: A mantenido, y stick izquierdo o cruceta ▲▼.
- La ventana de Ajustes es nueva: tres secciones (General, Gráficos y Controles), con una explicación de cada opción y lo que incluye cada calidad.
- Los hongos ahora parecen hongos: sombrero con manchas en relieve, láminas abajo y tallo con anillo. En Órbita Neón son de neón.
- La luz que marca el camino en el tutorial es un haz con partículas que suben.

### Corregido
- El tiempo por hoyo que elige el anfitrión se respeta siempre: en Cumbres Nevadas, 1:30 se convertía en 2:15.
- Los hongos y postes sobre hielo o arena ya no dejan un cuadrado de otro piso abajo.
- El número de la bandera se lee bien en Órbita Neón.

## [0.1.2] - 2026-12-16

### Agregado
- Mapa nuevo **Cumbres Nevadas** (25 hoyos, todos par 7): senderos largos de montaña con curvas cerradas, ventisqueros en las curvas, hielo, puentes y bordes sin baranda. Son mucho más largos que los otros mapas: cada hoyo pide unos 7 golpes y tiene 1,5 veces el tiempo normal. El escenario es un valle nevado con pinos, rocas, picos en el horizonte y nieve que cae. La cancha tiene texturas con relieve (pasto, nieve, hielo con grietas, roca granítica) y objetos propios: rocas nevadas que rebotan, troncos cortados, molinos de troncos y bloques de hielo.
  - Cada hoyo tiene su idea: cornisas y puentes colgantes sin barandas, una pista de trineo, un lago congelado, lomas de nieve, ventisca que empuja la pelota, un trampolín de esquí sobre una grieta, un telesilla (portal), terrazas de ida, un arroyo con puentecitos, un refugio de piedra, pendientes de hielo, un campo de rocas y la cumbre al final.
- **Tutorial guiado**, desde "Cómo jugar" → "Jugar tutorial": un hoyo de 15 pasos que recorre todo: tiro, cámara, rampas, arena, bandas, hielo, flechas, hongos, agua, trampolín, portales, molinetes y vista aérea. Una luz verde marca a dónde ir y un cartel explica cada cosa con los controles del dispositivo que estés usando. No tiene reloj ni tope de golpes.
- **Joystick** (Xbox, PlayStation, Switch Pro y genéricos con mapeo estándar):
  - En el hoyo: stick izquierdo apunta, stick derecho mueve la cámara, A mantenido carga el medidor, RT tira con la fuerza del gatillo, Y = vista aérea, X mantenido = volver al lugar seguro, Select = puntajes, Start = menú.
  - En los menús: cruceta o stick para moverse entre botones, A para elegir, B para volver, LB/RB para cambiar de pestaña.
- **Celulares y tablets**:
  - Un dedo arrastra para tirar, dos dedos giran la cámara y pellizcar hace zoom.
  - Botones en pantalla para girar, vista aérea y volver al lugar seguro.
  - Menú, sala, ventanas y HUD adaptados a pantallas chicas y a las muescas del celular, con un aviso para jugar en horizontal.
  - Calidad gráfica baja por defecto en pantallas táctiles.
- Las ayudas del HUD y la ventana "Cómo jugar" muestran los controles del dispositivo que estás usando (mouse y teclado, táctil o joystick).

### Cambiado
- Menú principal reordenado: título, nombre, carrusel de pelotas, Crear sala, Unirse, Práctica, y abajo "Cómo jugar" con el botón de Ajustes como ícono.
- Al crear la sala, el mapa se elige en un carrusel con un botón "Ver todos los mapas" que abre la galería completa.
- La ventana "Cómo jugar" es nueva: arriba el acceso al tutorial y abajo tres pestañas (Controles, Reglas, Obstáculos).
- Los hongos, cactus y demás objetos que rebotan empujan un 25 % más fuerte.
- El tope de golpes por hoyo es 12, o par + 5 en los hoyos de par alto.
- Un molino o bloque que está en medio del hielo o de la arena ya no deja un cuadrado de pasto debajo: esa celda toma la superficie de alrededor.
- Versión de protocolo 3: las salas de la 0.1.2 no se mezclan con las de versiones anteriores.
- El fondo del menú también muestra hoyos de Cumbres Nevadas.

### Corregido
- El cartel que aparece al caer al agua o al vacío decía "+1 golpe", pero ese castigo ya no existe: ahora dice "No suma golpe".

## [0.1.1] - 2026-12-16

### Agregado
- Dos mapas nuevos de 25 hoyos, más largos y con atajos para hacer trickshots:
  - **Bosque Antiguo**: mesetas de roca con musgo en medio de un bosque de pinos, con arroyos, hongos que rebotan, troncos huecos (portales), puentes sin baranda, trampolines y rampas que saltan quebradas.
  - **Cañón del Sol**: mesetas de arenisca sobre un mar de dunas, con salares que resbalan, viento de arena, oasis, cuevas, biznagas y saltos sobre cañones.
- Escenarios con assets reales (CC0 de [Poly Haven](https://polyhaven.com), ver `src/assets/CREDITS.md`):
  - En el bosque hay pinos y árboles de hojas que se mueven con el viento, helechos, rocas, tocones, troncos caídos, haces de sol y luciérnagas.
  - En el desierto hay saguaros, árboles carcaj, rocas, mesetas en el horizonte, plantas rodadoras y polvo.
  - Los árboles y rocas que quedan pegados a la cámara se desvanecen para no tapar la pelota.
- Ventana **Changelog** en el menú (abajo a la derecha) con todas las versiones y sus cambios.
- Workflow `auto-tag.yml`: cuando llega a `main` una versión nueva de `package.json`, crea el tag y publica la release solo. Sirve también para cambios hechos desde Claude Code en la nube.

### Cambiado
- Caer al agua o al vacío ya no suma un golpe de castigo. La pelota vuelve al último lugar seguro y solo cuenta el tiro. Reiniciar con R sigue sumando +1.
- El golpe es más fuerte en toda la escala: a máxima potencia la pelota rueda unas 29 unidades (antes unas 22). Se ajustó el par de 5 hoyos que quedaron más fáciles.
- Hoyo y bandera nuevos:
  - El hoyo es un agujero de verdad, con borde de tierra, vaso blanco y fondo.
  - El palo es blanco con franjas.
  - La bandera es de tela, flamea y muestra el número del hoyo.
  - La pelota embocada queda en el fondo del hoyo.
- Valle Esmeralda usa los árboles nuevos y roca real en las islas y los acantilados.
- El menú principal ahora es una barra lateral a la izquierda con fondo degradado, y el escenario animado del fondo incluye los mapas nuevos.
- `release.yml` también se puede llamar desde otro workflow o a mano, y no hace nada si la release ya existe.
- Versión de protocolo 2: las salas de la 0.1.0 y la 0.1.1 no se mezclan.

## [0.1.0] - 2026-12-15

Primera versión jugable.

### Agregado
- Salas multijugador P2P de hasta 8 jugadores, con código, link de invitación y contraseña opcional.
- Práctica solo (sin conexión).
- Dos mapas de 25 hoyos cada uno: **Valle Esmeralda** (islas de pasto, agua, molinos y terrazas) y **Órbita Neón** (hielo, portales, saltos y campos de fuerza).
- Partidas de 9 a 25 hoyos, en orden o al azar, con 1:30 por hoyo (configurable) y 12 golpes como máximo.
- Modo espectador cuando embocás: mirás a los que siguen jugando (Q/E para cambiar) y en el hoyo siguiente todos vuelven a jugar.
- Tabla de puntajes (Tab), resultados por hoyo y podio final.
- 10 estilos de pelota y nombre de cada jugador sobre su pelota.
- Menú con escenario animado, sonidos sintetizados y ajustes de calidad, sonido y control.

[Sin publicar]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.5...HEAD
[0.1.5]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Lautaro005/golf-chrome/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Lautaro005/golf-chrome/releases/tag/v0.1.0
