# La línea de Fogaril

Guía de estilo del arte del juego. Léela antes de dibujar, renderizar o cambiar cualquier imagen.

![La vara de medir](referencia/dragones.jpg)

**Esta imagen es la vara de medir.** El dueño vio estos dragones el 27 de diciembre de 2026, dijo que le encantaron y
pidió dos cosas: que todo el juego quede igual de pulido y que lo nuevo siga esta misma línea. Los dragones no se
rediseñan. Lo que se agregue se pone al lado de esta imagen y se compara antes de entrar al juego.

## Qué le gusta y qué no

| Sí | No |
|---|---|
| Realismo: escamas, hueso, cuero y piedra que se sienten de verdad | Muñecos redondeados, caricatura, plástico |
| Fantasía medieval: castillos, acero, magia, muertos, monstruos | Armas de fuego, tecnología, ropa moderna |
| Dragones con anatomía de animal, mirada viva y lumbre por dentro | Dragones «de fantasía pero no realistas» |
| Jinetes a caballo o en águila; arponeros; escudo con hacha | Montar en cabra |
| Un juego ligero: pocas tropas y bien hechas | Pantallas cargadas |
| Arte hecho aquí, con estas herramientas | Muse o cualquier generador de imágenes |

Los dragones son el centro: ahí va el mayor detalle. Las tropas se ven de lejos y no necesitan facciones, pero sí buena
silueta, buen material y buena luz.

## Lo que hace que se vea así

1. **Forma primero.** Se esculpe con anatomía: hueso, músculo, piel encima. Nada de esferas pegadas.
2. **Detalle con orden.** Las escamas nacen en el hocico, crecen hacia el lomo y se traslapan en la dirección del
   cuerpo. En la piedra, las hiladas siguen el muro. El detalle nunca es ruido parejo.
3. **Color contenido, un solo acento.** El cuerpo va oscuro y apagado (carbón, vino, pizarra). El color fuerte vive en un
   lugar: la membrana de las alas, la lumbre del pecho, los ojos, un pendón.
4. **Material físico.** Escama con brillo de cera, cuerno con capas, hueso con poros, metal gastado en los filos.
5. **Tres luces.** Clave cálida arriba a la izquierda, contraluz fuerte por detrás y un relleno frío muy bajo. La
   silueta siempre se separa del fondo.
6. **La luz sale de adentro.** Brasas entre las placas, ventanas encendidas, fogariles. Cálida la de los vivos; verde agua
   la de los ahogados.
7. **Fondo de humo.** Penumbra, un resplandor del color del linaje y pavesas nítidas y desenfocadas.
8. **Sin contornos dibujados, sin texto dentro de la imagen y sin degradados de moda.**

## Colores

| Para qué | Color |
|---|---|
| Interfaz oscura (basalto con ciruela) | `#1b1520` `#2a2131` `#3a2e44` |
| Hojas y paneles (bruma clara) | `#ece7f0` `#dcd3e4` |
| Botón principal (cochinilla) | `#b3203c` |
| Cobrar, recompensa (azafrán) | `#e2a32a` |
| Enemigo, exploración (verdigrís) | `#2f8f83` |
| Estandarte propio | grana `#8f1d2c`, oro `#c89a3c`, acero |
| Enemigos | verdigrís, hueso, verde petróleo, luz `#7ff0d0` |

Linajes: **Brasa** (vino, naranja), **Basalto** (piedra, cuernos de carnero, brasa roja), **Tormenta** (azul pizarra,
cuernos largos, luz azul), **Nácar** (hueso y verde agua, alas rotas). Los tonos exactos están en `PALETA`, en `draco.py`.

## Receta de los dragones

| Archivo | Qué hace |
|---|---|
| `fino.py` | Esculpido por campos de distancia, escamas ordenadas, ruido, púas y cuernos |
| `draco.py` | Cabeza, cuello, dientes, colores de cada linaje (`PALETA`) |
| `dragona.py` | Cuerpo, patas, alas, posturas y las cinco etapas (`ETAPAS`) |
| `foto.py` | Materiales (piel, queratina, membrana, ojo), cámara y luces |
| `escena.py` | Arma la dragona y la mueve de postura sin volver a esculpirla |
| `fondo.py` | Humo, resplandor y pavesas detrás del retrato |
| `exporta_dragona.py` | Saca las imágenes del juego |

```
python exporta_dragona.py brasa 3 salida temporal              # las cuatro imágenes
python exporta_dragona.py brasa 3 salida temporal retrato      # solo el retrato
```

Linajes: `brasa`, `basalto`, `tormenta`, `cria`, `nacar`. Etapas: 1 cría, 2 joven, 3 adulta, 4 Gran Dragona, 5 Nácar.

| Imagen | Tamaño | Cámara |
|---|---|---|
| `_retrato` | 800 × 800 con fondo | de frente a la derecha (−34°), casi a nivel, lente 75, apertura 1.4 |
| `_nido` | 720 × 720 sin fondo | echada, desde arriba 26° |
| `_alta` | 960 × 960 sin fondo | erguida, 5° |
| `_vuelo` | 8 cuadros × 3 vistas de 320 | desde arriba 44°, luz a 0.75 |

Valores que no conviene mover: piel fina 0.009 en la cabeza y 0.022 en el cuerpo para retratos (0.017 y 0.042 bastan en
vuelo); revelado «AgX - Punchy» con exposición 0.3; lumbre 0, 0.7, 1.8, 3.6 y 3.0 por etapa.

## Receta de lo demás

| Pieza | Guion | Notas |
|---|---|---|
| Tropas y enemigos | `tropas.py`, `brumarios.py` | Se esculpen con `sdf.py`; materiales en `materiales.py` |
| Hojas de animación | `sprites.py` | 8 cuadros × 3 vistas, cámara a 38°, medidas reales en metros |
| Retratos de tropas | `retratos.py`, `pelo.py` | Mismas tres luces y mismo humo que los dragones |
| Rostros de la historia | `rostros.py`, `gente.py`, `ropa.py` | Yesca y el ahogado, con cara humana realista |
| Personajes para elegir | `guardas.py` | Ocho personas hechas como Yesca y con la luz de los dragones; cada una con su oficio en la ropa |
| Llaves, velas, cofre y timón | `objetos.py` | Oro viejo, cera, madera mojada y percebes; mismas tres luces, sin fondo |
| Portada e iconos | `portada.py`, `basalto.py` | Una sola toma en 3D: la Gran Dragona, el risco, el mar de Bruma y las torres |
| Edificios | `kit.py`, `edificios.py`, `ciudad.py` | Tres tamaños por nivel; cámara a 42°; sol desde arriba a la izquierda |
| Mapa | `mapa.py` | Riscos de basalto que salen de la Bruma |
| Campos de batalla | `campo.py` | Cruz central despejada para que sirvan de pie y acostados |

### Retratos y rostros

- **Encuadre de busto.** De la cabeza al pecho, tres cuartos, casi a nivel y con aire arriba. En la ficha del juego la cara
  debe leerse a 150 px. Los números van en `BUSTO`, en `retratos.py`.
- **Pelo de verdad.** Melena, pelambre, borrega y algas son hebras (`pelo.manto`), no bultos esculpidos. Van muy oscuras: el
  contraluz las aclara solo. En mechones, con `junta` entre 0.4 y 0.6; más junto se vuelve una cuerda. El pelo negro lleva
  además `ior` bajo y una parte `mate`, o la luz de atrás lo vuelve gris.
- **Tela que cuelga.** Pliegues de filo vivo que caen por su peso (`arruga`), orilla gastada y mugre abajo.
- **Cara humana.** Cuerpo base de MakeHuman/MPFB (datos CC0), y encima arrugas esculpidas una por una (`Cara.surco`,
  `Cara.vejez`), venas, pecas, cejas y ojos húmedos. La mirada va hacia quien juega.
- **Vivos y ahogados.** Los vivos llevan luz cálida y fondo brasa; los ahogados, luz verde agua, ojos encendidos, percebes,
  algas y óxido.

```
MPFB_DATA=…/mpfb2/src/mpfb/data PX=640 MUESTRAS=56 python rostros.py yesca salida.webp
PX=640 MUESTRAS=44 python retratos.py carpeta minotauro sabueso
MPFB_DATA=…/mpfb2/src/mpfb/data PX=640 MUESTRAS=56 python guardas.py carpeta cazadora
MUESTRAS=200 python objetos.py carpeta llave cofre timon
```

Los datos de cara y cuerpo no viven en este repo: son los de `mpfb2` (github.com/makehumancommunity/mpfb2), carpeta
`src/mpfb/data`, publicados con licencia CC0.

### Personajes y objetos

- **Un personaje nuevo** se agrega al final de `CARAS`, en `src/core/caras.ts`, y nunca en medio: su lugar en la lista es el
  número que ya está guardado en las cuentas. Son gente que trabaja, de edades, cuerpos y tonos distintos, y ninguno se ve más
  fuerte que otro: escogerlos no da ventaja.
- **Los objetos** tienen que leerse a 24 px: silueta clara, un solo brillo y nada de texto. Las velas se distinguen por su
  altura y sus marcas, no por el color.
- **El timón** gira, así que su luz es pareja alrededor del eje y su aro se monta sobre los gajos, que dibuja el juego.

### Portada

```
PX=1600 MUESTRAS=52 python portada.py escena temporal     # una toma de 1600 × 1500, unos 25 minutos con un núcleo
python portada.py arma temporal                           # recorta la ancha y la de teléfono, y saca los iconos
```

La niebla es volumen de verdad dentro de una malla de lomos; el cielo se pinta con `fondo.humo`. Las luces de la dragona no
tocan la Bruma y el alba no toca a la dragona: así ella conserva su luz de siempre. Con `RECORTE=x0,y0,x1,y1` se mira una
parte a tamaño final sin esperar toda la toma.

Reglas que comparten:

- La luz principal entra siempre por arriba a la izquierda, también en los íconos.
- Los edificios se reconocen por la silueta, sin leer su nombre.
- El fuego que se mueve lo dibuja el juego; en la imagen solo queda la brasa y la luz que echa.
- Las imágenes van en WebP, al tamaño en que se ven (el doble para pantallas nítidas) y no más.

## Antes de aceptar una imagen

1. Ponla junto a `referencia/dragones.jpg`. ¿Parecen del mismo juego?
2. Mírala al tamaño real en un celular. ¿Se entiende en medio segundo?
3. ¿La silueta se separa del fondo?
4. ¿Hay un solo acento de color?
5. ¿Algo se ve de plástico, cortado, flotando o repetido? Se arregla antes de subirla.

## Instalación

Python 3.11 con `bpy==4.5.9`, `numpy`, `scipy`, `scikit-image` y `pillow`. Todo corre en procesador, sin tarjeta gráfica.
Las piezas chicas (`rayos.py`: huevo y recursos; `muros.py`: muros de batalla) solo piden `numpy` y `pillow`.
Con `HILOS=1` por proceso se pueden lanzar tantos a la vez como núcleos haya.
Las tomas largas (portada y suelo de la ciudad) se pintan por franjas y cada una se guarda al terminar: si algo se corta, se
sigue donde iba. `taller.tiras` las une sin que se note la costura.
