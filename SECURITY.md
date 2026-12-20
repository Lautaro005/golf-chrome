# Política de seguridad

## Versiones con soporte

Golf Chrome es un proyecto personal y solo se mantiene la versión más nueva.

| Versión | ¿Recibe arreglos? |
|---|---|
| La última release y la página publicada en GitHub Pages | ✅ |
| Versiones anteriores | ❌ |

## Cómo reportar una vulnerabilidad

**No abras un issue público** para un problema de seguridad.

1. Entrá a la pestaña **Security** del repositorio y tocá **Report a vulnerability** (reporte privado de GitHub).
2. Contá qué encontraste, cómo reproducirlo paso a paso, qué versión o commit usaste y en qué navegador, y qué impacto tiene (por ejemplo: "un invitado puede ejecutar código en el navegador del anfitrión").

Qué podés esperar:
- Una respuesta en cuanto pueda. Es un proyecto hecho en el tiempo libre, así que puede tardar unos días.
- Si se confirma, el arreglo sale en una nueva versión y el reporte se publica como advisory, con crédito para vos si querés.
- Si no se considera una vulnerabilidad (ver "Fuera de alcance"), te explico por qué.

## Cómo funciona la seguridad del juego

Golf Chrome no tiene servidor propio ni cuentas. Todo pasa en los navegadores de los jugadores.

- **Datos guardados:** solo tu nombre, la pelota elegida y tus ajustes, en el `localStorage` de tu navegador. No se mandan a ningún servidor del proyecto (no hay ninguno).
- **Cómo se encuentran los jugadores:** la conexión inicial pasa por relays públicos de Nostr, usando [Trystero](https://github.com/dmotz/trystero). Las ofertas de conexión van cifradas con AES-256-GCM antes de llegar al relay.
  - **Sala sin contraseña:** cualquiera que sepa el código puede entrar.
  - **Sala con contraseña:** la clave de cifrado sale de la contraseña (PBKDF2). Sin ella no se puede leer la señalización ni entrar.
- **Durante la partida:** el tráfico va directo entre navegadores por WebRTC, cifrado con DTLS. Como es P2P, **los demás jugadores pueden ver tu dirección IP**. Es igual en cualquier juego P2P.
- **Si no hay conexión directa:** la partida pasa por brokers públicos de MQTT (HiveMQ y EMQX). Cada mensaje va cifrado con AES-256-GCM, con una clave que sale del código y la contraseña de la sala (PBKDF2). Los que llegan repetidos se descartan.
  - El navegador se conecta a esos brokers siempre que abrís o buscás una sala online, aunque después se use el camino directo. Ven tu IP y cuándo y cuánto mandás, pero no el contenido.
  - Todos los de la sala comparten la misma clave. Por este camino, alguien que tenga el código y la contraseña podría hacerse pasar por otro jugador. En una sala sin contraseña alcanza con el código: si te importa, ponele una.
- **Link de invitación:** la contraseña viaja en el fragmento (`#join=CODIGO&pw=...`). El navegador nunca manda esa parte al servidor que sirve la página, y el juego la borra de la barra de direcciones apenas la lee. Igual, quien tenga el link tiene la contraseña: compartilo solo con quien quieras invitar.
- **El anfitrión es la autoridad:** su navegador corre la física y decide los puntajes. Valida lo que mandan los invitados: limpia los nombres, controla la frecuencia de tiros y mensajes y descarta valores inválidos. Los nombres siempre se muestran como texto, nunca como HTML.
- **No hay anti-trampas:** un anfitrión con el código modificado puede alterar la partida. Jugá con gente de confianza.
- **`?debug` en la URL:** expone herramientas en la consola del navegador. No le da a un invitado ningún poder sobre la partida que no tenga ya con las herramientas de desarrollador.

## Fuera de alcance

- Trampas de un anfitrión que modificó su copia del juego (ver arriba).
- Que los demás jugadores vean tu IP en una conexión directa. Es inherente a WebRTC P2P.
- Caídas, bloqueos o lo que registren los relays públicos de Nostr y los brokers públicos de MQTT. Son servicios de terceros.
- Vulnerabilidades de los navegadores o de las dependencias (three.js, Rapier, Trystero, React). Reportalas en sus proyectos. Si afectan a Golf Chrome de una forma concreta, avisá igual por acá.
- Ataques de denegación de servicio contra la página de GitHub Pages.
