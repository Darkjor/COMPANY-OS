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

## Regalos

Entrar y ganar es gratis. Un regalo ayuda según su precio en monedas y siempre hace lo mismo.

| Regalo | Monedas | Efecto | Además | Gana la pelea* |
|---|---|---|---|---|
| Ninguno | 0 | | | 8 % |
| Rosa | 1 | +5 de vida | Si estás fuera o caído, entras | 7 % |
| Corazón con dedos | 5 | Furia, 8 s | +15 de vida | 13 % |
| Perfume | 20 | Escudo, 6 s | +20 de vida | 23 % |
| Dona | 30 | Silla, 12 s | +30 de vida | 21 % |
| Gorra | 99 | Gigante, 12 s | +40 de vida | 45 % |
| Galaxia | 1,000 | Trueno a todos | +50 de vida y gigante | 73 % |

*Medido en 150 peleas simuladas de 10 luchadores donde solo uno manda un regalo, al empezar. Margen de unos 5 a 8 puntos.

- Cualquier otro regalo cuenta por su precio: uno de 100 monedas hace lo de la Gorra.
- Los chicos seguidos se suman (hasta 8 s entre uno y otro): 30 rosas también dan la silla.
- Todos los regalos meten o regresan a la pelea. Si ya hay muerte súbita o terminó, se guardan para la siguiente mientras no se cierre la página.
- **Fotos reales:** al conectarse, el programa pide a TikTok la lista de regalos y guarda las fotos en `regalos/`. Son de TikTok, así que no se suben al repo. Si una falla, sale un dibujo propio. Si el regalo anunciado no existe en tu región, se anuncia el más barato que da el mismo efecto. Falta probarlo con TikTok real.
- Efectos y vidas están en `NIV` y `efecto()` de `index.html`.

### Cuidados con las reglas de TikTok

De sus [guías de monetización de LIVE](https://www.tiktok.com/live/creators/en-US/rules_and_guidance/live_monetization_guidelines) y [normas](https://www.tiktok.com/safety/en/policies-and-engagement/accounts-features), consultadas el 29-dic-2026:

- El host tiene que estar presente y platicando. Un juego corriendo solo puede perder la monetización.
- No pedir regalos de forma repetitiva, engañosa o por lástima, ni prometer algo a cambio.
- Guerra de bandos: pueden quitar la monetización si solo se enfrentan dos opiniones y se piden regalos. Que sea un juego, sin temas polémicos.
- Sin premios en dinero o producto, ni efectos al azar: no debe parecer apuesta.
- Solo mayores de 18 pueden transmitir y mandar regalos.

Si hay menos de 8 personas entran luchadores marcados como BOT. Un bot puede ganar, pero no queda como rey.

## Probar sin estar en vivo

**Chat simulado** muestra una demostración. Para mandar un evento igual a los de TikTok:

```bash
curl -X POST http://localhost:4848/prueba -H "content-type: application/json" -d '{"t":"chat","n":"ana","x":"YO"}'
curl -X POST http://localhost:4848/prueba -H "content-type: application/json" -d '{"t":"likes","n":600}'
curl -X POST http://localhost:4848/prueba -H "content-type: application/json" -d '{"t":"regalo","n":"ana","g":"Rose","d":1,"c":5}'
```

`npm test` revisa que se entiendan los mensajes de TikTok.

## Estado y pendientes

- **Falta probarlo con un live real.** Se hizo en la nube, donde TikTok está bloqueado. Todo lo demás se probó con eventos simulados.
- Falta confirmar que la cuenta puede usar LIVE Studio.
- El juego baja 90 px para dejar libre la franja donde TikTok pone el perfil. Es un cálculo: ajustar `g.translate(0,90)` en `index.html` al verlo en un teléfono.
- La conexión usa [tiktok-live-connector](https://github.com/zerodytrash/TikTok-Live-Connector) (AGPL-3.0), que no es oficial y firma con un servicio externo, Euler Stream. Puede fallar o tener límites, y no está revisado si TikTok lo permite en sus reglas.
- Los mensajes llegan con `displayId`, `content` y `count`, distinto de lo que dice el README de la librería. Está resuelto en `eventos.mjs`.

## Archivos

`index.html` es el juego (el mismo que está publicado en Claude) · `servidor.mjs` lee el live y sirve la página · `eventos.mjs` traduce los mensajes · `fotos.mjs` baja las fotos de los regalos · `cuenta.json` guarda tu usuario y no se sube al repo.
