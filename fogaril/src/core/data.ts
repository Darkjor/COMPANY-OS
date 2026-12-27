import type { Army, Bag, BuildingId, City, Coin, Cost, FoeId, FormId, KnowId, LineId, Res, TroopId, UnitId } from "./types.ts";

export const SEC = 1000;
export const MIN = 60_000;
export const HOUR = 3_600_000;
export const COINS: readonly Coin[] = ["com", "mad", "pie", "hie", "asc"];
export const RES: readonly Res[] = ["com", "mad", "pie", "hie"];
export const COIN_NAME: Record<Coin, string> = { com: "Comida", mad: "Madera", pie: "Piedra", hie: "Hierro", asc: "Ascuas" };

const nice = (n: number): number => {
  if (n < 100) return Math.round(n / 5) * 5;
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
};

/* ------------------------------------------------------------------ Edificios */

export interface BuildingDef {
  name: string;
  desc: string;
  /** Nivel de la Fortaleza que lo permite. */
  fort: number;
  cost: Partial<Record<Res, number>>;
  /** Peso en tiempo de obra. */
  w: number;
}
export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  nido: { name: "Nido", desc: "La torre rota donde duerme tu dragona. Cada nivel le permite crecer dos más y acorta su descanso.", fort: 1, cost: { com: 120, mad: 90, pie: 160 }, w: 1.2 },
  fortaleza: { name: "Fortaleza", desc: "El corazón de la ciudad. Ningún otro edificio puede pasar de su nivel.", fort: 1, cost: { com: 100, mad: 190, pie: 210, hie: 60 }, w: 1.5 },
  granja: { name: "Granja", desc: "Terrazas de trigo y corrales al abrigo de la muralla. Da comida.", fort: 1, cost: { mad: 90, pie: 40 }, w: 0.7 },
  aserradero: { name: "Aserradero", desc: "La sierra del arroyo no para ni de noche. Da madera.", fort: 1, cost: { com: 60, pie: 50, hie: 20 }, w: 0.7 },
  cantera: { name: "Cantera", desc: "Sillares de basalto cortados a cuña y paciencia. Da piedra.", fort: 1, cost: { com: 60, mad: 90 }, w: 0.7 },
  mina: { name: "Mina", desc: "Un túnel que baja hacia donde la Bruma no llega. Da hierro.", fort: 1, cost: { com: 70, mad: 90, pie: 30 }, w: 0.7 },
  casas: { name: "Casas", desc: "Más techos, más gente. Aumenta cuánta tropa puedes mantener.", fort: 1, cost: { com: 70, mad: 110, pie: 50 }, w: 0.8 },
  cuartel: { name: "Cuartel", desc: "Aquí se entrena tu ejército. Cada nivel lo hace más rápido y abre tropas nuevas.", fort: 1, cost: { com: 80, mad: 130, pie: 70, hie: 40 }, w: 1 },
  academia: { name: "Academia", desc: "Libros salvados del agua. Aquí se investigan las mejoras de la ciudad, el ejército y la dragona.", fort: 2, cost: { com: 90, mad: 130, pie: 120, hie: 40 }, w: 1.1 },
  almacen: { name: "Almacén", desc: "Guarda más recursos y esconde una parte de los saqueos.", fort: 2, cost: { com: 40, mad: 130, pie: 90 }, w: 0.8 },
  enfermeria: { name: "Enfermería", desc: "Salva a más caídos y les da cama mientras sanan.", fort: 3, cost: { com: 130, mad: 90, pie: 70 }, w: 0.9 },
  atalaya: { name: "Atalaya", desc: "Sus halcones exploran el mapa y avisan de los ataques que vienen.", fort: 3, cost: { com: 60, mad: 130, pie: 100 }, w: 0.8 },
  muralla: { name: "Muralla", desc: "Piedra, almenas y ballestas de torre. Aguanta la Marea y a los vecinos ambiciosos.", fort: 4, cost: { mad: 70, pie: 260, hie: 60 }, w: 1.1 },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];
export const MAX_LEVEL = 15;
const COST_GROWTH = 1.86;
/** Segundos de obra para llegar a cada nivel, antes del peso del edificio. */
const BUILD_SECS = [0, 4, 15, 60, 210, 720, 2100, 4800, 9600, 16500, 27000, 42000, 64000, 93000, 130000, 180000] as const;

export function buildCost(b: BuildingId, lvl: number): Cost {
  const out: Cost = {};
  for (const r of RES) {
    const base = BUILDINGS[b].cost[r];
    if (base) out[r] = nice(base * COST_GROWTH ** (lvl - 1));
  }
  return out;
}
export const buildSecs = (b: BuildingId, lvl: number): number => Math.max(3, Math.round(BUILD_SECS[lvl]! * BUILDINGS[b].w));
/** Nivel de Fortaleza que pide cada nivel de un edificio. */
export const fortNeed = (b: BuildingId, lvl: number): number => (b === "fortaleza" ? 0 : Math.max(BUILDINGS[b].fort, lvl));
/** La Fortaleza pide que el resto de la ciudad no se quede atrás. */
export const FORT_NEEDS: Record<number, [BuildingId, number][]> = {
  2: [["granja", 1], ["aserradero", 1]],
  3: [["cuartel", 2], ["casas", 2]],
  4: [["academia", 2], ["nido", 2]],
  5: [["almacen", 3], ["cuartel", 4]],
  6: [["muralla", 3], ["casas", 5]],
  7: [["atalaya", 4], ["academia", 6]],
  8: [["enfermeria", 5], ["nido", 6]],
  9: [["muralla", 7], ["cuartel", 8]],
  10: [["academia", 9], ["casas", 9]],
  11: [["almacen", 10], ["muralla", 9]],
  12: [["cuartel", 11], ["nido", 10]],
  13: [["academia", 12], ["atalaya", 11]],
  14: [["muralla", 13], ["enfermeria", 12]],
  15: [["academia", 14], ["cuartel", 14]],
};

export const PRODUCER: Partial<Record<BuildingId, Res>> = { granja: "com", aserradero: "mad", cantera: "pie", mina: "hie" };
export const MAKER: Record<Res, BuildingId> = { com: "granja", mad: "aserradero", pie: "cantera", hie: "mina" };
/** Producción por hora de un edificio. */
export const prodAt = (r: Res, lvl: number): number => (lvl <= 0 ? 0 : Math.round((r === "com" ? 1500 : r === "mad" ? 1400 : r === "pie" ? 1100 : 900) * 1.33 ** (lvl - 1)));
/** Lo poco que da la fortaleza por sí sola. */
export const baseProd = 300;
export const houseAt = (lvl: number): number => (lvl <= 0 ? 0 : Math.round((70 * lvl ** 2.02) / 10) * 10);
export const fortRoom = (lvl: number): number => Math.round((90 + 26 * lvl ** 1.7) / 10) * 10;
export const storeAt = (lvl: number): number => nice(9000 * 1.62 ** lvl);
/** Parte de cada recurso que un saqueo no puede tocar. */
export const vaultAt = (lvl: number): number => nice(1800 * 1.6 ** lvl);
/** Caídos que se salvan, de 0 a 1. */
export const saveAt = (lvl: number): number => 0.1 + 0.03 * lvl;
export const bedsAt = (lvl: number): number => 20 + Math.round((60 * lvl ** 1.95) / 10) * 10;
/** Un ejército del tamaño de quien la levantó tarda de diez a quince segundos en abrirla. */
export const wallHpAt = (lvl: number): number => (lvl <= 0 ? 0 : Math.round(20_800 * 1.5 ** (lvl - 1)));
export const wallDpsAt = (lvl: number): number => (lvl <= 0 ? 0 : Math.round(60 * 1.46 ** (lvl - 1)));
export const litMax = (fort: number): number => 1 + Math.floor(fort * 0.7);
export const marchMax = (fort: number): number => (fort >= 12 ? 6 : fort >= 9 ? 5 : fort >= 7 ? 4 : fort >= 4 ? 3 : fort >= 2 ? 2 : 1);
export const crewsAt = (fort: number): number => (fort >= 8 ? 3 : 2);
/** Aspecto del edificio según su nivel: 1, 2 o 3. */
export const tierOf = (lvl: number): number => (lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1);

/* --------------------------------------------------------------------- Tropas */

export type Role = "carga" | "linea" | "tiro" | "monta" | "apoyo" | "mole" | "aire" | "jefe";
export const ROLE_NAME: Record<Role, string> = { carga: "Carga", linea: "Infantería", tiro: "Distancia", monta: "Montura", apoyo: "Apoyo", mole: "Gigante", aire: "Vuelo", jefe: "Capitán" };

export interface UnitDef {
  name: string;
  one: string;
  role: Role;
  hp: number;
  dps: number;
  /** Alcance en pasos de campo. Más de 4 se considera a distancia. */
  rng: number;
  spd: number;
  /** Fracción de daño que detiene. */
  arm: number;
  /** Multiplicadores contra ciertos papeles. */
  vs: Partial<Record<Role, number>>;
  /** Parte de la armadura ajena que ignora. */
  pierce?: number;
  splash?: number;
  heal?: number;
  desc: string;
}
export interface TroopDef extends UnitDef {
  cost: Partial<Record<Res, number>>;
  secs: number;
  room: number;
  load: number;
  cuartel: number;
  know?: KnowId;
  tip: string;
}

export const TROOPS: Record<TroopId, TroopDef> = {
  porteador: { name: "Porteadores", one: "Porteador", role: "carga", hp: 40, dps: 0.6, rng: 1.2, spd: 3, arm: 0, vs: {}, cost: { com: 25, mad: 20 }, secs: 2.5, room: 1, load: 180, cuartel: 1, desc: "Espalda ancha y pocas preguntas.", tip: "No pelea: se queda atrás y carga el botín. Lleva los justos para traerlo todo." },
  recluta: { name: "Reclutas", one: "Recluta", role: "linea", hp: 74, dps: 8, rng: 1.2, spd: 3.1, arm: 0.08, vs: {}, cost: { com: 25, mad: 10, hie: 12 }, secs: 3, room: 1, load: 20, cuartel: 1, desc: "Espada prestada, escudo redondo y ganas de volver a casa.", tip: "Aguanta al frente. Mientras haya infantería en pie, tus arqueros no entran en pánico." },
  arquero: { name: "Arqueros", one: "Arquero", role: "tiro", hp: 36, dps: 10, rng: 16, spd: 3, arm: 0, vs: { aire: 1.4 }, cost: { com: 30, mad: 35, hie: 5 }, secs: 4, room: 1, load: 15, cuartel: 2, desc: "Desde la muralla ven venir a la Bruma antes que nadie. Y tiran antes que nadie.", tip: "Barato y letal. Si llevas los suficientes, nadie llega a tocarlos. Si te falta uno, no vuelve ninguno." },
  alabardero: { name: "Alabarderos", one: "Alabardero", role: "linea", hp: 135, dps: 12, rng: 2.3, spd: 2.8, arm: 0.16, vs: { monta: 2.5, aire: 1.6, jefe: 1.2 }, cost: { com: 50, mad: 45, hie: 35 }, secs: 8, room: 1, load: 20, cuartel: 4, desc: "Acero largo, cota de malla y los pies clavados al suelo.", tip: "Escolta a tus arqueros y recibe con el acero a sabuesos, gárgolas y caballería. Con una fila corta basta." },
  caballero: { name: "Caballeros", one: "Caballero", role: "monta", hp: 250, dps: 38, rng: 1.6, spd: 6.2, arm: 0.2, vs: { tiro: 1.8, apoyo: 2 }, cost: { com: 190, mad: 45, hie: 130 }, secs: 22, room: 2, load: 70, cuartel: 6, know: "equitacion", desc: "Lanza, corcel y juramento. En ese orden.", tip: "Rodea la línea y cae sobre los que tiran de lejos. Que no se tope con alabardas." },
  mago: { name: "Magos", one: "Mago", role: "tiro", hp: 64, dps: 36, rng: 14, spd: 2.6, arm: 0, vs: { mole: 2.6, jefe: 1.4 }, pierce: 0.7, splash: 2.6, cost: { com: 170, mad: 120, pie: 80, hie: 60 }, secs: 30, room: 2, load: 10, cuartel: 7, know: "arcano", desc: "Aprendieron el fuego mirando a las dragonas.", tip: "Su fuego estalla en grupo y no le importa la armadura: derrite gólems, minotauros y gigantes. No dejes que lo toquen." },
  minotauro: { name: "Minotauros", one: "Minotauro", role: "mole", hp: 640, dps: 70, rng: 1.9, spd: 3.5, arm: 0.15, vs: { linea: 1.4 }, splash: 1.6, cost: { com: 430, mad: 90, hie: 180 }, secs: 50, room: 4, load: 120, cuartel: 8, desc: "Salieron del laberinto cuando se inundó. No están de buen humor.", tip: "Rompe filas él solo. Mándalo por delante y cuídalo del fuego de los magos." },
  golem: { name: "Gólems", one: "Gólem", role: "mole", hp: 1600, dps: 62, rng: 2.4, spd: 1.9, arm: 0.4, vs: { linea: 1.3 }, splash: 2.2, cost: { com: 60, mad: 80, pie: 950, hie: 220 }, secs: 110, room: 8, load: 200, cuartel: 10, know: "runas", desc: "Piedra de la montaña con una runa por corazón.", tip: "Una muralla que camina. Nada protege mejor a tus arqueros." },
  aguila: { name: "Jinetes de águila", one: "Jinete de águila", role: "aire", hp: 430, dps: 86, rng: 2, spd: 7, arm: 0.05, vs: { tiro: 1.5, apoyo: 1.8 }, splash: 1.4, cost: { com: 540, mad: 160, hie: 200 }, secs: 95, room: 5, load: 60, cuartel: 11, know: "cetreria", desc: "Primero hay que convencer al águila.", tip: "Pasa por encima de la línea y cae en los que tiran de lejos. Las alabardas lo bajan." },
};
export const TROOP_IDS = Object.keys(TROOPS) as TroopId[];

export const FOES: Record<FoeId, UnitDef> = {
  ahogado: { name: "Ahogados", one: "Ahogado", role: "linea", hp: 54, dps: 7, rng: 1.2, spd: 2.7, arm: 0, vs: {}, desc: "Siguen caminando porque nadie les dijo que ya llegaron. A quien tumban, lo levantan de su lado." },
  arponero: { name: "Arponeros", one: "Arponero", role: "tiro", hp: 46, dps: 9, rng: 12, spd: 2.6, arm: 0, vs: { aire: 1.5, mole: 1.2 }, desc: "Pescan en la Bruma. A veces pican los vivos." },
  sabueso: { name: "Sabuesos", one: "Sabueso", role: "monta", hp: 80, dps: 16, rng: 1.4, spd: 6.4, arm: 0, vs: { tiro: 1.7, apoyo: 1.5 }, desc: "Perros flacos hechos de niebla y hambre. Van directo por tus arqueros." },
  hachero: { name: "Hacheros", one: "Hachero", role: "linea", hp: 210, dps: 13, rng: 1.5, spd: 2.2, arm: 0.35, vs: {}, desc: "Escudo de tablas de barco y un hacha que todavía corta." },
  nigromante: { name: "Nigromantes", one: "Nigromante", role: "apoyo", hp: 130, dps: 5, rng: 9, spd: 2.5, arm: 0, vs: {}, heal: 9, desc: "Leen en voz baja y los caídos se acuerdan de levantarse." },
  gargola: { name: "Gárgolas", one: "Gárgola", role: "aire", hp: 125, dps: 19, rng: 2, spd: 6.2, arm: 0.05, vs: { tiro: 1.5, apoyo: 1.4 }, desc: "Vigilaban catedrales que ya están bajo el agua." },
  gigante: { name: "Gigantes hundidos", one: "Gigante hundido", role: "mole", hp: 1450, dps: 76, rng: 2.6, spd: 1.8, arm: 0.3, vs: { linea: 1.4 }, splash: 2.4, desc: "Durmió cien años en el fondo y despertó con el pie izquierdo." },
  sargazo: { name: "Sargazo, el Contramaestre", one: "Sargazo", role: "jefe", hp: 9000, dps: 210, rng: 2.6, spd: 2.4, arm: 0.25, vs: {}, splash: 3, desc: "Sigue dando órdenes a una tripulación que ya no tiene orejas." },
  farera: { name: "La Farera Muda", one: "La Farera Muda", role: "jefe", hp: 60000, dps: 1100, rng: 15, spd: 2, arm: 0.2, vs: { aire: 1.5 }, splash: 3.2, desc: "Apagó su faro la noche en que hacía falta." },
  anclas: { name: "Tres Anclas", one: "Tres Anclas", role: "jefe", hp: 340000, dps: 5200, rng: 3, spd: 1.8, arm: 0.35, vs: {}, splash: 3.6, desc: "Una por cada puerto que hundió." },
  nacar: { name: "Nácar, la Dragona Ahogada", one: "Nácar", role: "jefe", hp: 1, dps: 1, rng: 17, spd: 0.6, arm: 0.2, vs: {}, splash: 5, desc: "Fue la primera en apagarse. Ahora respira hacia adentro." },
};
export const FOE_IDS = Object.keys(FOES) as FoeId[];
export const UNITS: Record<UnitId, UnitDef> = { ...TROOPS, ...FOES };
/** Si `k` es de verdad una clave de la tabla: ni «constructor», ni «__proto__», ni una lista disfrazada de texto. */
export const own = <K extends string>(t: Partial<Record<K, unknown>>, k: unknown): k is K => typeof k === "string" && Object.prototype.hasOwnProperty.call(t, k);
/** Un número entero que venga de fuera; cualquier otra cosa es cero. */
export const whole = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? Math.floor(x) : 0);
export const isTroop = (u: unknown): u is TroopId => own(TROOPS, u);

/** Fuerza de una unidad: sirve para el poder y para medir enemigos. */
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
export const addArmy = (into: Army, a: Army, f = 1): Army => {
  for (const u in a) {
    const n = (into[u as UnitId] ?? 0) + (a[u as UnitId] ?? 0) * f;
    if (n > 0) into[u as UnitId] = n;
    else delete into[u as UnitId];
  }
  return into;
};

/* ------------------------------------------------------------ Investigaciones */

export type Branch = "ciudad" | "ejercito" | "magia" | "dragona";
export const BRANCH_NAME: Record<Branch, string> = { ciudad: "Ciudad", ejercito: "Ejército", magia: "Magia", dragona: "Dragona" };
export interface KnowDef { name: string; desc: string; per: number; unit: string; group: Branch; cost: Partial<Record<Res, number>>; w: number; need?: [KnowId, number]; opens?: TroopId }
export const KNOW: Record<KnowId, KnowDef> = {
  agricultura: { name: "Agricultura", desc: "Más comida por hora.", per: 0.08, unit: "comida", group: "ciudad", cost: { mad: 180, pie: 90 }, w: 0.7 },
  tala: { name: "Tala", desc: "Más madera por hora.", per: 0.08, unit: "madera", group: "ciudad", cost: { com: 160, hie: 80 }, w: 0.7 },
  canteria: { name: "Cantería", desc: "Más piedra por hora.", per: 0.08, unit: "piedra", group: "ciudad", cost: { com: 160, mad: 120 }, w: 0.7 },
  forja: { name: "Forja", desc: "Más hierro por hora.", per: 0.08, unit: "hierro", group: "ciudad", cost: { com: 140, mad: 160 }, w: 0.7 },
  arquitectura: { name: "Arquitectura", desc: "Obras más rápidas.", per: 0.05, unit: "velocidad de obra", group: "ciudad", cost: { com: 140, mad: 240, pie: 180 }, w: 1.2, need: ["canteria", 1] },
  despensa: { name: "Despensa", desc: "Más espacio y más recursos a salvo.", per: 0.08, unit: "almacén", group: "ciudad", cost: { mad: 220, pie: 200 }, w: 0.8, need: ["agricultura", 2] },
  disciplina: { name: "Disciplina", desc: "Entrenas más rápido.", per: 0.07, unit: "velocidad de entreno", group: "ejercito", cost: { com: 260, mad: 120, hie: 80 }, w: 0.9 },
  arqueria: { name: "Arquería", desc: "Arqueros y magos hacen más daño.", per: 0.06, unit: "daño a distancia", group: "ejercito", cost: { com: 140, mad: 280, hie: 90 }, w: 1 },
  alcance: { name: "Arco largo", desc: "Tus arqueros y magos llegan más lejos.", per: 0.03, unit: "alcance", group: "ejercito", cost: { com: 200, mad: 420, hie: 160 }, w: 1.4, need: ["arqueria", 2] },
  armas: { name: "Armas de acero", desc: "La tropa cuerpo a cuerpo hace más daño.", per: 0.06, unit: "daño cuerpo a cuerpo", group: "ejercito", cost: { com: 160, mad: 90, hie: 260 }, w: 1 },
  armadura: { name: "Armaduras", desc: "Toda tu tropa aguanta más.", per: 0.05, unit: "vida", group: "ejercito", cost: { com: 180, mad: 90, hie: 300 }, w: 1.1, need: ["armas", 1] },
  marcha: { name: "Marcha forzada", desc: "Tus ejércitos viajan más rápido.", per: 0.07, unit: "velocidad de marcha", group: "ejercito", cost: { com: 280, mad: 160 }, w: 0.9 },
  medicina: { name: "Medicina", desc: "Más caídos sobreviven.", per: 0.03, unit: "caídos que se salvan", group: "ejercito", cost: { com: 300, mad: 100, pie: 60 }, w: 0.9 },
  equitacion: { name: "Equitación", desc: "Permite entrenar Caballeros y los hace más duros.", per: 0.04, unit: "vida de caballeros", group: "ejercito", cost: { com: 420, mad: 120, hie: 200 }, w: 1, need: ["marcha", 2], opens: "caballero" },
  arcano: { name: "Arte arcano", desc: "Permite entrenar Magos y aviva su fuego.", per: 0.05, unit: "daño mágico", group: "magia", cost: { com: 300, mad: 200, pie: 300, hie: 120 }, w: 1.2, need: ["arqueria", 3], opens: "mago" },
  runas: { name: "Runas", desc: "Permite tallar Gólems y endurece a los gigantes.", per: 0.05, unit: "vida de gigantes", group: "magia", cost: { com: 260, pie: 700, hie: 260 }, w: 1.3, need: ["arcano", 3], opens: "golem" },
  cetreria: { name: "Cetrería", desc: "Halcones más veloces y mejores espías. Permite entrenar Jinetes de águila.", per: 0.06, unit: "exploración", group: "magia", cost: { com: 380, mad: 180, hie: 120 }, w: 1, opens: "aguila" },
  arrullo: { name: "Canto de cuna", desc: "Tu dragona aprende más de cada pelea.", per: 0.07, unit: "experiencia", group: "dragona", cost: { com: 340, mad: 80, pie: 80 }, w: 1 },
  fuelle: { name: "Fuelle", desc: "Su fuego se recarga antes.", per: 0.05, unit: "recarga de fuego", group: "dragona", cost: { com: 240, mad: 200, hie: 160 }, w: 1.1, need: ["arrullo", 1] },
  escama: { name: "Escama templada", desc: "Tu dragona aguanta más y pega más.", per: 0.05, unit: "vida y fuego", group: "dragona", cost: { com: 260, pie: 200, hie: 260 }, w: 1.2, need: ["arrullo", 2] },
};
export const KNOW_IDS = Object.keys(KNOW) as KnowId[];
export const KNOW_MAX = 10;
const KNOW_SECS = [0, 25, 120, 420, 1300, 3400, 7800, 16000, 30000, 52000, 86000] as const;
export function knowCost(id: KnowId, lvl: number): Cost {
  const out: Cost = {};
  for (const r of RES) {
    const base = KNOW[id].cost[r];
    if (base) out[r] = nice(base * 2.12 ** (lvl - 1));
  }
  return out;
}
export const knowSecs = (id: KnowId, lvl: number): number => Math.round(KNOW_SECS[lvl]! * KNOW[id].w);
/** Nivel de la Academia que pide cada nivel de investigación. */
export const knowNeeds = (lvl: number): number => Math.max(1, Math.round(lvl * 1.35));

/* ------------------------------------------------------------------- Dragona */

export const DRAGON_MAX = 20;
export const dragonCap = (nido: number): number => Math.min(DRAGON_MAX, nido * 2);
export const STAGES = [
  { from: 0, name: "Huevo" },
  { from: 1, name: "Cría" },
  { from: 5, name: "Joven" },
  { from: 10, name: "Adulta" },
  { from: 16, name: "Gran Dragona" },
] as const;
export const stageOf = (lvl: number, born = true): number => (!born ? 0 : lvl >= 16 ? 4 : lvl >= 10 ? 3 : lvl >= 5 ? 2 : 1);
export const dragonNeed = (lvl: number): number => Math.round(32 * 1.6 ** (lvl - 1));
export const dragonAtk = (lvl: number): number => Math.round(130 * 1.34 ** (lvl - 1));
export const dragonHp = (lvl: number): number => Math.round(1500 * 1.34 ** (lvl - 1));
/** Cuántas celdas de mapa alumbra según su etapa. */
export const LIGHT = [3, 4, 5, 7, 9] as const;
export const feedFood = (lvl: number): number => nice(150 * 1.42 ** (lvl - 1));
export const feedXp = (lvl: number): number => Math.max(6, Math.round(dragonNeed(lvl) * 0.12));
export const FEED_EVERY = 2 * HOUR;
/** Tiempo para sanar por completo. */
export const dragonRest = (nido: number): number => Math.max(10, 32 - nido * 1.8) * MIN;

export const LINES: Record<LineId, { name: string; desc: string; perk: string }> = {
  brasa: { name: "Linaje de Brasa", desc: "Escamas de vino y fuego en el pecho.", perk: "Su aliento quema 35% más y las llamas arden el doble." },
  basalto: { name: "Linaje de Basalto", desc: "Escamas de piedra y cuernos de carnero.", perk: "40% más vida. Su rugido protege a tu tropa y su aliento frena al enemigo." },
  tormenta: { name: "Linaje de Tormenta", desc: "Escamas de nube y relámpago en la garganta.", perk: "Su aliento es un rayo que salta entre grupos y se recarga 30% más rápido." },
};

export type SkillId = "aliento" | "rugido" | "picado";
export const SKILLS: Record<SkillId, { name: string; desc: string; cost: number; lvl: number; aim: boolean }> = {
  aliento: { name: "Aliento", desc: "Pasa volando y quema una franja. Toca dónde y arrastra para darle dirección.", cost: 40, lvl: 1, aim: true },
  rugido: { name: "Rugido", desc: "Paraliza a los enemigos y enciende a los tuyos.", cost: 55, lvl: 5, aim: false },
  picado: { name: "Picado", desc: "Cae desde lo alto sobre un punto. Devastador, pero se lastima.", cost: 75, lvl: 10, aim: true },
};
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const FORMS: Record<FormId, { name: string; desc: string }> = {
  abanico: { name: "Abanico", desc: "Los de distancia hacen 14% más daño y llegan más lejos; el frente aguanta 7% menos." },
  muro: { name: "Muro", desc: "La infantería y los gigantes aguantan 14% más, pero avanzan despacio." },
  cuna: { name: "Cuña", desc: "El cuerpo a cuerpo pega 12% más y corre, pero aguanta 7% menos." },
};
export const FORM_IDS = Object.keys(FORMS) as FormId[];

/* ------------------------------------------------------------------- Bolsas */

export const emptyBag = (): Bag => ({ com: 0, mad: 0, pie: 0, hie: 0, asc: 0 });
export const canPay = (bag: Bag, c: Cost): boolean => COINS.every((k) => bag[k] >= (c[k] ?? 0));
export const pay = (bag: Bag, c: Cost): void => {
  for (const k of COINS) bag[k] -= c[k] ?? 0;
};
export const gain = (bag: Bag, c: Cost, f = 1): void => {
  for (const k of COINS) bag[k] += Math.floor((c[k] ?? 0) * f);
};
export const times = (c: Cost, n: number): Cost => {
  const out: Cost = {};
  for (const k of COINS) if (c[k]) out[k] = Math.round(c[k]! * n);
  return out;
};
export const bagSum = (c: Cost): number => RES.reduce((s, k) => s + (c[k] ?? 0), 0);
/** Ascuas para terminar al instante lo que falta. */
export const rushCost = (ms: number): number => (ms <= 15_000 ? 0 : Math.max(1, Math.ceil((ms / MIN) ** 0.9 * 0.9)));
export const lvlOf = (c: City, b: BuildingId): number => c.b[b] ?? 0;
