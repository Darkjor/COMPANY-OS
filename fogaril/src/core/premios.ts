/**
 * El timón de Yesca, los cofres hundidos y lo que sale de ellos. Tres reglas que no se rompen (las cuida
 * tests/premios.check.ts):
 * - De aquí nunca sale tropa.
 * - De un cofre solo sale tiempo y recursos. Lo que ayuda a pelear sale del timón, que se gira una vez al día y no se vende.
 * - Las probabilidades que se enseñan en pantalla son estas mismas tablas, y el sorteo lo hace el servidor.
 */
import { HOUR, MIN } from "./data.ts";
import type { BoonId, City, Cost, ItemId, Items, VelaId } from "./types.ts";

/** Lo que cada vela le quita a una espera. */
export const VELAS: Record<VelaId, number> = { v5: 5 * MIN, v15: 15 * MIN, v60: HOUR, v180: 3 * HOUR, v480: 8 * HOUR };
export const VELA_IDS = Object.keys(VELAS) as VelaId[];

/** Mejoras de unas horas. `per` es cuánto suman. */
export const BOONS: Record<BoonId, { hours: number; per: number }> = {
  cosecha: { hours: 8, per: 0.25 },
  viento: { hours: 4, per: 0.3 },
  filo: { hours: 4, per: 0.1 },
  temple: { hours: 8, per: 0.2 },
};
export const BOON_IDS = Object.keys(BOONS) as BoonId[];
/** Lo más que se puede juntar de una misma mejora. */
export const BOON_MAX = 24 * HOUR;
export const TRUCE = 8 * HOUR;
export const TRUCE_MAX = 48 * HOUR;

const VELA = "Enciéndela junto a una obra, un estudio, una tanda o la Enfermería y les quita ese tiempo.";
export const ITEMS: Record<ItemId, { name: string; desc: string }> = {
  v5: { name: "Vela de 5 minutos", desc: VELA },
  v15: { name: "Vela de 15 minutos", desc: VELA },
  v60: { name: "Vela de una hora", desc: VELA },
  v180: { name: "Vela de 3 horas", desc: VELA },
  v480: { name: "Vela de 8 horas", desc: VELA },
  cosecha: { name: "Buena cosecha", desc: "Tus edificios dan 25% más recursos durante 8 horas." },
  viento: { name: "Viento a favor", desc: "Tus ejércitos van y vienen en 30% menos tiempo durante 4 horas. No sirve para atacar ciudades." },
  filo: { name: "Filo nuevo", desc: "Tu tropa pega 10% más durante 4 horas." },
  temple: { name: "Temple", desc: "Quienes defienden tu ciudad aguantan 20% más durante 8 horas, contra otras ciudades y contra la Marea." },
  tregua: { name: "Tregua", desc: "Nadie puede atacar tu ciudad durante 8 horas. Se acaba antes si atacas a otra persona." },
  llave: { name: "Llave", desc: "Abre un cofre hundido." },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

/** Una casilla: `w` es su probabilidad sobre 100. */
export interface Slot { w: number; it?: ItemId; n?: number; /** Ascuas para una Fortaleza de nivel 1; suben con ella. */ asc?: number; /** Horas de producción de un recurso al azar. */ hours?: number }
export interface Prize { it?: ItemId; n?: number; bag?: Cost }

/** El timón, en el orden en que se ve. Cada gajo mide lo que vale su probabilidad. */
export const WHEEL: readonly Slot[] = [
  { w: 18, it: "cosecha" },
  { w: 12, it: "llave" },
  { w: 16, it: "viento" },
  { w: 14, asc: 24 },
  { w: 10, it: "filo" },
  { w: 14, it: "v60" },
  { w: 10, it: "temple" },
  { w: 6, it: "tregua" },
];
/** Cada cofre trae tres cosas, y cada una se sortea aparte con esta tabla. */
export const CHEST: readonly Slot[] = [
  { w: 30, it: "v5", n: 2 },
  { w: 24, it: "v15" },
  { w: 14, it: "v60" },
  { w: 5, it: "v180" },
  { w: 1, it: "v480" },
  { w: 18, hours: 3 },
  { w: 8, asc: 12 },
];
export const CHEST_DRAWS = 3;
/** Cuántos cofres se pueden abrir de una vez. */
export const CHEST_AT_ONCE = 10;

/** La casilla que toca para un número al azar de 0 a 1 (sin llegar a 1). */
export function draw(l: readonly Slot[], x: number): number {
  let sum = 0;
  for (const s of l) sum += s.w;
  let k = x * sum;
  for (let i = 0; i < l.length; i++) {
    k -= l[i]!.w;
    if (k < 0) return i;
  }
  return l.length - 1;
}
export const ascuasAt = (base: number, fort: number): number => Math.round(base * (1 + 0.25 * (fort - 1)));
/** Llaves que deja la Marea: solo suben cofres las que traen capitán. */
export const tideItems = (n: number): Items => (n % 5 ? {} : { llave: 1 });
/** Lo que se gana al cumplir los tres encargos del día. */
export const DAILY_ITEMS: Items = { llave: 1 };
export const bossItems = (won: boolean): Items => ({ llave: won ? 2 : 1 });

export const has = (c: City, id: ItemId): number => c.it[id] ?? 0;
/** ¿Sigue encendida esa mejora? */
export const live = (c: City, id: BoonId): boolean => (c.boon[id] ?? 0) > c.t;
/** Lo que se multiplica el tiempo de un viaje que empieza ahora. */
export const haste = (c: City, toCity: boolean): number => (!toCity && live(c, "viento") ? 1 - BOONS.viento.per : 1);
