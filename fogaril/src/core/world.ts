/** El mapa: un mar de Bruma con riscos. Todo lo fijo sale de la semilla del mundo; el servidor solo guarda lo que cambia. */
import { dist, key, ring, type Hex } from "./hex.ts";
import { hash } from "./rng.ts";
import { LIGHT, RES, stageOf } from "./data.ts";
import type { City, Res } from "./types.ts";

export type SiteKind = "cumbre" | "camp" | "fogaril" | "ruina" | "senorio" | "galeon" | "nacar";
export interface Site { q: number; r: number; k: SiteKind; l: number; res?: Res; name: string }

/** Distancia entre ciudades. Cada ciudad tiene alrededor su propia región de 7×7 celdas. */
export const GAP = 7;
/** Anillos de regiones: 0 es el centro, 1 es tierra salvaje, y de 2 en adelante viven los jugadores. */
export const FIRST_RING = 2;
export const LAST_RING = 9;
export const WORLD_R = LAST_RING * GAP + 3;

const PLAN: [SiteKind, number][][] = [
  [],
  [["camp", 1], ["camp", 1], ["camp", 2], ["fogaril", 1]],
  [["camp", 2], ["camp", 3], ["camp", 3], ["camp", 4], ["fogaril", 2], ["fogaril", 3], ["ruina", 1]],
  [["camp", 4], ["camp", 5], ["camp", 5], ["camp", 6], ["camp", 7], ["fogaril", 4], ["fogaril", 5], ["senorio", 6]],
  [["camp", 8], ["camp", 9], ["camp", 10], ["camp", 12], ["fogaril", 7], ["fogaril", 8], ["senorio", 10], ["galeon", 14]],
];
const PEAKS = ["Peña Tizón", "Diente de Cabra", "Las Tres Hermanas", "Mirador del Sordo", "Collado Frío", "Aguja Vieja", "El Candelero", "Risco Pardo", "La Muela", "Paso de la Loba", "Cuerno Roto", "Alto del Búho", "Peñahueca", "La Cornisa", "Salto del Ciervo", "Roca Madrina", "El Yunque", "Cresta Blanca", "Último Farol", "Collado del Pan", "Aguja del Rayo", "La Espuela", "Peña Partida", "Alto de las Brasas", "Paso del Mulo", "Cumbre Callada", "La Atalayuela", "Risco del Halcón", "Cuesta Larga", "Pico Tuerto", "La Hoz", "Alto de Siete Vientos"] as const;
const LORDS = ["Doña Urraca", "Capitán Cárabo", "La Milana", "Los Tordos", "Don Alcaudón", "La Garza Coja", "Los Hermanos Grajo", "Mosén Buitre", "La Abubilla", "El Zorzal", "Doña Corneja", "Los Vencejos", "La Lechuza de Hierro", "Capitana Gavilán", "El Arrendajo", "Las Tres Picazas"] as const;
const SHIPS = ["El Buen Suceso", "La Viuda", "Santa Marea", "El Perdón", "La Sin Puerto", "La Costurera", "El Buen Regreso", "La Madrugadora", "El Tres Mareas", "La Paciencia", "El Farol de Popa"] as const;
const RUINS = ["Torre partida", "Capilla sin techo", "Puente de nadie", "Biblioteca hundida", "Molino ahogado", "Puerto alto", "Escuela de la cuesta", "Posada del faro", "Palomar vacío", "Taller de velas"] as const;

const cache = new Map<string, Map<string, Site>>();
/** Sitios de una región, por celda. */
function region(seed: number, i: number, j: number): Map<string, Site> {
  const id = `${seed}:${i}:${j}`;
  const had = cache.get(id);
  if (had) return had;
  const out = new Map<string, Site>();
  const q0 = i * GAP;
  const r0 = j * GAP;
  const put = (q: number, r: number, k: SiteKind, l: number): void => {
    const h = hash(seed, q, r, 77);
    const s: Site = { q, r, k, l, name: "" };
    if (k === "fogaril") {
      s.res = RES[h % 4]!;
      s.name = PEAKS[(h >>> 4) % PEAKS.length]!;
    } else if (k === "camp") s.name = "Campamento ahogado";
    else if (k === "senorio") s.name = LORDS[(h >>> 3) % LORDS.length]!;
    else if (k === "galeon") {
      s.l = 14 + ((h >>> 5) % 7);
      s.name = SHIPS[(h >>> 9) % SHIPS.length]!;
    } else if (k === "ruina") s.name = RUINS[(h >>> 3) % RUINS.length]!;
    else if (k === "nacar") s.name = "La Garganta de Nácar";
    else s.name = "Cumbre vacía";
    out.set(key(q, r), s);
  };
  const by: Hex[][] = [[], [], [], [], []];
  for (let a = -3; a <= 3; a++) {
    for (let b = -3; b <= 3; b++) {
      if (!a && !b) continue;
      by[Math.min(4, dist(0, 0, a, b))]!.push({ q: q0 + a, r: r0 + b });
    }
  }
  if (i === 0 && j === 0) {
    put(0, 0, "nacar", 20);
    for (const c of by[3]!.concat(by[4]!)) {
      const h = hash(seed, c.q, c.r, 5) % 100;
      if (h < 14) put(c.q, c.r, "galeon", 14);
      else if (h < 60) put(c.q, c.r, "camp", 10 + (h % 3));
    }
  } else {
    put(q0, r0, "cumbre", 0);
    by.forEach((cells, d) => {
      const order = cells.map((c) => ({ c, h: hash(seed, c.q, c.r, 31) })).sort((x, y) => x.h - y.h || x.c.q - y.c.q || x.c.r - y.c.r);
      (PLAN[d] ?? []).forEach(([k, l], n) => {
        const o = order[n];
        if (o) put(o.c.q, o.c.r, k, l);
      });
    });
  }
  if (cache.size > 4000) cache.clear();
  cache.set(id, out);
  return out;
}
export function siteAt(seed: number, q: number, r: number): Site | null {
  if (dist(0, 0, q, r) > WORLD_R + 3) return null;
  return region(seed, Math.round(q / GAP), Math.round(r / GAP)).get(key(q, r)) ?? null;
}
export function sitesIn(seed: number, q: number, r: number, d: number): Site[] {
  const out: Site[] = [];
  for (let a = -d; a <= d; a++) {
    for (let b = Math.max(-d, -a - d); b <= Math.min(d, -a + d); b++) {
      const s = siteAt(seed, q + a, r + b);
      if (s) out.push(s);
    }
  }
  return out;
}

let spots: Hex[] | null = null;
/** Lugar de la ciudad número n: del centro hacia afuera, para que los vecinos sean gente que juega. */
export function spotOf(n: number): Hex | null {
  if (!spots) {
    spots = [];
    for (let d = FIRST_RING; d <= LAST_RING; d++) for (const c of ring(0, 0, d)) spots.push({ q: c.q * GAP, r: c.r * GAP });
  }
  return spots[n] ?? null;
}
export const WORLD_MAX = ((): number => {
  let n = 0;
  for (let d = FIRST_RING; d <= LAST_RING; d++) n += 6 * d;
  return n;
})();

/* ------------------------------------------------------------------- alcance */

/** Hasta dónde llega la luz de la ciudad: crece con la dragona y la Atalaya. */
export const reachOf = (c: City): number => 2 + LIGHT[stageOf(c.dragon.lvl, c.dragon.born)]! + Math.floor(c.b.atalaya / 2);
export const LIT_REACH = 4;
export function inReach(c: City, hq: number, hr: number, q: number, r: number): boolean {
  if (dist(hq, hr, q, r) <= reachOf(c)) return true;
  return c.lit.some((x) => dist(x.q, x.r, q, r) <= LIT_REACH);
}
/** Segundos de camino. Entre ciudades se tarda más, para dar tiempo a defenderse. */
export function marchSecs(d: number, spd: number, pvp: boolean, bonus: number): number {
  return Math.max(6, Math.round((8 + (d * (pvp ? 150 : 62)) / Math.max(0.5, spd)) / (1 + bonus)));
}
export const BOSS_MARCH = 120;
export const scoutSecs = (d: number, bonus: number): number => Math.max(5, Math.round((5 + d * 7) / (1 + bonus)));
