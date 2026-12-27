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
| `npm run navegador` | Abre el juego en Chromium a cuatro tamaños, juega la primera sesión, recorre las hojas y avisa de errores, botones tapados y textos cortados (pide Playwright; `--solo tel`, `--fotos carpeta`). Con `MOTOR=firefox` o `MOTOR=webkit` lo hace en Firefox o en el motor de Safari |
| `npm run varios` | Tres personas en tres navegadores, en el mismo mundo: se invitan, fundan una Cordada, platican, se mandan refuerzos, pelean entre sí y le pegan a Nácar. Al final se cuadran las cuentas del mundo |
| `npm run suena` | Mide música y sonidos: que nada truene, sature ni quede mudo en la bocina de un teléfono (`-- --wav carpeta` los guarda para oírlos) |
| `npm run carga` | Cien personas simuladas juegan a la vez y al final se cuadran las cuentas del mundo (`-- --gente 200`; con `DATABASE_URL` de una base de prueba, sobre Postgres) |
| `node tools/modera.ts` | Ver lo reportado en la charla y callar, perdonar, renombrar o borrar a alguien; `gente`: cuánta hay y cuánta vuelve; `fallos`: qué le ha tronado a la gente en su navegador. Pide `DATABASE_URL` |
| `npm run funcion` | Vuelve a empacar el servidor en `api/index.js` (lo que ejecuta Vercel) |
| `npm run balance` | Un jugador automático juega varios días para revisar el ritmo. `node tools/balance.ts 5 --llaves=10` lo hace abriendo diez cofres más cada día; con `--sin`, sin premios |

Sin servidor el juego abre igual, en práctica local: el mismo servidor corre dentro del navegador, con siete vecinos automáticos.

## Cómo está armado

- `src/core`: reglas puras y sin azar (batalla, ciudad, mundo, encargos). El navegador y el servidor calculan lo mismo.
- `src/server`: cuentas, guerras, Cordadas, charla y Nácar. `api.ts` es la puerta única; `store.ts` guarda en memoria y `pg.ts` en Postgres; `node.ts` es el servidor completo y `web.ts` la versión sin servidor.
- `src/client`: `render/` dibuja ciudad, mapa y batalla en WebGL2; `ui/` son las pantallas en Preact; `audio/` hace música y efectos en el momento.
- `arte/`: las herramientas con que se esculpe y pinta todo. Antes de tocar una imagen, lee [arte/LINEA.md](arte/LINEA.md).

## Pruebas

- `nucleo.check.ts`: reglas. Incluye la de los arqueros: 50 arrasan un campamento de nivel 1 sin bajas, con 49 no vuelve nadie.
- `servidor.check.ts`: todo el servidor.
- `trampas.check.ts`: miles de órdenes torcidas, batallas repetidas y seis personas jugando en desorden. Nadie puede sacar nada de la nada ni tirar el mundo.
- `contras.check.ts` y `ventaja.check.ts`: pelean para comprobar quién le gana a quién y que defender una ciudad pese más que atacarla.
- `premios.check.ts` y `personajes.check.ts`: timón, llaves, cofres, velas y los ocho personajes.
- `respaldo.check.ts`: la copia de seguridad regresa idéntica y no pisa nada sin permiso (solo sobre Postgres).
- `ritmo.check.ts`: cuántas veces pregunta el juego al servidor, para que nadie lo encarezca sin querer.
- `partida.check.ts`: juega con la interfaz tocando solo lo que la guía ilumina, del huevo a la mina, y abre todas las hojas. Con `LIENZO=<carpeta con @napi-rs/canvas>` guarda fotos de las escenas en `/tmp/fotos-fogaril`.
- `red.check.ts`: varias personas a la vez por HTTP contra el servidor de verdad.

Las del servidor (`servidor`, `trampas`, `premios`, `personajes` y `respaldo`) también corren sobre Postgres. La base debe llevar «prueba» en el nombre, porque se vacía en cada una:

```bash
DATABASE_URL=postgres://…/fogaril_prueba npx vitest run --config vitest.config.ts --no-file-parallelism tests/servidor.check.ts tests/trampas.check.ts tests/premios.check.ts tests/personajes.check.ts tests/respaldo.check.ts
```

## Publicarlo

1. Una base Postgres con `supabase/migrations/20261227000000_fogaril.sql` aplicada.
2. Un proyecto de Vercel sobre este repo, con `fogaril` como carpeta raíz, la variable `DATABASE_URL` (en Supabase, la del pooler, puerto 6543) y la función en la misma región que la base. `DB_POOL` dice cuántas conexiones abre cada función (3 si no se pone).
3. En ese proyecto, `VITE_CONTACTO` con el correo o la página de quien publica: sale en «Privacidad y reglas». Fuera de Vercel también `SITE_URL`, para que la imagen salga al compartir el enlace.

`vercel.json` trae dos cosas más. Una visita a `/api` cada seis horas, para que una base gratuita no se duerma por falta de uso (el plan gratis de Vercel solo permite una al día: ahí hay que poner `17 9 * * *`). Y los encabezados de seguridad: la página solo carga y solo habla con su propio sitio. Si algún día se agrega algo de fuera, como estadísticas o una tienda, hay que darle permiso ahí. `node.ts` lee los mismos.

### Cuánto gasta

Lo que se acaba primero en una base gratuita es lo que sale de ella. Medido con 120 personas en un mundo:

| Al hacer esto | Sale de la base |
|---|---|
| Ponerse al día (cada 25 s jugando, 45 s sin tocar nada, 3 min con la pestaña detrás) | 3.6 kB |
| Una tanda de órdenes | 3.6 kB |
| Ver el mapa (cada 40 s) | 8.5 kB |
| Abrir los informes | 5.4 kB |
| Abrir la charla, y luego solo lo nuevo | 19 kB |
| Abrir la clasificación | 21 kB |

Es más o menos 1 MB por hora de juego de cada persona. Con 5 GB al mes, el plan gratis de Supabase alcanza para unas 4 500 horas de juego, unas 150 al día.

## Cuidarlo ya publicado

- **Respaldo:** `node tools/respaldo.ts guarda` baja todo a un archivo comprimido en `respaldos/` (con el juego andando), `revisa <archivo>` dice si está completo y `regresa <archivo>` lo mete en una base vacía. El plan gratis de Supabase no hace copias, así que hay que correrlo seguido: una vez al día basta. El de pago guarda siete días por su cuenta ([Supabase](https://supabase.com/docs/guides/platform/backups)). El archivo trae los datos de la gente: nunca va en el repo.
- **Vigilarlo:** `GET /api` contesta 200 si el servidor y la base están bien, y 503 si la base no responde. Un monitor gratuito que la visite cada cinco minutos avisa por correo si algo se cae.
- **Cómo va:** `node tools/modera.ts gente` dice cuánta gente hay, cuánta vuelve al día 1, 3, 7, 14 y 30, hasta qué Fortaleza llega y cuánto pesa la base. Solo números, sin nombres.
- **Fallas:** si algo truena en el navegador de alguien, el juego lo anota sin decir de quién. `node tools/modera.ts fallos` las junta y las ordena.
- **Versión nueva:** al publicar otra, quien tenga el juego abierto ve «Salió una versión nueva. Toca para cargarla.» No pierde nada.
- **Una marcha que truena** no detiene el mundo: se aparta, su tropa vuelve completa y queda guardada 30 días (documentos `bad`) para ver qué pasó.
- **Abuso:** el servidor frena por llave y por red. Contra un ataque en serio, en Vercel se puede agregar además una regla de Firewall sobre `/api`.
- **Charla:** se cuida sola. Un mensaje que reportan tres personas distintas se quita y su autor calla una hora; una Cordada entera cuenta como una voz. Lo demás, con `tools/modera.ts`.
- **Mundos:** cada uno recibe 180 personas y al llenarse se abre otro. No hay que hacer nada. Quien deja de venir no ocupa lugar para siempre: su ciudad se duerme (a los 3 días si apenas empezaba, a los 14 si ya había avanzado) y ahí llega alguien nuevo. Al volver despierta en otra cumbre con todo lo suyo. Quien llega con el enlace de alguien (`?con=…`, en «Invitar») entra al mundo de esa persona mientras quepa, aunque ya no reciba a nadie más.
- **Limpieza:** la charla se borra a los 5 días, los informes a los 14 y los reportes a los 30. Las cuentas sin contraseña que nadie abre en 90 días se borran completas; con contraseña, nunca.
