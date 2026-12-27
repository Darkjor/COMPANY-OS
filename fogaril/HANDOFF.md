# Traspaso

Actualizado el 27 de diciembre de 2026.

## Qué hay

- El juego completo de punta a punta: portada, despertar, ciudad con sus 13 edificios, mapa, marchas, batallas dirigidas, Marea, Nácar, Cordadas, charla, clasificación, informes con repetición, ajustes y cuentas.
- Servidor en Node y como función (`api/index.js`), con memoria o Postgres.
- 44 pruebas en verde; las del servidor también pasan sobre Postgres 16.

## Qué falta

1. **Verlo en un navegador de verdad.** Las pantallas se probaron sobre un DOM simulado y las escenas con un dibujante de prueba: la lógica está comprobada, el acomodo de los paneles no se ha visto. Revisar en 390×844 y en computadora, y medir cuadros por segundo en un teléfono modesto.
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

## Cambios recientes

- El encargo de la Fortaleza nivel 2 va antes del Cuartel nivel 2, porque el Cuartel lo pide. Antes la guía mandaba a una obra bloqueada.
- La guía ilumina también lo que hay que subir antes («Ir»), y tocar un edificio señalado abre la pestaña que toca.
