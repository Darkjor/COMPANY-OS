# Fogaril

Juego de estrategia multijugador para el navegador. La Bruma se tragó los valles, quedan unas cumbres de basalto y un huevo tibio. Despiertas a la última dragona, levantas tu ciudad, entrenas tropa y enciendes los fogariles.

Corre en teléfono, tableta y computadora, sin instalar nada. Todo es original: mundo, reglas, textos, música y arte.

## Correrlo

Necesita Node 22.18 o más nuevo.

```bash
npm install
npm start          # construye y abre el juego en http://localhost:8787
```

| Comando | Para qué |
|---|---|
| `npm run dev` | Interfaz con recarga; pide la API a `localhost:8787` |
| `npm run server` | Servidor. Sin `DATABASE_URL` guarda en memoria; con `DATA_FILE=mundo.json`, en un archivo |
| `npm run revisa` | Tipos, función al día y todas las pruebas |
| `npm run navegador` | Abre el juego en Chromium a cuatro tamaños, juega la primera sesión, recorre las hojas y avisa de errores, botones tapados y textos cortados (pide Playwright; `--solo tel`, `--fotos carpeta`) |
| `npm run varios` | Tres personas en tres navegadores, en el mismo mundo: se invitan, fundan una Cordada, platican, se mandan refuerzos, pelean entre sí y le pegan a Nácar. Al final se cuadran las cuentas del mundo |
| `npm run suena` | Mide música y sonidos: que nada truene, sature ni quede mudo en la bocina de un teléfono (`-- --wav carpeta` los guarda para oírlos) |
| `npm run carga` | Cien personas simuladas juegan a la vez y al final se cuadran las cuentas del mundo (`-- --gente 200`; con `DATABASE_URL` de una base de prueba, sobre Postgres) |
| `node tools/modera.ts` | Ver lo reportado en la charla y callar, perdonar, renombrar o borrar a alguien. Pide `DATABASE_URL` |
| `npm run funcion` | Vuelve a empacar el servidor en `api/index.js` (lo que ejecuta Vercel) |
| `npm run balance` | Un jugador automático juega varios días para revisar el ritmo |

Sin servidor el juego abre igual, en práctica local: el mismo servidor corre dentro del navegador, con siete vecinos automáticos.

## Cómo está armado

- `src/core`: reglas puras y sin azar (batalla, ciudad, mundo, encargos). El navegador y el servidor calculan lo mismo.
- `src/server`: cuentas, guerras, Cordadas, charla y Nácar. `api.ts` es la puerta única; `store.ts` guarda en memoria y `pg.ts` en Postgres; `node.ts` es el servidor completo y `web.ts` la versión sin servidor.
- `src/client`: `render/` dibuja ciudad, mapa y batalla en WebGL2; `ui/` son las pantallas en Preact; `audio/` hace música y efectos en el momento.
- `arte/`: las herramientas con que se esculpe y pinta todo. Antes de tocar una imagen, lee [arte/LINEA.md](arte/LINEA.md).

## Pruebas

- `nucleo.check.ts`: reglas. Incluye la de los arqueros: 50 arrasan un campamento de nivel 1 sin bajas, con 49 no vuelve nadie.
- `servidor.check.ts`: todo el servidor. Con `DATABASE_URL` corre sobre Postgres; la base debe llevar «prueba» en el nombre, porque se vacía.
- `partida.check.ts`: juega con la interfaz tocando solo lo que la guía ilumina, del huevo a la mina, y abre todas las hojas. Con `LIENZO=<carpeta con @napi-rs/canvas>` guarda fotos de las escenas en `/tmp/fotos-fogaril`.
- `red.check.ts`: varias personas a la vez por HTTP contra el servidor de verdad.

## Publicarlo

1. Una base Postgres con `supabase/migrations/20261227000000_fogaril.sql` aplicada.
2. Un proyecto de Vercel sobre este repo con la variable `DATABASE_URL` (en Supabase, la del pooler, puerto 6543).
3. En ese proyecto, `VITE_CONTACTO` con el correo o la página de quien publica: sale en «Privacidad y reglas». Fuera de Vercel también `SITE_URL`, para que la imagen salga al compartir el enlace.

## Cuidarlo ya publicado

- **Respaldo:** `pg_dump "$DATABASE_URL" -n fogaril -Fc -f fogaril.dump` (con la conexión directa, puerto 5432) y `pg_restore -d "$DATABASE_URL" fogaril.dump` para volver. Una vez al día basta.
- **Vigilarlo:** `GET /api` contesta 200 si el servidor y la base están bien, y 503 si la base no responde. Un monitor gratuito que la visite cada cinco minutos avisa por correo si algo se cae.
- **Charla:** se cuida sola. Un mensaje que reportan tres personas distintas se quita y su autor calla una hora; una Cordada entera cuenta como una voz. Lo demás, con `tools/modera.ts`.
- **Mundos:** cada uno recibe 180 personas y al llenarse se abre otro. No hay que hacer nada. Quien deja de venir no ocupa lugar para siempre: su ciudad se duerme (a los 3 días si apenas empezaba, a los 14 si ya había avanzado) y ahí llega alguien nuevo. Al volver despierta en otra cumbre con todo lo suyo. Quien llega con el enlace de alguien (`?con=…`, en «Invitar») entra al mundo de esa persona mientras quepa, aunque ya no reciba a nadie más.
- **Limpieza:** la charla se borra a los 5 días, los informes a los 14 y los reportes a los 30. Las cuentas sin contraseña que nadie abre en 90 días se borran completas; con contraseña, nunca.
