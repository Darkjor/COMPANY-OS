# Traspaso

Actualizado el 27 de diciembre de 2026.

## Qué hay

- El juego completo de punta a punta: portada, despertar, ciudad con sus 13 edificios, mapa, marchas, batallas dirigidas, Marea, Nácar, Cordadas, charla, clasificación, informes con repetición, ajustes y cuentas.
- Ocho personajes para elegir (`src/core/caras.ts`), el timón de premios, llaves, cofres y velas (`src/core/premios.ts`).
- Servidor en Node y como función (`api/index.js`), con memoria o Postgres. Todo lo que cuenta se decide ahí, con su propio reloj; el navegador solo dibuja y pide.
- Quién le gana a quién (`src/core/contras.ts`): sale en el Cuartel, en cada sitio del mapa, al armar un ejército y en el libro de Yesca. `tests/contras.check.ts` lo comprueba peleando: si cambias un número de una unidad y alguna promesa deja de cumplirse, la prueba truena.
- El libro de Yesca (`src/core/libro.ts`, pantalla `src/client/ui/libro.tsx`): la historia en siete páginas que se abren jugando, las criaturas y la tropa.
- Pruebas en verde con `npm run revisa`; las del servidor también corren sobre Postgres 16 con `DATABASE_URL`.
- `npm run navegador` juega la primera sesión en Chromium de verdad (teléfono, teléfono acostado, tableta y computadora) hasta ganar la primera batalla, y recorre todas las hojas y el mapa. Truena si hay un error en consola, un botón tapado o fuera de la pantalla, o un texto cortado. Córrelo antes de publicar: las pruebas normales usan un lienzo de mentiras y no ven lo que se dibuja. Con `MOTOR=firefox` y `MOTOR=webkit` hace lo mismo en Firefox y en el motor de Safari.

- `npm run carga` mete a cien personas simuladas (o las que pidas) a construir, pelear y charlar en el mismo servidor, y luego `tools/cuentas.ts` revisa que no falte ni sobre un soldado. Esa misma revisión corre después de cada prueba de `servidor.check.ts`. Con 200 personas a ritmo normal sobre Postgres, la mitad de las respuestas sale en 7 ms o menos; un mundo lleno aguantó 293 peticiones por segundo y en la vida real pide unas 13.

- `npm run varios` abre tres navegadores en el mismo mundo (teléfono, computadora y tableta) y comprueba tocando la pantalla que la gente se encuentra, se ayuda y pelea entre sí.
- `npm run suena` mide cada sonido: que se oiga en la bocina de un teléfono, que no sature y que no truene.

## Qué falta

1. **Medir en teléfonos de verdad.** Las pantallas ya se revisaron en Chromium a 390×844, 844×390, 820×1180 y 1440×900. Falta un teléfono modesto en la mano y Safari.
2. **Dibujos.** El juego ya los espera y mientras usa un sustituto:
   - `ret/`: retratos de todas las tropas y enemigos menos arquero y recluta (usa la figura del campo).
   - `uni/golem`: usa la del gigante en gris.
   - `dra/`: etapas 2 y 4 de los tres linajes (usa la 3).
   - `ciudad/`: niveles que faltan de varios edificios (usa el más cercano).
   - `anexos/yesca`: el retrato de Yesca (usa un icono).
   Se esculpen con Blender (`arte/LINEA.md`) y se publican con `arte/publica.py`, que suma lo nuevo a `src/client/piezas.json`.
   El huevo y los recursos salen de `arte/rayos.py` y los muros de batalla de `arte/muros.py`, solo con numpy y Pillow.
3. **Publicar.** Espera el sí del dueño: base en Supabase y proyecto en Vercel. Pasos en el README.

## Decisiones del dueño

- Los dragones están aprobados y no se rediseñan. Todo lo demás se compara con `arte/referencia/dragones.jpg`.
- Todo el arte se hace aquí, sin generadores de imágenes.
- Fantasía medieval sin armas de fuego. Nada cargado. Arqueros fuertes a propósito.
- Nada del juego viejo que lo inspiró: ni nombre, ni arte, ni textos, ni música.

## Cómo se balancea

- `node tools/contras.ts`: tabla completa de tropa contra tropa, contra criaturas y contra capitanes, con el mismo lugar de cada lado.
- `node tools/campamentos.ts --revisa`: los números exactos de arqueros por nivel (50, 90, 160, 280, 480, 800, 1300, 2100, 3400, 5400, 8500 y 13000). Con uno menos no vuelve nadie, y ningún número menor gana.
- `npm run balance`: cinco días de un jugador automático.

- `tests/ventaja.check.ts`: defender una ciudad pesa más que atacarla, con cualquier Fortaleza de la 4 a la 12.
- `node tools/balance.ts 5 --llaves=30`: qué tanto se adelanta quien abre 30 cofres más cada día.

## Cambios recientes

- Personajes: se escoge al empezar y se cambia en Más → Tu personaje. Quien no escogió recibe uno fijo según su número. Un personaje nuevo va al final de `CARAS`, nunca en medio.
- Timón, llaves, cofres y velas, con las probabilidades a la vista. El sorteo lo hace el servidor y repetir la petición no sortea otra vez. De ahí nunca sale tropa. No hay nada conectado para cobrar.
- Defender pesa más: antes a quien atacaba le bastaba con la mitad de la tropa del otro y la muralla más bien le ayudaba. Ahora necesita entre 1.3 y 2.6 veces (`home`, `atHome` en `war.ts`; `HIGH` y `wallHpAt` en la batalla).
- Se atacó el servidor como quien quiere hacer trampa (`tests/trampas.check.ts`): más de 2 300 peticiones torcidas, órdenes de batalla imposibles y seis personas en desorden. De ahí salió todo esto, ya corregido: se aceptaban linajes inventados, una marcha que tronaba tiraba el mundo entero, recargar la página dejaba repetir una batalla hasta ganarla, y se podían crear cuentas sin freno.
- Una batalla dirigida se empieza una sola vez. Si se recarga la página, sigue donde iba; las órdenes no pueden llegar antes de lo que dura la pelea.
- Ciudades dormidas, aviso de versión nueva, reporte de fallas del navegador y `GET /api` para vigilar: están en «Cuidarlo ya publicado», en el README.
- La base trabaja la mitad: lo que se lee junto viaja en una sola consulta (`over` en `pg.ts`), `Find.pick` trae solo lo que se usa, la charla manda solo lo nuevo y con todo quieto se pregunta cada 25 s y no cada 15. Los números están en el README.
- Encabezados de seguridad escritos una sola vez en `vercel.json`; `node.ts` los lee de ahí.
- Copia de seguridad del juego entero con `tools/respaldo.ts` (se prueba sobre Postgres en `tests/respaldo.check.ts`).
- Tope de 160 MB a lo que ocupan las imágenes en la tarjeta gráfica (`ROOM` en `gl.ts`): se suelta lo que nadie ha dibujado en 12 segundos. `g.img(url)` se pide en cada cuadro y no se guarda.

- Jugar con amistades: «Invitar» da un enlace que lleva al mismo mundo y pone tu Cordada hasta arriba de la lista. En Buscar hay «Alguien», para ir a la ciudad de una persona por su nombre, y se llega igual desde la clasificación, la charla y la lista de la Cordada.
- Quien presta tropa recibe su informe con quién cayó y la repetición; antes la pelea pasaba y nadie le avisaba. También se entera quien tiene un fogaril cuando quieren quitárselo, gane o pierda. El informe de quien defiende separa lo suyo de lo prestado, y en Ejército sale «Vinieron a ayudarte».
- Ya se puede mandar guardia al fogaril de alguien de tu Cordada. Si esa persona se sale, la tropa prestada vuelve sola de su ciudad y de sus fogariles.
- Tambores y golpes casi no se oían en la bocina de un teléfono: ahora llevan cuerpo en los medios. El rugido ya no truena.
- La Cantera es una peña cortada en terrazas y no un montón de cajas. La orilla de las sombras de los edificios ya no se corta en escalones (`ciudad.py sombras` limpia lo que ya estaba dibujado).

- Lo que solo mira (`sync`, mapa, charla, tablas) ya no hace fila por el candado del mundo: se contesta con una foto fija de la base (`Store.look`). Si al mirar algo ya venció, entonces sí pide turno. Las consultas de una petición viajan juntas.
- Cada mundo recibe 180 personas; al llenarse se abre otro solo. Antes se daba por lleno a las 200, pero solo cabían 198 y las siguientes recibían un error.
- Si se pierde la respuesta de una tanda de órdenes o de una batalla, insistir ya no la repite ni deja la pantalla trabada: devuelve lo que pasó.
- Los nombres se apartan de forma única entre mundos (`Tx.claim`). El freno por exceso va por llave y por red, no por el número público de cada quien.
- Reportar un mensaje guarda lo que se dijo de verdad, y tres reportes de gente distinta lo quitan. `tools/modera.ts` para lo demás. Hoja «Privacidad y reglas» en la portada (enlazable con `#privacidad`) y en Ajustes.
- En las batallas contra gente, la tela del rival sale en cardenillo y azul (el tinte vive en el sombreador de `gl.ts`, parámetro `dye`). Con el muro en pie, la tropa se amontona a su lado y ya no lo atraviesa.
- En pantallas anchas la batalla de la puerta corre de izquierda a derecha, con su propio campo (`campo/puerta_l`). Cualquier campo puede tener su versión `_l`.
- Teléfono acostado: portada en dos columnas, hojas a la derecha y avisos que no tapan el texto. Lo decide `roomy()` en `stage.ts`, no solo el ancho.
- Si el teléfono le quita el lienzo al juego, la escena se rehace sola. Si un aparato no alcanza, baja la nitidez, y en Ajustes hay «Ahorrar batería».
- Apurar o detener una obra dice cuál es, no su lugar en la fila: antes, si algo terminaba justo al tocarlo, salía un error o se cobraba la siguiente.
- Se vio en un navegador de verdad por primera vez y salió esto, ya corregido: la ciudad quedaba tapada por el velo de Bruma (el sombreador lo pintaba opaco); en computadora las hojas largas dejaban el botón fuera de la pantalla; las cifras de recursos no cabían en el teléfono; y la hoja de Nácar leía al revés los intentos (el servidor manda los que quedan), así que nadie podía pelear con ella.
- Balance: las alabardas escoltan a los arqueros y bajan lo que vuela, el cuerpo a cuerpo alcanza a medias a lo que vuela, y el fuego de los magos derrite minotauros, gólems y gigantes. Antes un jinete de águila limpiaba campamentos enteros sin que lo tocaran y nadie le ganaba al minotauro.
- La dragona ya no puede ir sola: esa pelea se perdía en el acto.
- Al atacar una ciudad que ya vio un halcón, sale un pronóstico con lo que vio.

- El encargo de la Fortaleza nivel 2 va antes del Cuartel nivel 2, porque el Cuartel lo pide. Antes la guía mandaba a una obra bloqueada.
- La guía ilumina también lo que hay que subir antes («Ir»), y tocar un edificio señalado abre la pestaña que toca.
