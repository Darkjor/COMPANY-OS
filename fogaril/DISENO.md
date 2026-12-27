# Diseño de Fogaril

Qué es el juego, por qué está hecho así y qué sigue. Los números mandan en `src/core`; aquí están las ideas que los
sostienen. **Cuenta el final de la historia.**

## La promesa

Una ciudad en lo alto, un mar de niebla que sube de noche y una dragona que crece contigo. Es el juego de estrategia de
navegador de antes, el de entrar un rato, dejar obras andando y volver, con dos cambios:

1. **Las batallas se dirigen.** Tú mandas a la dragona en vivo: su aliento, su rugido y su picado. Si no estás, se pelea sola
   con las mismas reglas.
2. **Nada es azar escondido.** El pronóstico dice quién gana antes de salir. Si dice que pierdes, pierdes.

## Un día de juego

| Cuánto tiempo | Qué se hace |
|---|---|
| Treinta segundos | Cobrar un encargo, poner una obra, mandar una marcha |
| Cinco minutos | Limpiar dos campamentos dirigiendo a la dragona, encender un fogaril, investigar |
| Una noche | Resistir la Marea, pelear con Nácar junto a todo el mundo, defender una torre de la Cordada |
| Varias semanas | Llegar a Gran Dragona, a la Marea 25 y al último encargo |

## Las piezas

- **Ciudad.** 13 edificios de 15 niveles. La Fortaleza abre todo y pide que el resto no se quede atrás. Hay dos cuadrillas de
  obra, y tres desde la Fortaleza 8.
- **Recursos.** Comida, madera, piedra y hierro se producen solos. Las ascuas se ganan jugando y sirven para apurar.
- **Investigación.** 20 saberes en cuatro ramas: ciudad, ejército, magia y dragona. Cuatro de ellos abren tropa nueva.
- **Tropa.** Nueve tipos. Al principio solo porteadores, reclutas y arqueros; los demás llegan con el Cuartel 4, 6, 7, 8, 10
  y 11. Son pocos a propósito.
- **Mapa.** Un solo mundo compartido por 180 personas: campamentos de nivel 1 a 12, ruinas, señoríos, galeones, fogariles y
  ciudades. Solo se llega hasta donde alumbra tu luz. Crece con la dragona, con la Atalaya y con cada fogaril encendido.
- **Marea.** Desde la Fortaleza 4. Oleadas contra la muralla, cada vez más altas, con un capitán cada cinco.
- **Cordadas.** Alianzas de hasta 30: charla, ayuda en las obras, tropa prestada y torres que se cuidan entre varios.
- **Nácar.** Un solo enemigo para todo el mundo, en el centro del mapa. Se le pega entre todos y el premio va según cuánto
  aportó cada quien.

## La dragona

Es el centro del juego. Nace en el primer minuto, le pones nombre y pasa por cuatro etapas: cría (1), joven (5), adulta (10) y
Gran Dragona (16). Al llegar a joven eliges su linaje:

| Linaje | Qué cambia |
|---|---|
| Brasa | Su aliento quema 35% más y las llamas duran el doble |
| Basalto | 40% más vida, y su aliento frena |
| Tormenta | Su aliento salta entre grupos y se recarga 30% más rápido |

No puede ir sola a pelear: acompaña a un ejército. Si cae, descansa en el nido; no se muere.

## Los arqueros

Son baratos y letales a propósito. Con los suficientes, nadie llega a tocarlos. Con uno menos, no vuelve ninguno. En los
primeros días se entrenan casi puros arqueros, y así tiene que ser.

| Campamento | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Arqueros exactos | 50 | 90 | 160 | 280 | 480 | 800 | 1 300 | 2 100 | 3 400 | 5 400 | 8 500 | 13 000 |

Sale de una regla de pánico: si el enemigo alcanza la línea de tiro y no hay infantería en pie, los arqueros huyen y se
pierden todos. Por eso una fila corta de alabarderos baja la cuenta: con el 70% de los arqueros se pierde, y agregando 15% de
alabarderos se gana.

## Quién le gana a quién

| Tropa | Le gana a | Cuídala de |
|---|---|---|
| Porteador | A nadie: carga el botín | Todos |
| Recluta | A nadie en especial: sostiene el frente | Ahogados, nigromantes, gigantes, minotauros, gólems |
| Arquero | A cualquiera que no alcance a llegar | Sabuesos, gárgolas, hacheros, gigantes, caballeros, águilas |
| Alabardero | Sabuesos, gárgolas, caballeros, águilas | Gigantes, minotauros, gólems |
| Caballero | Arqueros, magos, arponeros y los cuatro capitanes | Alabarderos, minotauros |
| Mago | Gigantes, minotauros, gólems, Nácar | Sabuesos, arponeros, gárgolas, caballeros, águilas |
| Minotauro | Casi todo lo que pelea a pie | Magos |
| Gólem | Ahogados, hacheros, reclutas, alabarderos | Magos, minotauros, Nácar |
| Jinete de águila | Arqueros, magos, sabuesos, nigromantes | Alabarderos, arponeros |

La tabla vive en `src/core/contras.ts` y `tests/contras.check.ts` la comprueba peleando. Si un cambio de números rompe una
promesa, la prueba truena.

## Trato justo

- Escudo de 48 horas al empezar y tregua de 4 horas después de perder una defensa.
- Nadie puede atacar a alguien con menos de 35% de su poder, ni pegarle más de tres veces en 24 horas a la misma persona.
- Quien defiende pierde como mucho 60% de su tropa. El Almacén esconde una parte de los recursos.
- La tropa se puede esconder antes de un ataque.
- No hay nada que comprar.

## La historia

Hace cien inviernos la Bruma subió del mar y se tragó los valles. Quedaron cumbres de basalto y, en cada una, un fogaril: una
torre con lumbre de dragón. Hasta donde llega esa luz, la Bruma no sube. Se apagaron una por una. Queda un huevo tibio y
quien juega, que ahora cuida el fuego.

**Yesca**, la guía, lo cuidó antes. Fue capitana de barco. Habla seco, con humor, y esconde algo.

- Los ahogados son la gente de los valles y la tripulación de su propia flota.
- **Sargazo** (Marea 5) era su contramaestre. Ella le ordenó no dejar el puesto hasta que volviera, y no volvió.
- **La Farera Muda** (Marea 15) apagó su faro para que la Bruma no la encontrara. La flota encalló a oscuras.
- **Tres Anclas** (Marea 25) lleva un ancla por cada puerto que hundió.
- **Nácar**, la primera dragona, era la de Yesca. Todos creen que se apagó.

El final: Nácar no se apagó. Se llevó su luz al fondo, para quienes no supieron subir, y lleva cien inviernos alumbrándolos.
Al encender bastantes torres se ve, de noche, un camino que baja.

Se cuenta de a poco: en 51 encargos, en seis páginas del libro de Yesca que se abren jugando y en doce pedazos que aparecen al
explorar ruinas. Quien no quiera leer puede jugar sin perderse nada.

## Lo que sigue

En este orden, una actualización a la vez. Cada una trae algo que hacer, algo que ver y un pedazo de historia.

1. **El camino de abajo.** La escalera que se ve al final de los encargos: expediciones de la Cordada hacia el valle, por pisos,
   con el fuego contado.
2. **Segundo huevo.** Otra dragona, de otro linaje, para cuidar la ciudad cuando la primera sale.
3. **Temporadas.** Mundos que empiezan juntos y terminan, con tabla final y un estandarte para la ciudad.
4. **Guerra de Cordadas.** Un fin de semana peleando por torres, a horas acordadas.
5. **Mercado.** Intercambio de recursos dentro de la Cordada.
6. **Avisos en el teléfono.** «Ya acabó la obra» y «viene alguien», solo si se piden.
7. **Más criaturas y tropa.** De una en una, siempre con alguien a quien le ganan y alguien que les gana.

Antes de agregar cualquiera: ¿se entiende en medio minuto, cabe en un teléfono y no obliga a entrar a una hora?
