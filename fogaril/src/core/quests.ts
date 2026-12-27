/** Encargos de Yesca: la cadena que enseña el juego y los tres de cada día. */
import { BUILDINGS, KNOW, stageOf, TROOPS } from "./data.ts";
import type { Army, BuildingId, City, Cost, Counters, Items, KnowId, TroopId } from "./types.ts";

export type Goal =
  | { k: "hatch" }
  | { k: "b"; b: BuildingId; l: number }
  | { k: "have"; u: TroopId; n: number }
  | { k: "c"; c: keyof Counters; n: number }
  | { k: "know"; id: KnowId; l: number }
  | { k: "dragon"; l: number }
  | { k: "line" }
  | { k: "lit"; n: number }
  | { k: "tide"; n: number };
export interface Quest { id: string; name: string; say: string; goal: Goal; gift: Cost; it?: Items; xp?: number; troops?: Army; go: string }

const q = (id: string, name: string, say: string, goal: Goal, gift: Cost, go: string, extra: Partial<Quest> = {}): Quest => ({ id, name, say, goal, gift, go, ...extra });
const b = (x: BuildingId, l: number): Goal => ({ k: "b", b: x, l });
const c = (x: keyof Counters, n: number): Goal => ({ k: "c", c: x, n });

export const QUESTS: readonly Quest[] = [
  q("huevo", "Está tibio", "Cien inviernos y sigue tibio. Pon la mano, anda. Y piensa un nombre, que a los dragones no se les llama “oye”.", { k: "hatch" }, { com: 600, mad: 600, asc: 10 }, "nido"),
  q("granja1", "Una boca más", "Una dragona come. Tú también. Empieza por la Granja.", b("granja", 1), { com: 500, mad: 400 }, "b:granja"),
  q("aserradero1", "Leña y vigas", "Todo lo que hay aquí se hizo con madera. Lo que falta, también.", b("aserradero", 1), { mad: 600, pie: 300 }, "b:aserradero"),
  q("cuartel1", "Gente con espada", "Abajo se oyen pasos. Levanta el Cuartel antes de que se oigan aquí.", b("cuartel", 1), { com: 700, mad: 400, hie: 400 }, "b:cuartel"),
  q("reclutas", "Treinta voluntarios", "Bueno, voluntarios. Entrena treinta reclutas y no les digas a dónde van.", { k: "have", u: "recluta", n: 30 }, { com: 600, hie: 300, asc: 10 }, "tropa:recluta"),
  q("primer", "Bautizo de fuego", "Ya están en la puerta. Sal con los reclutas y con ella. Tú le dices dónde soplar.", c("gate", 1), { com: 900, mad: 900, asc: 15 }, "puerta", { xp: 25 }),
  q("fort2", "Una fortaleza de verdad", "Cuando la Fortaleza crece, crece todo. Súbela.", b("fortaleza", 2), { com: 1500, mad: 1500, pie: 1000, asc: 20 }, "b:fortaleza"),
  q("cuartel2", "Los de la muralla", "Los reclutas aguantan. Pero los que ganan guerras tiran desde lejos. Sube el Cuartel.", b("cuartel", 2), { com: 1200, mad: 1500 }, "b:cuartel"),
  q("arqueros50", "Cincuenta, no cuarenta y nueve", "Con cincuenta arqueros arrasas un campamento de nivel 1 sin perder a nadie. Con cuarenta y nueve no vuelve ninguno. No me preguntes cómo lo sé.", { k: "have", u: "arquero", n: 50 }, { com: 900, mad: 1100, asc: 15 }, "tropa:arquero"),
  q("arrasa", "Haz la cuenta", "Abajo hay un campamento de nivel 1. Mándalos y mira el pronóstico antes de salir: te dice cuántos vuelven.", c("camp", 1), { com: 1200, mad: 1200, hie: 300, asc: 15 }, "camp:1"),
  q("cantera1", "Piedra sobre piedra", "La montaña es de basalto. Aprovéchala antes de que se nos caiga encima.", b("cantera", 1), { pie: 900, mad: 400 }, "b:cantera"),
  q("mina1", "Hacia abajo", "Hierro para las espadas. No caven demasiado hondo: ahí empieza ella.", b("mina", 1), { hie: 700, com: 400 }, "b:mina"),
  q("casas1", "Techos", "Tienes más gente que camas. Eso acaba mal o en boda.", b("casas", 1), { com: 1200, mad: 800 }, "b:casas"),
  q("academia1", "Libros mojados", "Los rescataron del agua página por página. Dales un techo y aprende algo.", b("academia", 1), { com: 1000, mad: 1000, hie: 500 }, "b:academia"),
  q("tiro1", "La mano firme", "Lo primero que investiga cualquiera con sentido común: que las flechas lleguen.", { k: "know", id: "arqueria", l: 1 }, { mad: 1600, hie: 600, asc: 15 }, "know:arqueria"),
  q("porta", "Los que cargan", "Un arquero trae lo que le cabe en el carcaj. Lleva porteadores y trae el campamento entero.", { k: "have", u: "porteador", n: 20 }, { com: 1500, mad: 1000 }, "tropa:porteador"),
  q("fogaril1", "Enciende el primero", "Hay torres apagadas por todas partes: los fogariles. Cada una que enciendes le quita suelo a la Bruma y te da de comer.", { k: "lit", n: 1 }, { com: 2000, mad: 2000, pie: 1500, asc: 25 }, "beacon", { xp: 40 }),
  q("feed1", "Dragona con hambre", "Come cada dos horas y crece con cada bocado. Como todas las crías, no da las gracias.", c("feed", 1), { com: 1500, asc: 10 }, "nido"),
  q("ruina1", "Lo que quedó", "Allá abajo hay una torre partida. Ve y dime qué encuentras. Yo ya no bajo escaleras.", c("ruin", 1), { pie: 1500, hie: 1000, asc: 25 }, "ruin"),
  q("fort3", "Tres pisos", "Se ve desde el valle. Es lo bueno y lo malo.", b("fortaleza", 3), { com: 3000, mad: 3000, pie: 2500, hie: 1200, asc: 25 }, "b:fortaleza"),
  q("timon", "Lo único que salvé", "Es el timón de mi barco. Lo colgué en la torre y sigue buscando el rumbo. Gíralo una vez al día: siempre trae algo.", c("spin", 1), { com: 1500, mad: 1500 }, "timon", { it: { llave: 1 } }),
  q("cofre", "Lo que sube la Marea", "La Bruma devuelve cofres de los barcos que se tragó. Las llaves, en cambio, las guardé yo. Abre uno.", c("chest", 1), { com: 1500, hie: 800 }, "cofre", { it: { v5: 3 } }),
  q("vela", "Una vela menos", "A bordo medíamos las guardias con velas marcadas. Enciende una junto a una obra y verás cómo corre.", c("vela", 1), { mad: 1500, pie: 1500, asc: 10 }, "vela", { it: { v15: 1 } }),
  q("nido2", "Más nido", "Ya no cabe en el cesto. Tu dragona solo puede crecer lo que crezca su Nido.", b("nido", 2), { com: 2500, pie: 1800 }, "b:nido"),
  q("arqueros90", "Noventa", "El nivel 2 pide noventa. Tienen sabuesos: corren mucho y no saludan.", c("campL", 2), { com: 3000, mad: 3500, asc: 20 }, "camp:2"),
  q("almacen1", "Bajo llave", "Un vecino con hambre es peor que la Bruma. Lo que escondas en el Almacén no te lo quita nadie.", b("almacen", 1), { com: 2500, mad: 2500, pie: 1500 }, "b:almacen"),
  q("atalaya1", "Ojos en el aire", "Los halcones ven quién vive dónde y qué esconde. Úsalos antes de meterte en líos.", b("atalaya", 1), { com: 2500, mad: 2000 }, "b:atalaya"),
  q("scout1", "Mira antes", "Manda un halcón a un vecino. Nada de saludar: solo mirar.", c("scout", 1), { com: 2000, hie: 1500, asc: 20 }, "scout"),
  q("enfer1", "Vendas", "Sin Enfermería, quien cae no vuelve. Con ella, algunos sí.", b("enfermeria", 1), { com: 3500, mad: 2000 }, "b:enfermeria"),
  q("dragona5", "Dejó de ser cría", "Anoche tiró una pared bostezando. En el nivel 5 se le ve el linaje.", { k: "dragon", l: 5 }, { com: 5000, asc: 40 }, "nido"),
  q("linaje", "De quién es hija", "Brasa, Basalto o Tormenta. Mírale los ojos antes de elegir.", { k: "line" }, { com: 4000, pie: 4000, hie: 3000, asc: 30 }, "nido"),
  q("fort4", "Murallas", "Con cuatro pisos ya tienes algo que perder. Toca amurallar.", b("fortaleza", 4), { com: 6000, mad: 6000, pie: 6000, hie: 3000, asc: 30 }, "b:fortaleza"),
  q("muralla1", "Que se cansen", "Cada piedra de la Muralla es una hora más de sueño.", b("muralla", 1), { pie: 5000, hie: 2500, asc: 20 }, "b:muralla"),
  q("marea1", "La primera Marea", "Sube de noche y en silencio. Aguanta la primera y te cuento en el libro lo que vi en la última.", { k: "tide", n: 1 }, { com: 5000, mad: 5000, asc: 40 }, "marea", { xp: 120 }),
  q("arqueros160", "Ciento sesenta", "El nivel 3. Mismo truco, más flechas.", c("campL", 3), { com: 6000, mad: 7000, hie: 2500, asc: 25 }, "camp:3"),
  q("alabarda", "Acero largo", "Los sabuesos odian las alabardas. Con razón.", { k: "have", u: "alabardero", n: 40 }, { com: 6000, hie: 4000, asc: 20 }, "tropa:alabardero"),
  q("lit3", "Tres luces", "Con tres fogariles encendidos ya se ve el camino al puerto. Lo que queda del puerto.", { k: "lit", n: 3 }, { com: 9000, mad: 9000, pie: 7000, hie: 5000, asc: 40 }, "beacon"),
  q("cordada", "Nadie sube solo", "Únete a una Cordada o funda la tuya. En la montaña, el que va solo es el que se cae.", c("send", 1), { com: 8000, mad: 8000, asc: 50 }, "cordada"),
  q("fort6", "Seis pisos", "Desde arriba se ve el Último Farol. Hacía años que nadie subía tanto.", b("fortaleza", 6), { com: 20000, mad: 20000, pie: 18000, hie: 11000, asc: 60 }, "b:fortaleza"),
  q("caballeros", "Al galope", "Tuvimos caballería. Luego tuvimos hambre. Ahora podemos volver a tener caballería.", { k: "have", u: "caballero", n: 30 }, { com: 16000, hie: 12000, asc: 40 }, "tropa:caballero"),
  q("camp5", "Cuatrocientos ochenta", "El nivel 5. Llévala a ella y te ahorras la mitad de las flechas.", c("campL", 5), { com: 18000, mad: 18000, hie: 9000, asc: 50 }, "camp:5"),
  q("senorio1", "Señores de la guerra", "No todos los vivos son amigos. Hay señoríos que viven de cobrar por pasar. Cóbrales tú.", c("hold", 1), { com: 25000, mad: 25000, pie: 20000, hie: 15000, asc: 80 }, "hold"),
  q("dragona10", "Sombra grande", "Cuando pasa volando se callan los pájaros. Aprende a caer en Picado.", { k: "dragon", l: 10 }, { com: 30000, asc: 100 }, "nido"),
  q("marea5", "Quinta Marea", "Con la quinta viene Sargazo. Fue contramaestre mío. No le guardes respeto.", { k: "tide", n: 5 }, { com: 25000, mad: 25000, pie: 25000, hie: 18000, asc: 90 }, "marea"),
  q("magos", "Fuego prestado", "Aprendieron mirando a las dragonas. No les digas que se nota.", { k: "have", u: "mago", n: 40 }, { com: 30000, mad: 20000, pie: 15000, asc: 60 }, "tropa:mago"),
  q("fort9", "Nueve pisos", "La Bruma ya no llega a la puerta. Ahora nos toca bajar a buscarla.", b("fortaleza", 9), { com: 90000, mad: 90000, pie: 85000, hie: 60000, asc: 120 }, "b:fortaleza"),
  q("nacar1", "La que se apagó", "En el centro del mapa duerme Nácar. Fue la primera dragona. Fue la mía. Ve con todos los que puedas.", c("boss", 1), { com: 60000, mad: 60000, pie: 60000, hie: 45000, asc: 150 }, "nacar"),
  q("golems", "Montaña que camina", "Si la piedra se cansó de estar quieta, que al menos camine para nosotros.", { k: "have", u: "golem", n: 20 }, { com: 60000, pie: 90000, hie: 50000, asc: 100 }, "tropa:golem"),
  q("camp8", "Dos mil cien", "El nivel 8. Aquí las flechas ya no bastan: lleva quien aguante al frente.", c("campL", 8), { com: 90000, mad: 90000, hie: 60000, asc: 120 }, "camp:8"),
  q("dragona16", "Gran Dragona", "Ya no cabe en ninguna historia que yo sepa contar.", { k: "dragon", l: 16 }, { com: 150000, pie: 100000, asc: 250 }, "nido"),
  q("aguilas", "Primero convencer al águila", "Treinta jinetes. Treinta águilas. Sesenta opiniones.", { k: "have", u: "aguila", n: 30 }, { com: 150000, hie: 90000, asc: 150 }, "tropa:aguila"),
  q("marea15", "Lo que alumbraba el faro", "Con la quince sube la Farera. Apagó su luz la noche en que hacía falta. Yo la vi hacerlo.", { k: "tide", n: 15 }, { com: 180000, mad: 180000, pie: 180000, hie: 130000, asc: 250 }, "marea"),
  q("fort12", "Doce pisos", "Hay quien dice que así de alta era la primera ciudad. La que está abajo.", b("fortaleza", 12), { com: 500000, mad: 500000, pie: 480000, hie: 330000, asc: 300 }, "b:fortaleza"),
  q("final", "Guardafuegos", "Enciende nueve fogariles y mira hacia abajo de noche. Eso que se ve no es la Bruma. Es el camino a casa.", { k: "lit", n: 9 }, { com: 700000, mad: 700000, pie: 700000, hie: 500000, asc: 600 }, "beacon"),
];

/** Cuánto lleva y cuánto pide un encargo. */
export function questAt(x: City, g: Goal): [number, number] {
  switch (g.k) {
    case "hatch": return [x.dragon.born ? 1 : 0, 1];
    case "b": return [x.b[g.b], g.l];
    case "have": return [(x.troops[g.u] ?? 0) + (x.hurt[g.u] ?? 0), g.n];
    case "c": return [x.c[g.c], g.n];
    case "know": return [x.know[g.id] ?? 0, g.l];
    case "dragon": return [x.dragon.born ? x.dragon.lvl : 0, g.l];
    case "line": return [x.dragon.line ? 1 : 0, 1];
    case "lit": return [x.lit.length, g.n];
    case "tide": return [x.tide.best, g.n];
  }
}
export const questDone = (x: City, y: Quest): boolean => {
  const [a, n] = questAt(x, y.goal);
  return a >= n;
};
export function goalText(g: Goal): string {
  switch (g.k) {
    case "hatch": return "Despierta a tu dragona";
    case "b": return `${BUILDINGS[g.b].name} nivel ${g.l}`;
    case "have": return `Ten ${g.n} ${(g.n === 1 ? TROOPS[g.u].one : TROOPS[g.u].name).toLowerCase()} en casa`;
    case "know": return `Investiga ${KNOW[g.id].name} nivel ${g.l}`;
    case "dragon": return `Tu dragona en nivel ${g.l}`;
    case "line": return "Elige el linaje de tu dragona";
    case "lit": return g.n === 1 ? "Enciende un fogaril" : `Ten ${g.n} fogariles encendidos`;
    case "tide": return g.n === 1 ? "Resiste la primera Marea" : `Resiste la Marea ${g.n}`;
    case "c": {
      const t: Partial<Record<keyof Counters, string>> = {
        gate: "Defiende la puerta", camp: g.n === 1 ? "Arrasa un campamento" : `Arrasa ${g.n} campamentos`, campL: `Arrasa un campamento de nivel ${g.n}`, feed: "Dale de comer a tu dragona", ruin: "Explora unas ruinas",
        scout: "Manda un halcón a explorar", hold: "Vence a un señorío", boss: "Ataca a Nácar", send: "Únete a una Cordada o funda una", pvp: "Vence a otra ciudad", skill: `Usa ${g.n} habilidades en batalla`,
        spin: "Gira el timón de Yesca", chest: "Abre un cofre hundido", vela: "Enciende una vela junto a un trabajo",
      };
      return t[g.c] ?? "";
    }
  }
}

/* ------------------------------------------------------------------- diarios */

/** Día de juego: cambia a medianoche del centro de México (UTC−6). */
export const dayOf = (now: number): number => Math.floor((now - 6 * 3_600_000) / 86_400_000);
/** A qué hora empieza el día que sigue. */
export const nextDay = (now: number): number => (dayOf(now) + 1) * 86_400_000 + 6 * 3_600_000;
export interface Daily { name: string; c: keyof Counters; n: number; gift: Cost }
export function DAILY(x: City): Daily[] {
  const f = Math.max(1, x.b.fortaleza);
  const g = Math.round(1800 * 1.36 ** (f - 1));
  const third: Daily = stageOf(x.dragon.lvl, x.dragon.born) >= 1 && x.day.d % 2 === 0
    ? { name: "Dale de comer a tu dragona dos veces", c: "feed", n: 2, gift: { com: g, asc: 12 + f * 2 } }
    : { name: "Usa 6 habilidades de tu dragona en batalla", c: "skill", n: 6, gift: { hie: g, asc: 12 + f * 2 } };
  return [
    { name: "Arrasa 5 campamentos", c: "camp", n: 5, gift: { com: g, mad: g, asc: 15 + f * 2 } },
    { name: `Entrena ${20 * f} unidades`, c: "train", n: 20 * f, gift: { com: g, hie: Math.round(g / 2), asc: 10 + f } },
    third,
  ];
}
export const dailyAt = (x: City, d: Daily): number => Math.max(0, x.c[d.c] - x.day.base[d.c]);
export const dailyDone = (x: City, d: Daily): boolean => dailyAt(x, d) >= d.n;
