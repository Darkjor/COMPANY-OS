/**
 * Jugador automático: juega solo durante días y cuenta a qué ritmo avanza. Sirve para afinar costos y tiempos.
 *   node tools/balance.ts 5            cinco días
 *   node tools/balance.ts 5 -v         contando todo conforme pasa
 *   node tools/balance.ts 5 --llaves=10   como quien abre diez cofres más cada día
 *   node tools/balance.ts 5 --sin      sin timón, cofres ni velas
 */
import { forecast } from "../src/core/battle.ts";
import { advance, applyCity, buildBlock, capOf, know, nextLevel, power, rate, roomMax, roomUsed, store, studyBlock, takeLosses, trainBlock, gainXp, healPlan, workSecs } from "../src/core/city.ts";
import { addArmy, armyCount, armyThreat, BUILDING_IDS, buildCost, canPay, crewsAt, FORT_NEEDS, HOUR, KNOW_IDS, knowCost, litMax, marchMax, MIN, rushCost, TROOPS, UNITS } from "../src/core/data.ts";
import { dist } from "../src/core/hex.ts";
import { CHEST, CHEST_DRAWS, DAILY_ITEMS, draw, has, tideItems, VELA_IDS, VELAS, WHEEL } from "../src/core/premios.ts";
import { DAILY, dailyDone, dayOf, QUESTS, questAt, questDone } from "../src/core/quests.ts";
import { Rng } from "../src/core/rng.ts";
import { award, give, newCity, prizeOf, spend } from "../src/core/city.ts";
import type { Army, BuildingId, City, CityCmd, KnowId, TroopId, UnitId } from "../src/core/types.ts";
import { canFly, carry, guard, loadOf, mySide, respawn, siteCfg, siteLoot, siteXp, tideCfg, tideGift, tideXp, TIDE_REST } from "../src/core/war.ts";
import { inReach, marchSecs, sitesIn, spotOf, type Site } from "../src/core/world.ts";

const DAYS = Number(process.argv[2] ?? 5);
const LOUD = process.argv.includes("-v");
const EXTRA = Number(process.argv.find((x) => x.startsWith("--llaves="))?.slice(9) ?? 0);
const PRIZES = !process.argv.includes("--sin");
const seed = 7;
const home = spotOf(0)!;
let now = 1_800_000_000_000;
const t0 = now;
const c: City = newCity(now);
interface M { back: number; a: Army; dragon: boolean; loot: ReturnType<typeof siteLoot> }
let out: M[] = [];
const down = new Map<string, number>();
const marks: string[] = [];
const hhmm = (): string => {
  const m = (now - t0) / MIN;
  return m < 60 ? `${m.toFixed(1)}m` : m < 1440 ? `${(m / 60).toFixed(1)}h` : `${(m / 1440).toFixed(2)}d`;
};
const mark = (s: string): void => {
  marks.push(`${hhmm()} ${s}`);
  if (LOUD) console.log(hhmm(), s);
};
const act = (cmd: CityCmd): boolean => {
  try {
    for (const e of applyCity(c, cmd, now)) if (e.k === "dragonUp" && (e.l % 5 === 0 || e.l < 4)) mark(`dragona ${e.l}`);
    return true;
  } catch {
    return false;
  }
};
let fights = 0;
let losses = 0;
function raid(s: Site): boolean {
  const all = { ...c.troops };
  const front: Army = {};
  for (const u in all) if (u !== "porteador") front[u as UnitId] = all[u as UnitId]!;
  const dragon = canFly(c);
  for (const [frac, fly, solo] of [[0.35, false, 1], [0.6, false, 1], [1, false, 1], [1, dragon, 1], [1, dragon, 0]] as [number, boolean, number][]) {
    const a: Army = {};
    for (const u in front) if (!solo || u === "arquero") a[u as UnitId] = Math.floor(front[u as UnitId]! * frac);
    if (!armyCount(a)) continue;
    const f = forecast(siteCfg(seed, mySide(c, a, "abanico", fly), s));
    if (!f.win || f.loss > 0.05) continue;
    const loot = siteLoot(s);
    const want = Math.ceil(Math.max(0, (loot.com ?? 0) + (loot.mad ?? 0) + (loot.pie ?? 0) + (loot.hie ?? 0) - loadOf(c, a, fly)) / TROOPS.porteador.load);
    const p = Math.min(c.troops.porteador ?? 0, want);
    if (p) a.porteador = p;
    let spd = 99;
    let rm = 0;
    for (const u in a) {
      spd = Math.min(spd, UNITS[u as UnitId].spd);
      rm += (a[u as UnitId] ?? 0) * TROOPS[u as TroopId].room;
    }
    const secs = marchSecs(dist(home.q, home.r, s.q, s.r), spd, false, know(c, "marcha") * 0.07);
    addArmy(c.troops, a, -1);
    c.away += rm;
    if (fly) {
      c.dragon.out = true;
      c.dragon.hp = f.drake;
    }
    const left: Army = { ...a };
    addArmy(left, f.dead, -1);
    takeLosses(c, f.dead);
    fights++;
    losses += armyCount(f.dead);
    out.push({ back: now + secs * 2000, a: left, dragon: fly, loot: s.k === "fogaril" ? {} : carry(loot, loadOf(c, left, fly)) });
    if (s.k === "camp") {
      down.set(`${s.q},${s.r}`, now + respawn(s));
      c.c.camp++;
      c.c.campL = Math.max(c.c.campL, s.l);
    } else if (s.k === "fogaril") {
      c.lit.push({ q: s.q, r: s.r, k: s.res!, l: s.l });
      c.c.beacon++;
      down.set(`${s.q},${s.r}`, Infinity);
    }
    if (fly) gainXp(c, siteXp(s));
    c.away -= 0;
    (out[out.length - 1] as M & { rm: number }).rm = rm;
    return true;
  }
  return false;
}
function returns(): void {
  for (const m of out.filter((x) => x.back <= now)) {
    addArmy(c.troops, m.a);
    c.away -= (m as M & { rm: number }).rm;
    if (m.dragon) c.dragon.out = false;
    store(c, m.loot);
  }
  out = out.filter((x) => x.back > now);
}
const dice = new Rng(seed);
const rnd = (): number => dice.next();
let today = 0;
let opened = 0;
let burnt = 0;
/** Gira el timón, cobra los encargos del día, abre sus cofres y enciende cada vela donde no sobre nada. */
function prizes(): void {
  if (c.b.fortaleza < 3) return;
  const day = dayOf(now);
  if (!PRIZES) {
    // sin premios, los encargos que los piden se dan por hechos para no atorarse
    for (const k of ["spin", "chest", "vela"] as const) c.c[k] = Math.max(1, c.c[k]);
    c.it = {};
    return;
  }
  if (c.spin.d !== day || !c.spin.got) {
    const i = draw(WHEEL, rnd());
    const got = prizeOf(c, WHEEL[i]!, rnd());
    award(c, got);
    c.spin = { d: day, i, got };
    c.c.spin++;
  }
  if (today !== day) {
    today = day;
    if (EXTRA) give(c, { llave: EXTRA });
  }
  DAILY(c).forEach((x, i) => !c.day.ok[i] && dailyDone(c, x) && act({ t: "daily", i }));
  while (has(c, "llave")) {
    spend(c, "llave");
    c.c.chest++;
    opened++;
    for (let i = 0; i < CHEST_DRAWS; i++) award(c, prizeOf(c, CHEST[draw(CHEST, rnd())]!, rnd()));
  }
  for (const id of ["cosecha", "viento", "filo"] as const) if (has(c, id)) act({ t: "use", id });
  for (const v of [...VELA_IDS].reverse()) {
    for (const j of [...c.builds].sort((x, y) => y.t1 - x.t1)) {
      const x = Math.min(has(c, v), Math.floor((j.t1 - now) / VELAS[v]));
      if (x > 0 && act({ t: "burn", v, x, k: "build", b: j.b })) burnt += x * VELAS[v];
    }
    if (c.study) {
      const x = Math.min(has(c, v), Math.floor((c.study.t1 - now) / VELAS[v]));
      if (x > 0 && act({ t: "burn", v, x, k: "study", id: c.study.id })) burnt += x * VELAS[v];
    }
  }
}
const KP: KnowId[] = ["arqueria", "disciplina", "alcance", "agricultura", "tala", "arrullo", "canteria", "forja", "arquitectura", "escama", "medicina", "marcha", "despensa", "fuelle", "armadura", "armas", "arcano", "runas", "cetreria", "equitacion"];
function think(): void {
  advance(c, now);
  returns();
  for (let q = QUESTS[c.quest]; q && questDone(c, q); q = QUESTS[c.quest]) {
    act({ t: "quest" });
    mark(`encargo ${c.quest}: ${q.name}`);
  }
  const q = QUESTS[c.quest];
  if (!c.dragon.born) act({ t: "hatch", name: "Ascua" });
  if (c.dragon.lvl >= 5 && !c.dragon.line) act({ t: "line", id: "brasa" });
  act({ t: "feed" });
  if (Object.keys(c.hurt).length && !c.heal) act({ t: "heal" });
  // obras
  for (let g = 0; g < 4 && c.builds.length < crewsAt(c.b.fortaleza); g++) {
    const order: BuildingId[] = [];
    if (q?.goal.k === "b") order.push(q.goal.b);
    const nx = c.b.fortaleza + 1;
    if (!buildBlock(c, "fortaleza")) order.push("fortaleza");
    else for (const [b, l] of FORT_NEEDS[nx] ?? []) if (c.b[b] < l) order.push(b);
    order.push(...[...BUILDING_IDS].filter((b) => b !== "fortaleza").sort((a, b) => c.b[a] - c.b[b]));
    const b = order.find((x) => !buildBlock(c, x) && canPay(c.bag, buildCost(x, nextLevel(c, x))));
    if (!b || !act({ t: "build", b })) break;
  }
  // investigación
  if (!c.study) {
    const id = (q?.goal.k === "know" ? [q.goal.id] : []).concat(KP).filter((x) => !studyBlock(c, x) && canPay(c.bag, knowCost(x, know(c, x) + 1))).sort((a, b) => know(c, a) - know(c, b))[0];
    if (id) act({ t: "study", id });
  }
  // tropa
  const free = roomMax(c) - roomUsed(c);
  if (free > 0 && c.train.length < 2) {
    let u: TroopId = trainBlock(c, "arquero") ? "recluta" : "arquero";
    if ((c.troops.porteador ?? 0) < (c.troops.arquero ?? 0) * 0.12) u = "porteador";
    let n = Math.max(5, Math.min(free, Math.round(free / 2)));
    if (q?.goal.k === "have" && !trainBlock(c, q.goal.u)) {
      const [a, w] = questAt(c, q.goal);
      const inq = c.train.filter((j) => j.u === (q.goal as { u: TroopId }).u).reduce((s, j) => s + j.n - j.got, 0);
      if (a + inq < w) {
        u = q.goal.u;
        n = Math.min(w - a - inq, Math.floor(free / TROOPS[u].room));
      }
    }
    while (n > 0 && !canPay(c.bag, { com: (TROOPS[u].cost.com ?? 0) * n, mad: (TROOPS[u].cost.mad ?? 0) * n, pie: (TROOPS[u].cost.pie ?? 0) * n, hie: (TROOPS[u].cost.hie ?? 0) * n })) n = Math.floor(n * 0.7);
    if (n > 0) act({ t: "train", u, n });
  }
  // ascuas para esperas cortas
  for (const j of [...c.builds]) {
    const cost = rushCost(j.t1 - now);
    if (cost && cost <= Math.max(3, c.bag.asc * 0.05)) act({ t: "rush", k: "build", b: j.b });
  }
  prizes();
  if (q?.goal.k === "tide" || (c.b.muralla > 0 && c.tide.next <= now)) {
    if (c.tide.next <= now && !out.length) {
      const n = c.tide.best + 1;
      const f = forecast(tideCfg(seed, c, n, "abanico", canFly(c)));
      if (f.win && f.loss < 0.15) {
        c.tide.best = n;
        addArmy(c.troops, f.dead, -1);
        takeLosses(c, f.dead, 1.6);
        if (canFly(c)) c.dragon.hp = f.drake;
        store(c, tideGift(n));
        gainXp(c, tideXp(n));
        give(c, tideItems(n));
        if (n < 4 || n % 5 === 0) mark(`marea ${n}`);
      }
      c.tide.next = now + TIDE_REST;
    }
  }
  if (q?.goal.k === "c" && q.goal.c === "gate") c.c.gate = 1;
  if (q?.goal.k === "c" && ["ruin", "hold", "boss", "scout", "send"].includes(q.goal.c)) c.c[q.goal.c] = Math.max(c.c[q.goal.c], q.goal.n);
  // salidas
  while (out.length < marchMax(c.b.fortaleza)) {
    const near = sitesIn(seed, home.q, home.r, 12).filter((s) => (s.k === "camp" || (s.k === "fogaril" && c.lit.length < litMax(c.b.fortaleza))) && inReach(c, home.q, home.r, s.q, s.r) && (down.get(`${s.q},${s.r}`) ?? 0) <= now);
    near.sort((a, b) => (b.k === "fogaril" ? 1 : 0) - (a.k === "fogaril" ? 1 : 0) || b.l - a.l || dist(home.q, home.r, a.q, a.r) - dist(home.q, home.r, b.q, b.r));
    const mine = armyThreat(c.troops) * 1.5 + (canFly(c) ? c.dragon.lvl * 260 : 0);
    if (!near.filter((s) => armyThreat(guard(s).army) < mine).slice(0, 14).some((s) => raid(s))) break;
  }
}
let fort = 1;
let next = now + 24 * HOUR;
const wall = performance.now();
while (now - t0 < DAYS * 24 * HOUR) {
  const age = now - t0;
  const inDay = (age / HOUR) % 24;
  const session = age < 45 * MIN || (inDay < 15 && age % (2.5 * HOUR) < 12 * MIN);
  if (session) think();
  now += session ? 8000 : 5 * MIN;
  if (c.b.fortaleza !== fort) {
    fort = c.b.fortaleza;
    mark(`FORTALEZA ${fort} · poder ${power(c)} · arqueros ${c.troops.arquero ?? 0} · aforo ${roomMax(c)} · campamento ${c.c.campL}`);
  }
  if (now >= next) {
    next += 24 * HOUR;
    advance(c, now);
    mark(`— día ${Math.round((now - t0) / 86400000)}: fort ${c.b.fortaleza} drag ${c.dragon.lvl} poder ${power(c)} arq ${c.troops.arquero ?? 0}/${roomMax(c)} camp ${c.c.campL} (${c.c.camp}) marea ${c.tide.best} luces ${c.lit.length} asc ${Math.round(c.bag.asc)} com ${Math.round(c.bag.com)}/${capOf(c)} +${rate(c, "com")}/h bajas ${losses}/${fights}`);
  }
}
if (!LOUD) console.log(marks.join("\n"));
const q = QUESTS[c.quest];
console.log("encargo pendiente:", c.quest, q?.name, q ? questAt(c, q.goal) : "", "| edificios", BUILDING_IDS.map((b) => `${b.slice(0, 4)}${c.b[b]}`).join(" "), "| saberes", KNOW_IDS.map((k) => `${k.slice(0, 4)}${know(c, k)}`).join(" "));
console.log(`cofres ${opened} · velas encendidas ${(burnt / HOUR).toFixed(1)} h · llave por los encargos del día: ${DAILY_ITEMS.llave}`);
console.log(((performance.now() - wall) / 1000).toFixed(1), "s", workSecs(c, "granja", 2), healPlan(c).ms);
