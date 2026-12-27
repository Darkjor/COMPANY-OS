import type { Army, Bag, BuildingId, Coin, Cost, FoeId, FormId, KnowId, LineId, Res, TroopId, UnitId } from "./types.ts";

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const COINS: readonly Coin[] = ["viv", "mad", "pie", "asc"];
export const RES: readonly Res[] = ["viv", "mad", "pie"];
export const COIN_NAME: Record<Coin, string> = { viv: "Víveres", mad: "Madera", pie: "Piedra", asc: "Ascuas" };

/* ------------------------------------------------------------------ Edificios */

export interface BuildingDef {
  name: string;
  desc: string;
  /** Cuántos se pueden tener. */
  max: number;
  /** Nivel del Hogar que lo permite. */
  hogar: number;
  cost: Partial<Record<Res, number>>;
  /** Peso en tiempo de obra. */
  w: number;
}

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  nido: { name: "Nido", desc: "Aquí duerme tu dragona. Cada nivel le permite crecer dos más y acorta su descanso.", max: 1, hogar: 1, cost: { viv: 110, mad: 90, pie: 170 }, w: 1.2 },
  hogar: { name: "Hogar Mayor", desc: "El fuego de todos. Levanta columnas nuevas de entre la Bruma y permite obras de mayor nivel.", max: 1, hogar: 1, cost: { viv: 90, mad: 180, pie: 180 }, w: 1.5 },
  bancal: { name: "Bancales", desc: "Huertos en escalera sobre la roca. Dan víveres.", max: 4, hogar: 1, cost: { mad: 80, pie: 40 }, w: 0.6 },
  serreria: { name: "Serrería", desc: "Sierra de viento para los pinos de la cumbre. Da madera.", max: 4, hogar: 1, cost: { viv: 50, mad: 30, pie: 50 }, w: 0.6 },
  cantera: { name: "Cantera", desc: "Cortan basalto sin que se caiga la montaña. Da piedra.", max: 4, hogar: 1, cost: { viv: 50, mad: 80 }, w: 0.6 },
  caserio: { name: "Caserío", desc: "Casas encaladas para más gente. Aumenta el aforo de tu tropa.", max: 4, hogar: 1, cost: { viv: 60, mad: 90, pie: 40 }, w: 0.7 },
  patio: { name: "Patio de Armas", desc: "Entrena a tu hueste. Cada nivel la entrena más rápido y abre tropas nuevas.", max: 1, hogar: 1, cost: { viv: 70, mad: 130, pie: 80 }, w: 1 },
  saberes: { name: "Casa de Saberes", desc: "Donde se estudia lo que la Bruma quiso borrar.", max: 1, hogar: 2, cost: { viv: 80, mad: 120, pie: 130 }, w: 1.1 },
  alhondiga: { name: "Alhóndiga", desc: "Guarda más recursos y esconde una parte de los saqueos.", max: 1, hogar: 2, cost: { viv: 40, mad: 110, pie: 80 }, w: 0.8 },
  cura: { name: "Casa de Cura", desc: "Salva a más caídos y les da cama mientras sanan.", max: 1, hogar: 3, cost: { viv: 110, mad: 90, pie: 70 }, w: 0.9 },
  atalaya: { name: "Atalaya", desc: "Ve venir los ataques, espía mejor y alarga el alcance de tu luz.", max: 1, hogar: 3, cost: { viv: 60, mad: 120, pie: 90 }, w: 0.8 },
  baluarte: { name: "Baluarte", desc: "Muralla y ballestones. Aguanta la Marea y a los vecinos ambiciosos.", max: 1, hogar: 4, cost: { viv: 50, mad: 60, pie: 210 }, w: 1 },
};
export const BUILDABLE: readonly BuildingId[] = ["bancal", "serreria", "cantera", "caserio", "patio", "saberes", "alhondiga", "cura", "atalaya", "baluarte"];
export const MAX_LEVEL = 10;
/** Parcelas libres (sin Nido ni Hogar) según el nivel del Hogar. */
export const OPEN_PLOTS = [0, 5, 7, 9, 11, 12, 13, 14, 15, 16, 17] as const;
export const PLOTS = 19;
const COST_GROWTH = 2.02;
/** Segundos de obra para llegar a cada nivel, antes del peso del edificio. */
const BUILD_SECS = [0, 5, 16, 50, 130, 330, 780, 1800, 3900, 8100, 15600] as const;

const nice = (n: number): number => {
  if (n < 100) return Math.round(n / 5) * 5;
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
};
export function buildCost(b: BuildingId, lvl: number): Cost {
  const out: Cost = {};
  for (const r of RES) {
    const base = BUILDINGS[b].cost[r];
    if (base) out[r] = nice(base * COST_GROWTH ** (lvl - 1));
  }
  return out;
}
export const buildSecs = (b: BuildingId, lvl: number): number => Math.max(3, Math.round(BUILD_SECS[lvl]! * BUILDINGS[b].w));

export const PRODUCER: Partial<Record<BuildingId, Res>> = { bancal: "viv", serreria: "mad", cantera: "pie" };
/** Producción por hora de un edificio. */
export const prodAt = (lvl: number): number => (lvl <= 0 ? 0 : Math.round(880 * 1.42 ** (lvl - 1)));
export const houseAt = (lvl: number): number => (lvl <= 0 ? 0 : Math.round(24 * lvl ** 1.5));
export const hearthAt = (lvl: number): number => Math.round(36 + 16 * lvl ** 1.5);
export const storeAt = (lvl: number): number => Math.round(6000 * 1.66 ** lvl);
/** Parte de cada recurso que un saqueo no puede tocar. */
export const vaultAt = (lvl: number): number => Math.round(1500 * 1.66 ** lvl);
export const bedsAt = (lvl: number): number => 14 + Math.round(22 * lvl ** 1.55);
export const wallHpAt = (lvl: number): number => (lvl <= 0 ? 0 : Math.round(900 * 1.52 ** (lvl - 1)));
export const wallDpsAt = (lvl: number): number => (lvl <= 0 ? 0 : Math.round(26 * 1.45 ** (lvl - 1)));
export const litMax = (hogar: number): number => 1 + Math.floor(hogar * 0.8);
export const marchMax = (hogar: number): number => (hogar >= 9 ? 5 : hogar >= 7 ? 4 : hogar >= 5 ? 3 : hogar >= 2 ? 2 : 1);
export const crewsAt = (hogar: number): number => (hogar >= 6 ? 3 : 2);

/* --------------------------------------------------------------------- Tropas */

export type Role = "linea" | "tiro" | "monta" | "apoyo" | "mole" | "aire" | "jefe";
export const ROLE_NAME: Record<Role, string> = { linea: "Línea", tiro: "Tiro", monta: "Monta", apoyo: "Apoyo", mole: "Mole", aire: "Aire", jefe: "Jefe" };

export interface UnitDef {
  name: string;
  one: string;
  role: Role;
  hp: number;
  dps: number;
  /** Alcance en pasos de campo. Más de 4 se considera tiro. */
  rng: number;
  spd: number;
  /** Fracción de daño que detiene. */
  arm: number;
  /** Multiplicadores contra ciertos papeles. */
  vs: Partial<Record<Role, number>>;
  splash?: number;
  heal?: number;
  desc: string;
}
export interface TroopDef extends UnitDef {
  cost: Partial<Record<Res, number>>;
  secs: number;
  room: number;
  load: number;
  patio: number;
  tip: string;
}

export const TROOPS: Record<TroopId, TroopDef> = {
  peon: { name: "Peones", one: "Peón", role: "linea", hp: 62, dps: 7, rng: 1.2, spd: 3.2, arm: 0, vs: {}, cost: { viv: 18, mad: 12 }, secs: 3, room: 1, load: 14, patio: 1, desc: "Gente de azada que aprendió a usarla para otra cosa.", tip: "Baratos. Aguantan al frente mientras los demás hacen daño." },
  hondero: { name: "Honderos", one: "Hondero", role: "tiro", hp: 38, dps: 9, rng: 13, spd: 3, arm: 0, vs: { aire: 1.5, linea: 1.1 }, cost: { viv: 18, mad: 22 }, secs: 4, room: 1, load: 8, patio: 2, desc: "Una honda, una piedra y mucha puntería de pastor.", tip: "Pegan de lejos y tumban aves. Protégelos con una línea al frente." },
  piquero: { name: "Piqueros", one: "Piquero", role: "linea", hp: 98, dps: 9.5, rng: 2.2, spd: 2.8, arm: 0.15, vs: { monta: 1.8, aire: 1.3, jefe: 1.2 }, cost: { viv: 32, mad: 26, pie: 14 }, secs: 6, room: 1, load: 10, patio: 3, desc: "Vara larga y pies firmes.", tip: "Frenan a los lebreles y alcanzan a lo que vuela bajo." },
  cabrero: { name: "Cabreros", one: "Cabrero", role: "monta", hp: 150, dps: 23, rng: 1.5, spd: 6, arm: 0.05, vs: { tiro: 1.8, apoyo: 1.6 }, cost: { viv: 85, mad: 28, pie: 14 }, secs: 12, room: 2, load: 44, patio: 4, desc: "Montan cabras de risco del tamaño de un burro y con peor carácter.", tip: "Rodean la línea y caen sobre los tiradores. Cargan mucho botín." },
  farolero: { name: "Faroleros", one: "Farolero", role: "apoyo", hp: 105, dps: 7, rng: 8, spd: 3, arm: 0, vs: {}, heal: 9, cost: { viv: 60, mad: 55, pie: 28 }, secs: 15, room: 2, load: 6, patio: 5, desc: "Llevan un trozo de fogaril en la punta de un palo.", tip: "Su luz levanta a los heridos cercanos durante la pelea." },
  tronador: { name: "Tronadores", one: "Tronador", role: "tiro", hp: 84, dps: 33, rng: 20, spd: 2.2, arm: 0, vs: { mole: 1.9, jefe: 1.3, aire: 0.6 }, splash: 2.6, cost: { viv: 75, mad: 100, pie: 85 }, secs: 25, room: 3, load: 10, patio: 6, desc: "Culebrina al hombro. El eco tarda en irse.", tip: "El mayor alcance. Revientan moles y grupos apretados." },
  coloso: { name: "Colosos", one: "Coloso", role: "mole", hp: 1150, dps: 64, rng: 2.4, spd: 2, arm: 0.35, vs: { linea: 1.4 }, splash: 2.4, cost: { viv: 110, mad: 150, pie: 560 }, secs: 80, room: 8, load: 80, patio: 8, desc: "Columnas de basalto que se cansaron de estar quietas.", tip: "Un muro que camina. Ponlo delante de todo lo demás." },
  quebranta: { name: "Quebrantahuesos", one: "Quebrantahuesos", role: "aire", hp: 460, dps: 82, rng: 2, spd: 6.5, arm: 0.1, vs: { tiro: 1.5, mole: 1.3, apoyo: 1.4 }, splash: 1.6, cost: { viv: 480, mad: 200, pie: 110 }, secs: 95, room: 6, load: 60, patio: 10, desc: "Buitres barbudos con jinete. Dejan caer rocas y luego preguntan.", tip: "Vuelan sobre la línea. Solo los alcanzan el tiro, las picas y otras aves." },
};
export const TROOP_IDS = Object.keys(TROOPS) as TroopId[];

export const FOES: Record<FoeId, UnitDef> = {
  errante: { name: "Errantes", one: "Errante", role: "linea", hp: 54, dps: 6, rng: 1.2, spd: 2.7, arm: 0, vs: {}, desc: "Marineros que siguen caminando porque nadie les dijo que ya llegaron." },
  arponero: { name: "Arponeros", one: "Arponero", role: "tiro", hp: 44, dps: 9, rng: 12, spd: 2.6, arm: 0, vs: { aire: 1.5, mole: 1.2 }, desc: "Pescan en la Bruma. A veces pican los vivos." },
  lebrel: { name: "Lebreles", one: "Lebrel", role: "monta", hp: 84, dps: 15, rng: 1.4, spd: 6.6, arm: 0, vs: { tiro: 1.7, apoyo: 1.5 }, desc: "Perros flacos hechos de niebla y hambre." },
  quillero: { name: "Quilleros", one: "Quillero", role: "linea", hp: 190, dps: 10, rng: 1.5, spd: 2.2, arm: 0.3, vs: {}, desc: "Su escudo fue la proa de un barco." },
  campanera: { name: "Campaneras", one: "Campanera", role: "apoyo", hp: 130, dps: 5, rng: 9, spd: 2.5, arm: 0, vs: {}, heal: 8, desc: "Tocan y los caídos se acuerdan de levantarse." },
  alcaravan: { name: "Alcaravanes", one: "Alcaraván", role: "aire", hp: 118, dps: 18, rng: 2, spd: 6.4, arm: 0, vs: { tiro: 1.5, apoyo: 1.4 }, desc: "Aves nocturnas que perdieron la noche." },
  varado: { name: "Varados", one: "Varado", role: "mole", hp: 1350, dps: 72, rng: 2.6, spd: 1.8, arm: 0.3, vs: { linea: 1.4 }, splash: 2.4, desc: "Medio barco, medio ballena, todo rencor." },
  sargazo: { name: "Sargazo, el Contramaestre", one: "Sargazo", role: "jefe", hp: 5200, dps: 120, rng: 2.6, spd: 2.4, arm: 0.25, vs: {}, splash: 3, desc: "Sigue dando órdenes a una tripulación que ya no tiene orejas." },
  farera: { name: "La Farera Muda", one: "La Farera Muda", role: "jefe", hp: 21000, dps: 430, rng: 15, spd: 2, arm: 0.2, vs: { aire: 1.5 }, splash: 3.2, desc: "Apagó su faro la noche en que hacía falta." },
  anclas: { name: "Tres Anclas", one: "Tres Anclas", role: "jefe", hp: 98000, dps: 1650, rng: 3, spd: 1.8, arm: 0.35, vs: {}, splash: 3.6, desc: "Una por cada puerto que hundió." },
  nacar: { name: "Nácar, la Dragona Ahogada", one: "Nácar", role: "jefe", hp: 1, dps: 1, rng: 17, spd: 0.6, arm: 0.2, vs: {}, splash: 5, desc: "Fue la primera en apagarse. Ahora respira hacia adentro." },
};
export const FOE_IDS = Object.keys(FOES) as FoeId[];
export const UNITS: Record<UnitId, UnitDef> = { ...TROOPS, ...FOES };
export const isTroop = (u: string): u is TroopId => u in TROOPS;

/** Fuerza de una unidad: sirve para poder, pronósticos y presupuesto de enemigos. */
export const threat = (u: UnitId): number => {
  const d = UNITS[u];
  return Math.sqrt((d.hp / (1 - d.arm)) * (d.dps + (d.heal ?? 0) * 0.8)) * (1 + Math.min(d.rng, 20) * 0.025) * (d.splash ? 1.15 : 1);
};
export const armyThreat = (a: Army): number => {
  let s = 0;
  for (const u in a) s += (a[u as UnitId] ?? 0) * threat(u as UnitId);
  return s;
};
export const armyCount = (a: Army): number => {
  let s = 0;
  for (const u in a) s += a[u as UnitId] ?? 0;
  return s;
};
export const armyRoom = (a: Army): number => {
  let s = 0;
  for (const u in a) if (isTroop(u)) s += (a[u] ?? 0) * TROOPS[u].room;
  return s;
};
export const armyLoad = (a: Army): number => {
  let s = 0;
  for (const u in a) if (isTroop(u)) s += (a[u] ?? 0) * TROOPS[u].load;
  return s;
};

/* ------------------------------------------------------------------- Saberes */

export interface KnowDef { name: string; desc: string; per: number; unit: string; group: "ciudad" | "hueste" | "dragona"; cost: Partial<Record<Res, number>>; w: number }
export const KNOW: Record<KnowId, KnowDef> = {
  bancales: { name: "Riego por goteo", desc: "Más víveres por hora.", per: 0.08, unit: "víveres", group: "ciudad", cost: { mad: 160, pie: 120 }, w: 0.8 },
  sierras: { name: "Doble filo", desc: "Más madera por hora.", per: 0.08, unit: "madera", group: "ciudad", cost: { viv: 140, pie: 140 }, w: 0.8 },
  vetas: { name: "Leer la veta", desc: "Más piedra por hora.", per: 0.08, unit: "piedra", group: "ciudad", cost: { viv: 140, mad: 140 }, w: 0.8 },
  andamios: { name: "Andamios de cuerda", desc: "Obras más rápidas.", per: 0.06, unit: "tiempo de obra", group: "ciudad", cost: { viv: 120, mad: 260, pie: 120 }, w: 1.2 },
  despensa: { name: "Despensa honda", desc: "Más espacio y más recursos a salvo.", per: 0.1, unit: "almacén", group: "ciudad", cost: { mad: 200, pie: 200 }, w: 0.8 },
  disciplina: { name: "Toque de alba", desc: "Entrenas más rápido.", per: 0.07, unit: "tiempo de entreno", group: "hueste", cost: { viv: 220, mad: 160 }, w: 1 },
  temple: { name: "Temple", desc: "Toda tu tropa pega más.", per: 0.06, unit: "ataque", group: "hueste", cost: { viv: 160, mad: 120, pie: 260 }, w: 1.2 },
  corazas: { name: "Corazas de escama", desc: "Toda tu tropa aguanta más.", per: 0.06, unit: "vida", group: "hueste", cost: { viv: 200, mad: 120, pie: 220 }, w: 1.2 },
  punteria: { name: "Ojo de halcón", desc: "La tropa de tiro pega más.", per: 0.07, unit: "daño de tiro", group: "hueste", cost: { viv: 140, mad: 280, pie: 100 }, w: 1.1 },
  herraduras: { name: "Pie de cabra", desc: "Marchas más rápidas.", per: 0.09, unit: "marcha", group: "hueste", cost: { viv: 200, mad: 180 }, w: 0.9 },
  vendajes: { name: "Manos sabias", desc: "Más caídos sobreviven.", per: 0.05, unit: "caídos que se salvan", group: "hueste", cost: { viv: 260, mad: 100, pie: 60 }, w: 1 },
  arrullo: { name: "Canto de cuna", desc: "Tu dragona aprende más.", per: 0.08, unit: "experiencia", group: "dragona", cost: { viv: 280, mad: 80, pie: 80 }, w: 1.1 },
  fuelle: { name: "Fuelle", desc: "Su fuego se recarga antes.", per: 0.07, unit: "recarga de fuego", group: "dragona", cost: { viv: 200, mad: 200, pie: 120 }, w: 1.2 },
  escamas: { name: "Escama sobre escama", desc: "Tu dragona aguanta más y pega más.", per: 0.06, unit: "vida y fuego", group: "dragona", cost: { viv: 200, mad: 80, pie: 280 }, w: 1.2 },
};
export const KNOW_IDS = Object.keys(KNOW) as KnowId[];
export const KNOW_MAX = 5;
const KNOW_ASC = [0, 10, 30, 90, 260, 700] as const;
const KNOW_SECS = [0, 60, 360, 1500, 5400, 15000] as const;
export function knowCost(id: KnowId, lvl: number): Cost {
  const out: Cost = { asc: KNOW_ASC[lvl]! };
  for (const r of RES) {
    const base = KNOW[id].cost[r];
    if (base) out[r] = nice(base * 4.1 ** (lvl - 1));
  }
  return out;
}
export const knowSecs = (id: KnowId, lvl: number): number => Math.round(KNOW_SECS[lvl]! * KNOW[id].w);
/** Nivel de la Casa de Saberes que pide cada nivel de estudio. */
export const knowNeeds = (lvl: number): number => lvl * 2 - 1;

/* ------------------------------------------------------------------- Dragona */

export const DRAGON_MAX = 20;
export const STAGES = [
  { from: 0, name: "Huevo" },
  { from: 1, name: "Cría" },
  { from: 5, name: "Joven" },
  { from: 10, name: "Adulta" },
  { from: 16, name: "Gran Dragona" },
] as const;
export const stageOf = (lvl: number, born = true): number => (!born ? 0 : lvl >= 16 ? 4 : lvl >= 10 ? 3 : lvl >= 5 ? 2 : 1);
export const dragonNeed = (lvl: number): number => Math.round(26 * 1.42 ** (lvl - 1));
export const dragonAtk = (lvl: number): number => Math.round(95 * 1.262 ** (lvl - 1));
export const dragonHp = (lvl: number): number => Math.round(700 * 1.262 ** (lvl - 1));
/** Cuántas celdas de mapa alumbra según su etapa. */
export const LIGHT = [2, 3, 4, 6, 8] as const;
export const ASC_XP = 3;
export const feedFood = (lvl: number): number => nice(60 * 1.36 ** (lvl - 1));
/** Tiempo para sanar por completo. */
export const dragonRest = (nido: number): number => Math.max(12, 34 - nido * 2.2) * MIN;

export const LINES: Record<LineId, { name: string; desc: string; perk: string }> = {
  brasa: { name: "Linaje de Brasa", desc: "Fuego que se queda.", perk: "Aliento con 35% más daño y las llamas arden el doble." },
  basalto: { name: "Linaje de Basalto", desc: "Escama de montaña.", perk: "40% más vida. Su rugido le pone coraza a tu tropa y su aliento frena al enemigo." },
  tormenta: { name: "Linaje de Tormenta", desc: "Relámpago de cumbre.", perk: "Su aliento es un rayo que salta entre grupos y recarga 30% más rápido." },
};

export type SkillId = "aliento" | "rugido" | "picado";
export const SKILLS: Record<SkillId, { name: string; desc: string; cost: number; lvl: number; aim: boolean }> = {
  aliento: { name: "Aliento", desc: "Pasa volando y quema una franja. Toca dónde, arrastra para darle dirección.", cost: 40, lvl: 1, aim: true },
  rugido: { name: "Rugido", desc: "Paraliza a los enemigos y enciende a los tuyos.", cost: 55, lvl: 5, aim: false },
  picado: { name: "Picado", desc: "Cae desde lo alto sobre un punto. Devastador, pero se lastima.", cost: 75, lvl: 10, aim: true },
};
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const FORMS: Record<FormId, { name: string; desc: string }> = {
  muro: { name: "Muro", desc: "La línea y las moles aguantan 14% más, pero avanzan despacio." },
  cuna: { name: "Cuña", desc: "El cuerpo a cuerpo pega 12% más y corre, pero aguanta 7% menos." },
  abanico: { name: "Abanico", desc: "El tiro pega 14% más y llega más lejos; el frente aguanta 7% menos." },
};

/* ------------------------------------------------------------------- Bolsas */

export const emptyBag = (): Bag => ({ viv: 0, mad: 0, pie: 0, asc: 0 });
export const canPay = (bag: Bag, c: Cost): boolean => COINS.every((k) => bag[k] >= (c[k] ?? 0));
export const pay = (bag: Bag, c: Cost): void => {
  for (const k of COINS) bag[k] -= c[k] ?? 0;
};
export const gain = (bag: Bag, c: Cost, f = 1): void => {
  for (const k of COINS) bag[k] += Math.floor((c[k] ?? 0) * f);
};
/** Ascuas para terminar al instante lo que falta. */
export const rushCost = (ms: number): number => (ms <= 20_000 ? 0 : Math.max(1, Math.ceil((ms / MIN) ** 0.86 * 0.9)));
