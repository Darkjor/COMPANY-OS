/** Arma las batallas del juego y dice qué deja cada una. */
import { NO_MODS, type BattleCfg, type DragonSnap, type Mods, type Side } from "./battle.ts";
import { CAMPS } from "./camps.ts";
import { dragonForce, litBonus, mods } from "./city.ts";
import { BOONS, live } from "./premios.ts";
import { armyLoad, armyThreat, HOUR, MIN, RES, stageOf, threat, UNITS, wallDpsAt, wallHpAt } from "./data.ts";
import { hash } from "./rng.ts";
import type { Army, City, Cost, FormId, UnitId } from "./types.ts";
import type { Site } from "./world.ts";

export const TICKS = 2400;
/** Salud mínima para que la dragona salga a pelear. */
export const DRAGON_OK = 0.35;

const scale = (a: Army, k: number): Army => {
  const out: Army = {};
  for (const u in a) {
    const n = Math.round((a[u as UnitId] ?? 0) * k);
    if (n > 0) out[u as UnitId] = n;
  }
  return out;
};
const merge = (...l: Army[]): Army => {
  const out: Army = {};
  for (const a of l) for (const u in a) out[u as UnitId] = (out[u as UnitId] ?? 0) + (a[u as UnitId] ?? 0);
  return out;
};

export function dragonSnap(c: City): DragonSnap {
  const f = dragonForce(c);
  return { lvl: c.dragon.lvl, atk: f.atk, hp: f.hp * c.dragon.hp, hpMax: f.hp, regen: f.regen, line: c.dragon.line };
}
export const canFly = (c: City): boolean => c.dragon.born && !c.dragon.out && c.dragon.hp >= DRAGON_OK;
export const mySide = (c: City, army: Army, form: FormId, dragon: boolean): Side => ({ army, mods: mods(c), form, dragon: dragon ? dragonSnap(c) : null });
const foe = (army: Army, form: FormId = "muro"): Side => ({ army, mods: NO_MODS, form, dragon: null });

/* ------------------------------------------------------------------ guardias */

const HOLD6: Army = { recluta: 260, arquero: 170, alabardero: 120, caballero: 36 };
const HOLD10: Army = { recluta: 1100, arquero: 900, alabardero: 700, caballero: 260, mago: 70, minotauro: 40 };
/** Quién cuida un sitio. Un fogaril tiene la misma guardia que un campamento de su nivel. */
export function guard(s: Site): { army: Army; wall: { hp: number; dps: number } | null } {
  if (s.k === "senorio") return s.l < 8 ? { army: HOLD6, wall: { hp: 9000, dps: 260 } } : { army: HOLD10, wall: { hp: 52000, dps: 1500 } };
  if (s.k === "galeon") {
    const k = 1.24 ** (s.l - 12);
    const boss: Army = s.l < 16 ? { sargazo: 3 + (s.l - 14) * 2 } : s.l < 19 ? { farera: s.l - 15 } : { anclas: 1 };
    return { army: merge(scale(CAMPS[12]!, k), boss), wall: null };
  }
  if (s.k === "camp" || s.k === "fogaril") return { army: CAMPS[Math.min(12, s.l)]!, wall: null };
  return { army: {}, wall: null };
}
export function siteCfg(seed: number, mine: Side, s: Site): BattleCfg {
  const g = guard(s);
  return { seed, sides: [mine, foe(g.army, s.k === "senorio" ? "abanico" : "muro")], wall: g.wall ? { side: 1, ...g.wall } : null, waves: [], ticks: TICKS, tie: 1 };
}
/** Lo que deja un sitio al vencerlo. */
export function siteLoot(s: Site): Cost {
  const f = s.k === "senorio" ? 3.2 : s.k === "galeon" ? 3 : 1;
  const l = s.k === "galeon" ? 12 + (s.l - 12) * 0.6 : s.l;
  const base = 640 * 1.5 ** (l - 1) * f;
  const h = hash(s.q, s.r, 9);
  const w = [1, 1, 0.75, 0.55];
  const out: Cost = {};
  RES.forEach((r, i) => {
    out[r] = Math.round(base * w[i]! * (0.8 + (((h >>> (i * 5)) & 31) / 31) * 0.4));
  });
  out.asc = Math.round((2 + 0.5 * l) * (f > 1 ? 5 : 1));
  return out;
}
export const siteXp = (s: Site): number => Math.round(14 * 1.4 ** (Math.min(s.l, 13) - 1) * (s.k === "senorio" ? 2.2 : s.k === "galeon" ? 2 + (s.l - 14) * 0.5 : 1));
export const respawn = (s: Site): number => (s.k === "senorio" ? 8 * HOUR : s.k === "galeon" ? 22 * HOUR : Math.round(8 * s.l ** 1.4) * MIN);
export const ruinGift = (n: number): Cost => ({ com: 900 + 700 * n, mad: 900 + 700 * n, pie: 700 + 500 * n, hie: 500 + 400 * n, asc: 15 + 5 * n });

/** Reparte el botín según lo que se puede cargar. */
export function carry(loot: Cost, load: number): Cost {
  let sum = 0;
  for (const r of RES) sum += loot[r] ?? 0;
  const f = sum > 0 ? Math.min(1, load / sum) : 0;
  const out: Cost = {};
  for (const r of RES) if (loot[r]) out[r] = Math.floor(loot[r]! * f);
  if (loot.asc) out.asc = loot.asc;
  return out;
}
export const loadOf = (c: City, a: Army, dragon: boolean): number => armyLoad(a) + (dragon ? 400 * 3 ** (stageOf(c.dragon.lvl) - 1) : 0);

/** La primera pelea: en la puerta de casa, para aprender a dirigir a la cría. Nadie muere aquí. */
export function gateCfg(seed: number, c: City): BattleCfg {
  const n = Math.max(20, c.troops.recluta ?? 0);
  return { seed, sides: [mySide(c, { recluta: Math.min(60, n) }, "muro", true), foe({ ahogado: 26 })], wall: null, waves: [{ at: 130, army: { ahogado: 22 } }], ticks: TICKS, tie: 1 };
}

/* --------------------------------------------------------------------- Marea */

const tideArmy = (n: number): Army => {
  const x = Math.min(12, 0.7 + 0.42 * n);
  const i = Math.max(1, Math.floor(x));
  const f = Math.max(0, x - i);
  const a = scale(CAMPS[i]!, i >= 12 ? 1 : 1 - f);
  const b = i < 12 ? scale(CAMPS[i + 1]!, f) : {};
  return scale(merge(a, b), n > 26 ? 1.22 ** (n - 26) : 1);
};
export function tideFoe(n: number): { waves: [Army, Army, Army]; total: Army } {
  const a = tideArmy(n);
  const boss: Army = n % 5 ? {} : n <= 10 ? { sargazo: n / 5 } : n <= 20 ? { farera: Math.max(1, n / 5 - 3) } : { anclas: Math.max(1, Math.floor(n / 5) - 4) };
  const w: [Army, Army, Army] = [scale(a, 0.45), scale(a, 0.3), merge(scale(a, 0.25), boss)];
  return { waves: w, total: merge(...w) };
}
export function tideCfg(seed: number, c: City, n: number, form: FormId, dragon: boolean): BattleCfg {
  const { waves } = tideFoe(n);
  const l = c.b.muralla;
  return { seed, sides: [{ ...mySide(c, { ...c.troops }, form, dragon), mods: steady(c) }, foe(waves[0])], wall: l > 0 ? { side: 0, hp: wallHpAt(l), dps: wallDpsAt(l) } : null, waves: [{ at: 140, army: waves[1] }, { at: 280, army: waves[2] }], ticks: TICKS, tie: 0 };
}
export const tideGift = (n: number): Cost => {
  const x = Math.min(12, 0.7 + 0.42 * n);
  const g = Math.round(1100 * 1.5 ** (x - 1) * (n > 26 ? 1.08 ** (n - 26) : 1));
  return { com: g, mad: g, pie: Math.round(g * 0.8), hie: Math.round(g * 0.6), asc: Math.round(8 + 0.8 * n) + (n % 5 ? 0 : 25) };
};
export const tideXp = (n: number): number => Math.round(16 * 1.15 ** (Math.min(n, 40) - 1));
export const TIDE_REST = 20 * MIN;

/* --------------------------------------------------------- otras ciudades y Nácar */

/**
 * Lo que vale pelear en casa: contra otras ciudades, la tropa y la dragona de quien defiende aguantan y pegan más, y cada
 * nivel de Muralla suma. Quien ataca con la misma mezcla necesita más de 1.25 veces la tropa para ganar: lo cuida
 * tests/ventaja.check.ts. Así, ir más rápido que los demás no alcanza por sí solo para arrasarlos.
 */
export const home = (wall: number): { hp: number; atk: number } => ({ hp: 1.3 + 0.03 * wall, atk: 1.15 + 0.01 * wall });
const atHome = (c: City): Mods => {
  const h = home(c.b.muralla);
  const m = steady(c);
  return { ...m, atk: m.atk * h.atk, tiro: m.tiro * h.atk, hp: m.hp * h.hp };
};
const nested = (c: City): DragonSnap => {
  const h = home(c.b.muralla);
  const d = dragonSnap(c);
  return { ...d, atk: d.atk * h.atk, hp: d.hp * h.hp, hpMax: d.hpMax * h.hp };
};
/** Con temple, quienes defienden la ciudad aguantan más. */
function steady(c: City): Mods {
  const m = mods(c);
  return live(c, "temple") ? { ...m, hp: m.hp * (1 + BOONS.temple.per) } : m;
}
/** La formación que más le conviene a una guardia: abanico si casi todos tiran de lejos; si no, muro. */
export const guardForm = (a: Army): FormId => {
  let far = 0;
  for (const u in a) if (UNITS[u as UnitId].role === "tiro") far += a[u as UnitId]! * threat(u as UnitId);
  return far > armyThreat(a) * 0.55 ? "abanico" : "muro";
};
export function pvpCfg(seed: number, atk: Side, def: City, extra: Army): BattleCfg {
  const army = merge(def.hide ? {} : def.troops, extra);
  const l = def.b.muralla;
  const side: Side = { army, mods: atHome(def), form: guardForm(army), dragon: canFly(def) && !def.hide ? nested(def) : null };
  return { seed, sides: [atk, side], wall: l > 0 ? { side: 1, hp: wallHpAt(l), dps: wallDpsAt(l) } : null, waves: [], ticks: TICKS, tie: 1 };
}
/** Guarnición de un fogaril ajeno. */
export const garrisonCfg = (seed: number, atk: Side, def: Side): BattleCfg => ({ seed, sides: [atk, def], wall: null, waves: [], ticks: TICKS, tie: 1 });

/** Nácar pega según el tamaño del ejército que la busca, para que toda pelea dure lo suyo. */
export function bossCfg(seed: number, mine: Side, hp: number, n: number): BattleCfg {
  let life = 0;
  for (const u in mine.army) life += (mine.army[u as UnitId] ?? 0) * UNITS[u as UnitId].hp;
  const t = armyThreat(mine.army);
  const help = scale(CAMPS[3]!, Math.max(0.2, t / armyThreat(CAMPS[3]!)) * 0.16);
  return { seed, sides: [mine, foe({ nacar: 1 }, "muro")], wall: null, waves: [{ at: 200, army: help }, { at: 420, army: help }], ticks: 700, tie: 1, boss: { hp: Math.max(1, hp), dps: Math.max(60, life * 0.022 * (1 + n * 0.03)) } };
}
export const BOSS_TRIES = 3;
export const BOSS_REST = 60 * MIN;
export const BOSS_SPARE = 0.6;
/** Premio por el daño hecho a Nácar en todo el ciclo. share: parte del total. */
export const bossGift = (c: City, share: number, won: boolean): { bag: Cost; pearls: number } => {
  const g = Math.round(4000 * 1.35 ** (c.b.fortaleza - 1) * (0.6 + Math.min(1.8, share * 14)) * (won ? 1 : 0.4));
  return { bag: { com: g, mad: g, pie: g, hie: Math.round(g * 0.7), asc: Math.round((60 + Math.min(240, share * 2400)) * (won ? 1 : 0.4)) }, pearls: won ? 1 + (share >= 0.08 ? 1 : 0) : 0 };
};
export { litBonus };
