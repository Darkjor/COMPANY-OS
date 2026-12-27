/** La ciudad: producción, obras, entrenamiento, investigación y dragona. Pura: mismo resultado en navegador y servidor. */
import {
  addArmy, armyRoom, armyThreat, baseProd, bedsAt, BUILDING_IDS, BUILDINGS, buildCost, buildSecs, canPay, COINS, crewsAt, DRAGON_MAX, dragonAtk,
  dragonCap, dragonHp, dragonNeed, dragonRest, emptyBag, FEED_EVERY, feedFood, feedXp, FORT_NEEDS, fortNeed, fortRoom, HOUR, houseAt, isTroop, KNOW, KNOW_MAX,
  knowCost, knowNeeds, knowSecs, LINES, litMax, MAX_LEVEL, own, pay, PRODUCER, prodAt, RES, rushCost, saveAt, stageOf, storeAt, times, TROOPS, vaultAt, gain, MAKER, whole,
} from "./data.ts";
import type { Mods } from "./battle.ts";
import { ascuasAt, BOON_MAX, BOONS, DAILY_ITEMS, has, ITEMS, live, TRUCE, TRUCE_MAX, VELAS, type Prize, type Slot } from "./premios.ts";
import { DAILY, dailyDone, dayOf, QUESTS, questDone } from "./quests.ts";
import { fail, type Army, type BuildingId, type City, type CityCmd, type CityEvent, type Coin, type Cost, type Counters, type ItemId, type Items, type JobRef, type KnowId, type Res, type TrainJob, type TroopId, type UnitId } from "./types.ts";

export const CITY_V = 2;
export const QUEUE_MAX = 4;
export const zeroCounters = (): Counters => ({ camp: 0, campL: 0, beacon: 0, train: 0, archer: 0, feed: 0, study: 0, direct: 0, skill: 0, ruin: 0, hold: 0, pvp: 0, scout: 0, boss: 0, tide: 0, send: 0, loot: 0, kill: 0, gate: 0, spin: 0, chest: 0, vela: 0 });

export function newCity(now: number): City {
  const b = Object.fromEntries(BUILDING_IDS.map((k) => [k, 0])) as Record<BuildingId, number>;
  b.fortaleza = 1;
  b.nido = 1;
  return {
    v: CITY_V, t: now, born: now, bag: { ...emptyBag(), com: 3000, mad: 3000, pie: 2000, hie: 1200, asc: 60 }, b, builds: [], troops: {}, hurt: {}, train: [], heal: null, know: {}, study: null,
    dragon: { name: "Ascua", born: false, lvl: 1, xp: 0, line: null, hp: 1, out: false, hungry: 0, pearls: 0 },
    quest: 0, c: zeroCounters(), day: { d: dayOf(now), base: zeroCounters(), ok: [false, false, false] }, tide: { best: 0, next: 0 }, lit: [], ruins: [],
    shield: now + 48 * HOUR, hide: false, away: 0, boss: { n: 0, dmg: 0, used: 0, next: 0 }, it: {}, boon: {}, spin: { d: 0, i: 0, got: null }, war: 0,
  };
}
/** Lo que hay que agregarle a una ciudad guardada con cada versión anterior. Una ciudad nunca se pierde por una actualización. */
const STEPS: Record<number, (c: City) => void> = {
  1: (c) => {
    c.c = { ...zeroCounters(), ...c.c };
    c.day.base = { ...zeroCounters(), ...c.day.base };
    c.boss = { n: c.boss?.n ?? 0, dmg: c.boss?.dmg ?? 0, used: c.boss?.used ?? 0, next: c.boss?.next ?? 0 };
    Object.assign(c, { it: {}, boon: {}, spin: { d: 0, i: 0, got: null }, war: 0 });
    // entraron tres encargos (timón, cofre y vela) antes del que iba en el lugar 20
    if (c.quest >= 20) c.quest += 3;
  },
};
/** Pone al día una ciudad guardada por una versión anterior. Falso si ya lo estaba. */
export function upgrade(c: City): boolean {
  if (c.v >= CITY_V) return false;
  for (; c.v < CITY_V; c.v++) STEPS[c.v]?.(c);
  return true;
}

/* ------------------------------------------------------------------ cuentas */

export const know = (c: City, id: KnowId): number => c.know[id] ?? 0;
export const bonus = (c: City, id: KnowId): number => know(c, id) * KNOW[id].per;
const PROD_KNOW: Record<Res, KnowId> = { com: "agricultura", mad: "tala", pie: "canteria", hie: "forja" };
/** Lo que suma cada fogaril a su recurso. */
export const litBonus = (l: number): number => 0.04 + 0.02 * l;
export function rate(c: City, r: Res): number {
  let f = 1 + bonus(c, PROD_KNOW[r]);
  for (const x of c.lit) if (x.k === r) f += litBonus(x.l);
  if (live(c, "cosecha")) f *= 1 + BOONS.cosecha.per;
  return Math.round((baseProd + prodAt(r, c.b[MAKER[r]])) * f);
}
export const capOf = (c: City): number => Math.round(storeAt(c.b.almacen) * (1 + bonus(c, "despensa")));
export const vaultOf = (c: City): number => Math.round(vaultAt(c.b.almacen) * (1 + bonus(c, "despensa")));
export const roomMax = (c: City): number => fortRoom(c.b.fortaleza) + houseAt(c.b.casas);
export const trainingRoom = (c: City): number => c.train.reduce((s, j) => s + (j.n - j.got) * TROOPS[j.u].room, 0);
export const roomUsed = (c: City): number => armyRoom(c.troops) + trainingRoom(c) + c.away;
export const trainPer = (c: City, u: TroopId): number => Math.max(60, Math.round((TROOPS[u].secs * 1000) / (1 + 0.14 * (c.b.cuartel - 1)) / (1 + bonus(c, "disciplina"))));
export const workSecs = (c: City, b: BuildingId, l: number): number => Math.max(3, Math.round(buildSecs(b, l) / (1 + bonus(c, "arquitectura"))));
export const studySecs = (c: City, id: KnowId, l: number): number => Math.max(5, Math.round(knowSecs(id, l) / (1 + 0.04 * (c.b.academia - 1))));
export const saveOf = (c: City): number => (c.b.enfermeria > 0 ? Math.min(0.9, saveAt(c.b.enfermeria) + bonus(c, "medicina")) : 0);
export const restMs = (c: City): number => dragonRest(c.b.nido);
export const beds = (c: City): number => (c.b.enfermeria > 0 ? bedsAt(c.b.enfermeria) : 0);

export const mods = (c: City): Mods => {
  const f = live(c, "filo") ? 1 + BOONS.filo.per : 1;
  return {
    atk: (1 + bonus(c, "armas")) * f, tiro: (1 + bonus(c, "arqueria")) * f, mag: 1 + bonus(c, "arcano"), hp: 1 + bonus(c, "armadura"),
    mole: 1 + bonus(c, "runas"), cab: 1 + bonus(c, "equitacion"), rng: 1 + bonus(c, "alcance"),
  };
};
export const dragonForce = (c: City): { atk: number; hp: number; regen: number } => {
  const d = c.dragon;
  const f = (1 + bonus(c, "escama")) * (1 + 0.02 * d.pearls);
  return { atk: dragonAtk(d.lvl) * f, hp: dragonHp(d.lvl) * f * (d.line === "basalto" ? 1.4 : 1), regen: 3.4 * (1 + bonus(c, "fuelle")) * (d.line === "tormenta" ? 1.3 : 1) };
};
/** Poder de la ciudad: para comparar vecinos y ordenar la clasificación. */
export function power(c: City): number {
  let p = 0;
  for (const b of BUILDING_IDS) p += c.b[b] ** 2.1 * BUILDINGS[b].w * 14;
  for (const id in c.know) p += (c.know[id as KnowId] ?? 0) ** 2 * 16;
  p += armyThreat(c.troops) * 0.55 + armyThreat(c.hurt) * 0.15 + c.away * 12;
  if (c.dragon.born) p += 30 * 1.33 ** c.dragon.lvl + c.dragon.pearls * 40;
  return Math.round(p);
}

/* --------------------------------------------------------------- avanzar el reloj */

function produce(c: City, to: number): void {
  // la buena cosecha puede acabarse a media cuenta
  const z = c.boon.cosecha ?? 0;
  if (z > c.t && z < to) produce(c, z);
  const dt = to - c.t;
  if (dt <= 0) return;
  const cap = capOf(c);
  for (const r of RES) {
    if (c.bag[r] >= cap) continue;
    c.bag[r] = Math.min(cap, c.bag[r] + (rate(c, r) * dt) / HOUR);
  }
  const d = c.dragon;
  if (d.born && !d.out && d.hp < 1) d.hp = Math.min(1, d.hp + dt / restMs(c));
  c.t = to;
}
/** Lleva la ciudad hasta `now` y cuenta lo que se terminó en el camino. */
export function advance(c: City, now: number): CityEvent[] {
  const ev: CityEvent[] = [];
  if (now <= c.t) return ev;
  for (let guard = 0; guard < 500; guard++) {
    let t = now;
    let what = "" as "" | "build" | "study" | "heal" | "batch";
    let bi = -1;
    c.builds.forEach((j, i) => {
      if (j.t1 <= t) {
        t = j.t1;
        what = "build";
        bi = i;
      }
    });
    if (c.study && c.study.t1 < t) {
      t = c.study.t1;
      what = "study";
    } else if (c.study && c.study.t1 <= t && !what) what = "study";
    if (c.heal && (c.heal.t1 < t || (c.heal.t1 <= t && !what))) {
      t = c.heal.t1;
      what = "heal";
    }
    const q = c.train[0];
    if (q) {
      const end = q.t0 + q.n * q.per;
      if (end < t || (end <= t && !what)) {
        t = end;
        what = "batch";
      }
    }
    produce(c, Math.max(c.t, t));
    if (!what) break;
    if (what === "build") {
      const j = c.builds.splice(bi, 1)[0]!;
      c.b[j.b] = Math.max(c.b[j.b], j.l);
      ev.push({ k: "built", b: j.b, l: j.l });
    } else if (what === "study") {
      const j = c.study!;
      c.study = null;
      c.know[j.id] = j.l;
      c.c.study++;
      ev.push({ k: "studied", id: j.id, l: j.l });
    } else if (what === "heal") {
      const j = c.heal!;
      c.heal = null;
      let n = 0;
      for (const u in j.a) n += j.a[u as UnitId] ?? 0;
      addArmy(c.troops, j.a);
      ev.push({ k: "healed", n });
    } else {
      const j = c.train.shift()!;
      out(c, j, j.n - j.got);
      ev.push({ k: "trained", u: j.u, n: j.n });
      if (c.train[0]) c.train[0].t0 = t;
    }
  }
  const q = c.train[0];
  if (q) out(c, q, Math.min(q.n, Math.floor((now - q.t0) / q.per)) - q.got);
  const d = dayOf(now);
  if (d !== c.day.d) c.day = { d, base: { ...c.c }, ok: [false, false, false] };
  return ev;
}
function out(c: City, j: { u: TroopId; got: number }, n: number): void {
  if (n <= 0) return;
  j.got += n;
  c.troops[j.u] = (c.troops[j.u] ?? 0) + n;
  c.c.train += n;
  if (j.u === "arquero") c.c.archer += n;
}

/* --------------------------------------------------------------------- órdenes */

const cleanName = (s: unknown, max: number): string => (typeof s === "string" ? s.slice(0, 200) : "").normalize("NFC").replace(/[^\p{L}\p{N} '’.-]/gu, "").replace(/\s+/g, " ").trim().slice(0, max);
const need = (c: City, cost: Cost): void => {
  if (!canPay(c.bag, cost)) fail("No te alcanzan los recursos.");
  pay(c.bag, cost);
};
export const nextLevel = (c: City, b: BuildingId): number => c.b[b] + 1 + c.builds.filter((j) => j.b === b).length;

/** Qué le falta a un edificio para subir (vacío si nada). */
export function buildBlock(c: City, b: BuildingId): string {
  const l = nextLevel(c, b);
  if (l > MAX_LEVEL) return "Ya está en su nivel máximo.";
  if (c.builds.some((j) => j.b === b)) return "Ya hay una obra en marcha aquí.";
  if (b === "fortaleza") {
    for (const [x, n] of FORT_NEEDS[l] ?? []) if (c.b[x] < n) return `Necesitas ${BUILDINGS[x].name} nivel ${n}.`;
  } else if (c.b.fortaleza < fortNeed(b, l)) return `Necesitas Fortaleza nivel ${fortNeed(b, l)}.`;
  return "";
}
/** Edificio que hay que subir antes que este (null si no le falta ninguno). */
export function buildBefore(c: City, b: BuildingId): BuildingId | null {
  const l = c.b[b] + 1;
  if (l > MAX_LEVEL) return null;
  if (b === "fortaleza") return (FORT_NEEDS[l] ?? []).find(([x, n]) => c.b[x] < n)?.[0] ?? null;
  return c.b.fortaleza < fortNeed(b, l) ? "fortaleza" : null;
}
export function studyBlock(c: City, id: KnowId): string {
  const l = know(c, id) + 1;
  if (l > KNOW_MAX) return "Ya está completa.";
  if (c.b.academia < 1) return "Primero construye la Academia.";
  const n = KNOW[id].need;
  if (n && know(c, n[0]) < n[1]) return `Antes investiga ${KNOW[n[0]].name} nivel ${n[1]}.`;
  if (c.b.academia < knowNeeds(l)) return `Necesitas Academia nivel ${knowNeeds(l)}.`;
  return "";
}
export function trainBlock(c: City, u: TroopId): string {
  const d = TROOPS[u];
  if (c.b.cuartel < 1) return "Primero construye el Cuartel.";
  if (c.b.cuartel < d.cuartel) return `Necesitas Cuartel nivel ${d.cuartel}.`;
  if (d.know && know(c, d.know) < 1) return `Antes investiga ${KNOW[d.know].name}.`;
  return "";
}
/** Cuántas unidades caben y se pueden pagar. */
export function trainMax(c: City, u: TroopId): number {
  let n = Math.floor((roomMax(c) - roomUsed(c)) / TROOPS[u].room);
  for (const r of RES) {
    const x = TROOPS[u].cost[r];
    if (x) n = Math.min(n, Math.floor(c.bag[r] / x));
  }
  return Math.max(0, n);
}
export function healPlan(c: City): { a: Army; cost: Cost; ms: number } {
  const a: Army = {};
  const cost: Cost = {};
  let secs = 0;
  for (const u in c.hurt) {
    if (!isTroop(u)) continue;
    const n = c.hurt[u] ?? 0;
    a[u] = n;
    secs += TROOPS[u].secs * n * 0.3;
    for (const r of RES) if (TROOPS[u].cost[r]) cost[r] = (cost[r] ?? 0) + Math.round(TROOPS[u].cost[r]! * n * 0.35);
  }
  return { a, cost, ms: Math.max(5000, Math.round((secs * 1000) / (1 + 0.15 * c.b.enfermeria))) };
}
export function gainXp(c: City, xp: number): CityEvent[] {
  const ev: CityEvent[] = [];
  const d = c.dragon;
  if (!d.born) return ev;
  d.xp += Math.round(xp * (1 + bonus(c, "arrullo")));
  const cap = dragonCap(c.b.nido);
  while (d.lvl < DRAGON_MAX && d.xp >= dragonNeed(d.lvl)) {
    if (d.lvl >= cap) {
      d.xp = dragonNeed(d.lvl);
      break;
    }
    d.xp -= dragonNeed(d.lvl);
    d.lvl++;
    d.hp = 1;
    ev.push({ k: "dragonUp", l: d.lvl });
  }
  if (d.lvl >= DRAGON_MAX) d.xp = 0;
  return ev;
}
/** Lo que da una casilla del timón o de un cofre en esta ciudad. `x`: azar de 0 a 1, para los recursos. */
export function prizeOf(c: City, s: Slot, x: number): Prize {
  if (s.it) return { it: s.it, n: s.n ?? 1 };
  if (s.asc) return { bag: { asc: ascuasAt(s.asc, c.b.fortaleza) } };
  const r = RES[Math.min(RES.length - 1, Math.floor(x * RES.length))]!;
  return { bag: { [r]: Math.round(rate(c, r) * (s.hours ?? 1)) } };
}
export function give(c: City, it: Items): void {
  for (const id in it) c.it[id as ItemId] = has(c, id as ItemId) + (it[id as ItemId] ?? 0);
}
export function award(c: City, p: Prize): void {
  if (p.it) give(c, { [p.it]: p.n ?? 1 });
  if (p.bag) gain(c.bag, p.bag);
}
export function spend(c: City, id: ItemId, n = 1): void {
  const left = has(c, id) - n;
  if (left > 0) c.it[id] = left;
  else delete c.it[id];
}
/** El trabajo en marcha que nombra una orden; null si ya acabó solo. */
function jobOf(c: City, j: JobRef): { left: (now: number) => number; cut: (ms: number) => void } | null {
  if (j.k === "train") {
    const q: TrainJob | undefined = c.train[0];
    return q && q.u === j.u && q.n === j.n ? { left: (now) => q.t0 + q.n * q.per - now, cut: (ms) => void (q.t0 -= ms) } : null;
  }
  const x = j.k === "build" ? c.builds.find((y) => y.b === j.b) : j.k === "study" ? (c.study?.id === j.id ? c.study : null) : j.k === "heal" ? c.heal : null;
  return x ? { left: (now) => x.t1 - now, cut: (ms) => void ((x.t0 -= ms), (x.t1 -= ms)) } : null;
}
/** Suma recursos sin pasar del almacén (las ascuas no tienen tope). */
export function store(c: City, b: Cost): Cost {
  const cap = capOf(c);
  const got: Cost = {};
  for (const k of RES) {
    const x = Math.max(0, Math.min(Math.floor(b[k] ?? 0), Math.max(0, Math.floor(cap - c.bag[k]))));
    if (x) got[k] = x;
  }
  if (b.asc) got.asc = b.asc;
  gain(c.bag, got);
  return got;
}

export function applyCity(c: City, cmd: CityCmd, now: number): CityEvent[] {
  const ev = advance(c, now);
  switch (cmd.t) {
    case "hatch": {
      if (c.dragon.born) fail("Tu dragona ya salió del huevo.");
      c.dragon.born = true;
      c.dragon.name = cleanName(cmd.name, 16) || "Ascua";
      ev.push({ k: "dragonUp", l: 1 });
      break;
    }
    case "dragonName":
      c.dragon.name = cleanName(cmd.name, 16) || c.dragon.name;
      break;
    case "build": {
      if (!own(BUILDINGS, cmd.b)) fail("No existe ese edificio.");
      const why = buildBlock(c, cmd.b);
      if (why) fail(why);
      if (c.builds.length >= crewsAt(c.b.fortaleza)) fail("Todas tus cuadrillas están ocupadas.");
      const l = nextLevel(c, cmd.b);
      need(c, buildCost(cmd.b, l));
      c.builds.push({ b: cmd.b, l, t0: now, t1: now + workSecs(c, cmd.b, l) * 1000 });
      break;
    }
    case "rush": {
      // si el trabajo ya acabó solo, no hay nada que cobrar ni de qué avisar
      const j = jobOf(c, cmd);
      if (!j) break;
      const left = j.left(now);
      need(c, { asc: rushCost(left) });
      j.cut(left);
      ev.push(...finish(c, now));
      break;
    }
    case "burn": {
      if (!own(VELAS, cmd.v)) fail("No existe esa vela.");
      const x = whole(cmd.x);
      if (!(x > 0) || x > has(c, cmd.v)) fail("Ya no te quedan velas de esas.");
      const j = jobOf(c, cmd);
      const left = j ? j.left(now) : 0;
      if (!j || left <= 0) break;
      const n = Math.min(x, Math.ceil(left / VELAS[cmd.v]));
      spend(c, cmd.v, n);
      c.c.vela += n;
      j.cut(Math.min(left, n * VELAS[cmd.v]));
      ev.push(...finish(c, now));
      break;
    }
    case "use": {
      const id = cmd.id;
      if (id !== "tregua" && !own(BOONS, id)) fail("Eso no se usa así.");
      if (!has(c, id)) fail(`Ya no te queda ${ITEMS[id].name.toLowerCase()}.`);
      if (id === "tregua") {
        if (c.war > now) fail("Tienes un ataque en camino a otra ciudad. La tregua se pide cuando llegue.");
        const z = Math.max(c.shield, now) + TRUCE;
        if (z > now + TRUCE_MAX) fail("Tu tregua ya no puede durar más. Guárdala para después.");
        c.shield = z;
      } else {
        const z = Math.max(c.boon[id] ?? 0, now) + BOONS[id].hours * HOUR;
        if (z > now + BOON_MAX) fail("Ya tienes para todo el día. Guárdalo para después.");
        c.boon[id] = z;
      }
      spend(c, id);
      break;
    }
    case "stop": {
      if (cmd.k === "build") {
        const i = c.builds.findIndex((x) => x.b === cmd.b);
        const j = c.builds[i] ?? fail("Esa obra ya terminó.");
        c.builds.splice(i, 1);
        store(c, times(buildCost(j.b, j.l), 0.8));
      } else if (cmd.k === "study") {
        const j = c.study?.id === cmd.id ? c.study! : fail("Ese estudio ya terminó.");
        c.study = null;
        store(c, times(knowCost(j.id, j.l), 0.8));
      } else {
        // puede haber dos tandas iguales: la más cercana al lugar que se tocó, sin pasarse
        let i = Math.min(whole(cmd.i), c.train.length - 1);
        while (i >= 0 && (c.train[i]!.u !== cmd.u || c.train[i]!.n !== cmd.n)) i--;
        const j = c.train[i] ?? fail("Esa tanda ya terminó.");
        c.train.splice(i, 1);
        store(c, times(TROOPS[j.u].cost, (j.n - j.got) * 0.8));
        if (i === 0 && c.train[0]) c.train[0].t0 = now;
      }
      break;
    }
    case "train": {
      if (!isTroop(cmd.u)) fail("No existe esa tropa.");
      const n = whole(cmd.n);
      if (!(n > 0)) fail("Elige cuántos entrenar.");
      const why = trainBlock(c, cmd.u);
      if (why) fail(why);
      if (c.train.length >= QUEUE_MAX) fail("Ya tienes cuatro tandas en espera.");
      if (roomUsed(c) + n * TROOPS[cmd.u].room > roomMax(c)) fail("No caben más. Construye o mejora las Casas.");
      need(c, times(TROOPS[cmd.u].cost, n));
      c.train.push({ u: cmd.u, n, got: 0, t0: now, per: trainPer(c, cmd.u) });
      break;
    }
    case "dismiss": {
      if (!isTroop(cmd.u)) fail("No existe esa tropa.");
      const n = whole(cmd.n);
      const have = c.troops[cmd.u] ?? 0;
      if (!(n > 0) || n > have) fail("No tienes tantos.");
      addArmy(c.troops, { [cmd.u]: -n });
      break;
    }
    case "heal": {
      if (c.heal) fail("Las camas ya están ocupadas.");
      const p = healPlan(c);
      if (!Object.keys(p.a).length) fail("No hay heridos.");
      need(c, p.cost);
      c.hurt = {};
      c.heal = { a: p.a, t0: now, t1: now + p.ms };
      break;
    }
    case "study": {
      if (!own(KNOW, cmd.id)) fail("No existe esa investigación.");
      if (c.study) fail("La Academia ya está investigando.");
      const why = studyBlock(c, cmd.id);
      if (why) fail(why);
      const l = know(c, cmd.id) + 1;
      need(c, knowCost(cmd.id, l));
      c.study = { id: cmd.id, l, t0: now, t1: now + studySecs(c, cmd.id, l) * 1000 };
      break;
    }
    case "feed": {
      const d = c.dragon;
      if (!d.born) fail("Todavía está en el huevo.");
      if (d.out) fail(`${d.name} está fuera.`);
      if (now < d.hungry) fail(`${d.name} todavía no tiene hambre.`);
      need(c, { com: feedFood(d.lvl) });
      d.hungry = now + FEED_EVERY;
      d.hp = Math.min(1, d.hp + 0.25);
      c.c.feed++;
      ev.push(...gainXp(c, feedXp(d.lvl)));
      break;
    }
    case "line": {
      const d = c.dragon;
      if (!own(LINES, cmd.id)) fail("No existe ese linaje.");
      if (stageOf(d.lvl, d.born) < 2) fail("El linaje se elige cuando deja de ser cría, en el nivel 5.");
      if (d.line === cmd.id) fail("Ya es de ese linaje.");
      if (d.line) need(c, { asc: 400 });
      d.line = cmd.id;
      break;
    }
    case "quest": {
      const q = QUESTS[c.quest] ?? fail("No quedan encargos por ahora.");
      if (!questDone(c, q)) fail("Todavía no está listo.");
      c.quest++;
      gain(c.bag, q.gift);
      ev.push({ k: "got", bag: q.gift });
      if (q.it) {
        give(c, q.it);
        ev.push({ k: "items", it: q.it });
      }
      if (q.xp) ev.push(...gainXp(c, q.xp));
      if (q.troops) addArmy(c.troops, q.troops);
      break;
    }
    case "daily": {
      const q = (Number.isInteger(cmd.i) ? DAILY(c)[cmd.i] : undefined) ?? fail("No existe ese encargo.");
      if (c.day.ok[cmd.i]) fail("Ya lo cobraste.");
      if (!dailyDone(c, q)) fail("Todavía no está listo.");
      c.day.ok[cmd.i] = true;
      gain(c.bag, q.gift);
      ev.push({ k: "got", bag: q.gift });
      if (c.day.ok.every(Boolean)) {
        give(c, DAILY_ITEMS);
        ev.push({ k: "items", it: DAILY_ITEMS });
      }
      break;
    }
    case "hide":
      c.hide = !!cmd.on;
      break;
    default:
      fail("Orden desconocida.");
  }
  return ev;
}
/** Cierra en el acto lo que acaba de vencer (al usar ascuas el reloj no se mueve). */
function finish(c: City, now: number): CityEvent[] {
  const t = c.t;
  c.t = now - 1;
  const ev = advance(c, now);
  c.t = Math.max(t, now);
  return ev;
}

/** Bajas en casa o fuera: una parte se salva y va a la enfermería. */
export function takeLosses(c: City, dead: Army, f = 1): Army {
  const save = Math.min(0.95, saveOf(c) * f);
  let free = beds(c);
  for (const u in c.hurt) free -= c.hurt[u as UnitId] ?? 0;
  if (c.heal) for (const u in c.heal.a) free -= c.heal.a[u as UnitId] ?? 0;
  const hurt: Army = {};
  for (const u in dead) {
    if (!isTroop(u)) continue;
    const n = Math.max(0, Math.min(free, Math.floor((dead[u] ?? 0) * save)));
    if (n > 0) {
      hurt[u] = n;
      free -= n;
    }
  }
  addArmy(c.hurt, hurt);
  return hurt;
}
/** Truena si alguna cuenta de la ciudad dejó de ser un número: así un error se nota donde nace y no se guarda. */
export function sound(c: City): void {
  for (const x of [c.t, c.shield, c.away, c.quest, c.dragon.lvl, c.dragon.xp, c.dragon.hp, power(c), c.war, ...Object.values(c.bag), ...Object.values(c.troops), ...Object.values(c.hurt), ...Object.values(c.it), ...Object.values(c.boon)]) if (!(x >= 0) || x === Infinity) throw new Error("La ciudad quedó con cuentas imposibles");
}
export const litFull = (c: City): boolean => c.lit.length >= litMax(c.b.fortaleza);
export const coinsOf = (b: Cost): [Coin, number][] => COINS.filter((k) => (b[k] ?? 0) > 0).map((k) => [k, b[k]!]);
export { PRODUCER };
