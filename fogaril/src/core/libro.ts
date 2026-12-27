/** El libro de Yesca: qué es cada criatura, cómo se le gana y lo que pasó antes. Todo original de Fogaril. */
import { QUESTS } from "./quests.ts";
import type { City, FoeId } from "./types.ts";

export interface Beast { lore: string; how: string }
export const BEASTS: Record<FoeId, Beast> = {
  ahogado: {
    lore: "Gente de los valles. Siguen caminando porque nadie les dijo que ya llegaron. Si uno te tumba, te levantas de su lado.",
    how: "Que no toquen a nadie. Con los arqueros justos caen todos en el camino. Si van a llegar, ponles enfrente un minotauro, que no se deja levantar.",
  },
  sabueso: {
    lore: "Eran los perros del puerto. Se quedaron esperando en el muelle y ahora son niebla con hambre.",
    how: "Rodean tu línea y caen sobre quien tira de lejos. Lleva alabarderos: se quedan junto a tus arqueros y los reciben con el acero por delante.",
  },
  hachero: {
    lore: "Carpinteros de ribera. El escudo es la puerta de su barco y el hacha todavía corta.",
    how: "La flecha se les queda en la madera. Un minotauro no pregunta por el escudo.",
  },
  arponero: {
    lore: "Pescan en la Bruma. A veces pican los vivos.",
    how: "Tiran de lejos y a las águilas les atinan. La caballería los rodea antes de que vuelvan a cargar.",
  },
  nigromante: {
    lore: "Rezaban por los que salían al mar. Leen en voz baja y los caídos se acuerdan de levantarse.",
    how: "Mientras lea, la fila de enfrente no se acaba. Rómpela rápido con minotauros o cáele desde arriba con águilas.",
  },
  gargola: {
    lore: "Vigilaban catedrales que ya están bajo el agua. Nadie les avisó que se acabó el turno.",
    how: "Vuelan por encima de tu línea, directo a arqueros y magos. Las alabardas las bajan.",
  },
  gigante: {
    lore: "Dormía en el fondo desde antes del mar. Lo despertaron los barcos al hundirse, y con el pie izquierdo.",
    how: "Aplasta a la infantería de diez en diez. El fuego de los magos lo derrite. Si no tienes, que tu dragona le caiga en Picado.",
  },
  sargazo: {
    lore: "Contramaestre de Yesca. Le ordenaron no dejar su puesto hasta que ella volviera. Ella no volvió. Él no lo ha dejado.",
    how: "Sube con la quinta Marea y manda en los primeros galeones. Aguanta como barco. Caballeros y minotauros, y tu dragona encima.",
  },
  farera: {
    lore: "Cuidaba el faro del puerto. La noche de la Bruma apagó su luz para que no la encontraran, y oyó encallar a todos.",
    how: "Sube con la Marea quince. Pega de lejos y en grupo: no amontones arqueros. Llega rápido con caballeros.",
  },
  anclas: {
    lore: "Nadie sabe cómo se llamaba. Carga un ancla por cada puerto que hundió.",
    how: "Sube con la Marea veinticinco y espera en los galeones más hondos. Es lento. Desgástalo de camino y remátalo con caballeros.",
  },
  nacar: {
    lore: "La primera dragona, y la de Yesca. Dicen que fue la primera en apagarse. Duerme en el centro del mapa.",
    how: "Nadie puede por su cuenta: cada golpe del mundo entero le baja la misma vida. Magos, caballeros y tu dragona son quienes más le hacen.",
  },
};

export interface Page { id: string; name: string; text: string; /** Qué falta para leerla. */ lock: string; open: (c: City) => boolean }
/** Lo que cuenta Yesca, en orden. */
export const PAGES: readonly Page[] = [
  {
    id: "bruma", name: "Lo que hay que saber", lock: "", open: () => true,
    text: "La Bruma no es niebla. Subió del mar hace cien inviernos, se tragó los valles y no devolvió a nadie entero. Quedaron las montañas y, en cada montaña, un fogaril: una torre con lumbre de dragón. Hasta donde llega esa luz, la Bruma no sube. Se fueron apagando uno por uno. Este es el último huevo y tú eres quien cuida el fuego. Antes fui yo. Luego te cuento cómo me fue.",
  },
  {
    id: "ultima", name: "La última Marea que vi", lock: "Resiste la primera Marea", open: (c) => c.tide.best >= 1,
    text: "Te lo prometí. La última vez que salí a la muralla no subieron desconocidos: subió la tripulación de mi barco, en fila, cada quien en su puesto. Nácar los reconoció antes que yo. Bajó por ellos y no volvió a subir. Esa noche dejé de contar las Mareas.",
  },
  {
    id: "timon", name: "El timón", lock: "Gira el timón de Yesca", open: (c) => c.c.spin >= 1,
    text: "Cuando bajé del barco a buscar ayuda me llevé el timón al hombro, para que no se fueran sin mí. Era una broma. Lo colgué en la torre y desde entonces gira solo por las noches, siempre hacia el mismo lado. Al principio pensé que estaba descompuesto. Ahora creo que allá abajo alguien sigue dando el rumbo.",
  },
  {
    id: "sargazo", name: "El contramaestre", lock: "Resiste la quinta Marea", open: (c) => c.tide.best >= 5,
    text: "Encallamos en la niebla y le ordené a Sargazo que no dejara su puesto hasta que yo volviera con ayuda. No volví. Cien inviernos después sigue pasando lista. Si lo oyes gritar un nombre y nadie contesta, es el mío.",
  },
  {
    id: "nacar", name: "Nácar", lock: "Enfréntate a Nácar", open: (c) => c.c.boss >= 1,
    text: "Dije que se apagó porque era más fácil que decir que la dejé bajar sola. Ahora que la tuviste enfrente, dime una cosa: ¿le brillaban los ojos? Entonces no está apagada. Las perlas que suelta cuando la vencen son de su lumbre. Está repartiendo lo que le queda.",
  },
  {
    id: "farera", name: "La que apagó el faro", lock: "Resiste la Marea quince", open: (c) => c.tide.best >= 15,
    text: "La Farera vio venir nuestras luces entre la Bruma y apagó la suya para que no la encontraran a ella. Se salvó. Nos oyó encallar, un barco tras otro, y no ha vuelto a hablar. La odié mucho tiempo. Luego me acordé de que yo tampoco volví.",
  },
  {
    id: "casa", name: "Abajo", lock: "Cumple el último encargo", open: (c) => c.quest >= QUESTS.length,
    text: "Ya entendí la última página. Nácar no se apagó: se llevó su luz al fondo, para los que no supieron subir. Lleva cien inviernos alumbrándoles. Por eso, si enciendes bastantes torres y miras de noche, abajo se ve un camino. Diles que ya vamos. Las escaleras, ni modo.",
  },
];
/** Lo que se encuentra en las ruinas, en el orden en que se exploran. */
export const RUINS: readonly string[] = [
  "En la pared alguien llevó la cuenta de los días. Se detiene en un número alto y luego dice: “ya no cuento, ya canto”.",
  "Una mesa puesta para nueve. Los platos siguen limpios. La silla más chica está mirando a la ventana.",
  "Encontraron un cuaderno de recetas. Todas llevan ajo. La última dice solo: “con lo que haya”.",
  "Hay una campana sin badajo. Se lo quitaron para que no sonara sola. Tu gente jura que la oyó.",
  "Bajo el piso, cartas atadas con hilo rojo. Todas empiezan igual: “Yesca, si ves luz, soy yo”.",
  "Un telar con la pieza a medias. El dibujo es una dragona blanca rodeada de velas. Falta la cara.",
  "Una escuela. En el pizarrón, una pregunta sin borrar: “¿Qué hace el fuego cuando nadie lo mira?”.",
  "Encontraron remos en lo alto de una montaña. Nadie quiso hacer la pregunta.",
  "Una jaula grande abierta desde adentro. En el suelo, escamas color perla, de las que ya no hay.",
  "Un mapa del valle antes de la Bruma. Hay un camino que baja de la montaña al mar. Alguien lo repasó con el dedo hasta gastarlo.",
  "Un fogaril pequeño, de juguete. Todavía tiene cera. Tu gente lo dejó encendido al salir.",
  "La última página del último libro: “No se apagó. Se guardó. Díganle que la estoy esperando abajo”.",
];
