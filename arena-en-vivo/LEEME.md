# La Arena en Vivo

Juego de lucha libre para lives de TikTok. Quien comenta **YO** entra como luchador enmascarado.
Todo corre en tu computadora y no pide la contraseña de TikTok, solo el usuario.

## Abrirlo

1. Instala [Node.js](https://nodejs.org) 20 o más nuevo.
2. En Windows, doble clic en `Iniciar.bat`. En otro sistema: `npm install` y luego `npm start`.
3. En http://localhost:4848 escribe el usuario de TikTok y presiona **Conectar**.
4. Empieza el live. La página dice «Conectado» cuando lo encuentra; revisa cada 30 segundos.

## Transmitirlo

En TikTok LIVE Studio elige formato vertical y agrega la ventana del navegador (captura de ventana).
En la página presiona **Solo la pantalla del juego** y recorta la captura al juego.
No minimices ni tapes esa ventana: el navegador frena el juego. Tampoco cierres la ventana negra.

Con el juego limpio: **E** empieza, **P** pausa, **J** suelta al jefe, **Esc** regresa a los controles.

## Qué hace el público

| En el live | En el juego |
|---|---|
| Comenta YO | Entra; si ya hay pelea, queda para la siguiente |
| 1 o 2 | Escoge bando en Guerra de bandos |
| ATACA / ESCUDO | Pega más fuerte / se cubre unos segundos |
| @usuario | Va por esa persona |
| Likes | Llenan la barra que suelta al jefe (500; se cambia en la página) |
| Regalo | Revive al caído; silla desde 10 diamantes; vida extra si es menor |

Si hay menos de 8 personas entran luchadores marcados como BOT. Un bot puede ganar, pero no queda como rey.

## Probar sin estar en vivo

**Chat simulado** muestra una demostración. Para mandar un evento igual a los de TikTok:

```bash
curl -X POST http://localhost:4848/prueba -H "content-type: application/json" -d '{"t":"chat","n":"ana","x":"YO"}'
curl -X POST http://localhost:4848/prueba -H "content-type: application/json" -d '{"t":"likes","n":600}'
curl -X POST http://localhost:4848/prueba -H "content-type: application/json" -d '{"t":"regalo","n":"ana","d":20}'
```

`npm test` revisa que se entiendan los mensajes de TikTok.

## Estado y pendientes

- **Falta probarlo con un live real.** Se hizo en la nube, donde TikTok está bloqueado. Todo lo demás se probó con eventos simulados.
- Falta confirmar que la cuenta puede usar LIVE Studio.
- El juego baja 90 px para dejar libre la franja donde TikTok pone el perfil. Es un cálculo: ajustar `g.translate(0,90)` en `index.html` al verlo en un teléfono.
- La conexión usa [tiktok-live-connector](https://github.com/zerodytrash/TikTok-Live-Connector) (AGPL-3.0), que no es oficial y firma con un servicio externo, Euler Stream. Puede fallar o tener límites, y no está revisado si TikTok lo permite en sus reglas.
- Los mensajes llegan con `displayId`, `content` y `count`, distinto de lo que dice el README de la librería. Está resuelto en `eventos.mjs`.

## Archivos

`index.html` es el juego (el mismo que está publicado en Claude) · `servidor.mjs` lee el live y sirve la página · `eventos.mjs` traduce los mensajes · `cuenta.json` guarda tu usuario y no se sube al repo.
