/** El timón, los cofres, las velas y las mejoras: cuánto dan, qué nunca dan y que nadie pueda sacarles de más. */
import { describe, expect, it } from "vitest";
import { advance, applyCity, dragonForce, mods, newCity, prizeOf, rate, sound, upgrade } from "../src/core/city.ts";
import { HOUR, MIN, RES, TROOPS } from "../src/core/data.ts";
import { ascuasAt, BOON_IDS, BOON_MAX, BOONS, CHEST, CHEST_AT_ONCE, CHEST_DRAWS, draw, has, haste, ITEM_IDS, ITEMS, tideItems, TRUCE, TRUCE_MAX, VELA_IDS, WHEEL, type Prize, type Slot } from "../src/core/premios.ts";
import { DAILY, nextDay, QUESTS } from "../src/core/quests.ts";
import { Rng } from "../src/core/rng.ts";
import type { City, ItemId, Items } from "../src/core/types.ts";
import { mesa, patch, Player } from "./mesa.ts";
import type { CityDoc } from "../src/server/game.ts";

const T0 = 1_800_000_000_000;
const DAY = 24 * HOUR;
function town(fn: (c: City) => void = () => undefined): City {
  const c = newCity(T0);
  Object.assign(c.b, { fortaleza: 6, granja: 6, aserradero: 6, cantera: 6, mina: 6, almacen: 8, casas: 6, cuartel: 5, academia: 5, enfermeria: 5, muralla: 5, atalaya: 5, nido: 4 });
  Object.assign(c.bag, { com: 5000, mad: 5000, pie: 5000, hie: 5000, asc: 500 });
  fn(c);
  return c;
}
/** Lo que tiene alguien, sumando lo que dice cada premio: para comparar con lo que quedó guardado. */
const tally = (l: readonly Prize[], start: Items = {}): Items => {
  const out: Items = { ...start };
  for (const p of l) if (p.it) out[p.it] = (out[p.it] ?? 0) + (p.n ?? 1);
  return out;
};

describe("las tablas", () => {
  it("cada una suma cien: lo que dice la pantalla es la probabilidad de verdad", () => {
    for (const l of [WHEEL, CHEST]) expect(l.reduce((s, x) => s + x.w, 0)).toBe(100);
  });
  it("nunca dan tropa, y cada casilla da una sola cosa que existe", () => {
    for (const s of [...WHEEL, ...CHEST]) {
      expect([s.it, s.asc, s.hours].filter((x) => x !== undefined)).toHaveLength(1);
      if (s.it) expect(ITEM_IDS).toContain(s.it);
      expect(Object.keys(TROOPS)).not.toContain(s.it);
      for (const x of [0, 0.5, 0.999]) for (const k of Object.keys(prizeOf(town(), s, x).bag ?? {})) expect([...RES, "asc"]).toContain(k);
    }
  });
  it("de un cofre solo sale tiempo y recursos: nada que ayude a pelear, ni treguas, ni otra llave", () => {
    for (const s of CHEST) if (s.it) expect(VELA_IDS).toContain(s.it);
    for (const id of ["filo", "temple", "viento", "cosecha", "tregua", "llave"] as ItemId[]) expect(CHEST.some((s) => s.it === id)).toBe(false);
  });
  it("el sorteo respeta la tabla", () => {
    const r = new Rng(9);
    for (const l of [WHEEL, CHEST] as (readonly Slot[])[]) {
      const n = l.map(() => 0);
      for (let i = 0; i < 120_000; i++) n[draw(l, r.next())]!++;
      l.forEach((s, i) => expect(Math.abs(n[i]! / 1200 - s.w)).toBeLessThan(0.6));
      expect([draw(l, 0), draw(l, 0.999_999_9), draw(l, 1)]).toEqual([0, l.length - 1, l.length - 1]);
    }
  });
  it("las llaves de la Marea llegan con sus capitanes, y nada más", () => {
    expect([1, 4, 5, 6, 15, 25].map((n) => tideItems(n).llave ?? 0)).toEqual([0, 0, 1, 0, 1, 1]);
  });
  it("todo lo que se guarda tiene nombre y dice para qué sirve", () => {
    for (const id of ITEM_IDS) expect([ITEMS[id].name.length > 3, /\.$/.test(ITEMS[id].desc)]).toEqual([true, true]);
  });
});

describe("las velas", () => {
  const work = (c: City, h: number): void => void c.builds.push({ b: "casas", l: 7, t0: T0, t1: T0 + h * HOUR });
  it("quitan exactamente lo que dicen", () => {
    const c = town((x) => (work(x, 5), (x.it = { v60: 3 })));
    applyCity(c, { t: "burn", v: "v60", x: 2, k: "build", b: "casas" }, T0 + MIN);
    expect([c.builds[0]!.t1 - T0, has(c, "v60"), c.c.vela]).toEqual([3 * HOUR, 1, 2]);
  });
  it("no se gastan más de las que hacen falta", () => {
    const c = town((x) => (work(x, 1), (x.it = { v15: 9 })));
    const ev = applyCity(c, { t: "burn", v: "v15", x: 9, k: "build", b: "casas" }, T0 + 20 * MIN);
    expect([c.b.casas, has(c, "v15"), c.builds.length]).toEqual([7, 6, 0]);
    expect(ev.some((e) => e.k === "built")).toBe(true);
  });
  it("sirven igual en un estudio, una tanda y la Enfermería", () => {
    const c = town((x) => {
      x.study = { id: "tala", l: 1, t0: T0, t1: T0 + 2 * HOUR };
      x.train = [{ u: "recluta", n: 60, got: 0, per: 60_000, t0: T0 }];
      x.hurt = { recluta: 5 };
      x.heal = { a: { recluta: 5 }, t0: T0, t1: T0 + HOUR };
      x.it = { v60: 3, v15: 1 };
    });
    applyCity(c, { t: "burn", v: "v60", x: 1, k: "study", id: "tala" }, T0);
    expect(c.study!.t1).toBe(T0 + HOUR);
    applyCity(c, { t: "burn", v: "v15", x: 1, k: "train", u: "recluta", n: 60 }, T0);
    expect([c.troops.recluta, c.train[0]!.got]).toEqual([15, 15]);
    applyCity(c, { t: "burn", v: "v60", x: 1, k: "heal" }, T0);
    expect([c.heal, c.troops.recluta]).toEqual([null, 20]);
    expect(c.it).toEqual({ v60: 1 });
  });
  it("sobre algo que ya acabó no se gastan, y sin tenerlas no hay nada que encender", () => {
    const c = town((x) => (x.it = { v5: 1 }));
    applyCity(c, { t: "burn", v: "v5", x: 1, k: "build", b: "casas" }, T0);
    expect(c.it).toEqual({ v5: 1 });
    work(c, 1);
    for (const [v, x] of [["v60", 1], ["v5", 2], ["v5", 0], ["v5", -1], ["v5", 0.5], ["v5", NaN]] as const) expect(() => applyCity(structuredClone(c), { t: "burn", v, x, k: "build", b: "casas" }, T0)).toThrow(/No te quedan|Ya no te quedan/);
    expect(() => applyCity(c, { t: "burn", v: "constructor" as never, x: 1, k: "build", b: "casas" }, T0)).toThrow(/No existe/);
    expect(() => applyCity(c, { t: "burn", v: "llave" as never, x: 1, k: "build", b: "casas" }, T0)).toThrow(/No existe/);
  });
});

describe("las mejoras", () => {
  it("se usan, se acaban y no se amontonan más de un día", () => {
    const c = town((x) => (x.it = { cosecha: 5, filo: 1 }));
    for (let i = 0; i < 3; i++) applyCity(c, { t: "use", id: "cosecha" }, T0);
    expect(c.boon.cosecha).toBe(T0 + BOON_MAX);
    expect(() => applyCity(c, { t: "use", id: "cosecha" }, T0)).toThrow(/todo el día/);
    expect(has(c, "cosecha")).toBe(2);
    expect(() => applyCity(c, { t: "use", id: "temple" }, T0)).toThrow(/no te queda/);
    for (const id of ["llave", "v5", "constructor", ""]) expect(() => applyCity(c, { t: "use", id: id as never }, T0)).toThrow();
  });
  it("la Buena cosecha se cobra solo mientras duró, aunque nadie estuviera viendo", () => {
    const solo = town();
    const base = rate(solo, "com");
    const c = town((x) => (x.it = { cosecha: 1 }));
    applyCity(c, { t: "use", id: "cosecha" }, T0);
    expect(rate(c, "com")).toBe(Math.round(base * 1.25));
    advance(c, T0 + 20 * HOUR);
    const rich = 5000 + rate({ ...solo, boon: { cosecha: T0 + 1 } } as City, "com") * BOONS.cosecha.hours + base * (20 - BOONS.cosecha.hours);
    expect(Math.abs(c.bag.com - rich)).toBeLessThan(3);
    // mirando a cada rato da lo mismo que volver al día siguiente
    const d = town((x) => (x.it = { cosecha: 1 }));
    applyCity(d, { t: "use", id: "cosecha" }, T0);
    for (let t = T0; t <= T0 + 20 * HOUR; t += 7 * MIN) advance(d, t);
    advance(d, T0 + 20 * HOUR);
    expect(Math.abs(d.bag.com - c.bag.com)).toBeLessThan(3);
  });
  it("el Filo pega un décimo más y no toca nada más", () => {
    const c = town();
    const a = mods(c);
    c.boon.filo = T0 + HOUR;
    const b = mods(c);
    expect([b.atk / a.atk, b.tiro / a.tiro]).toEqual([1.1, 1.1]);
    expect({ ...b, atk: 0, tiro: 0 }).toEqual({ ...a, atk: 0, tiro: 0 });
    expect(dragonForce(c)).toEqual(dragonForce(town()));
  });
  it("el Viento no apura a nadie que vaya contra una ciudad", () => {
    const c = town((x) => (x.boon.viento = T0 + HOUR));
    expect([haste(c, false), haste(c, true), haste(town(), false)]).toEqual([0.7, 1, 1]);
  });
  it("la Tregua se suma a la que ya tengas, hasta dos días, y no se pide con un ataque en camino", () => {
    const c = town((x) => ((x.it = { tregua: 9 }), (x.shield = 0)));
    applyCity(c, { t: "use", id: "tregua" }, T0);
    expect(c.shield).toBe(T0 + TRUCE);
    c.war = T0 + 10 * MIN;
    expect(() => applyCity(c, { t: "use", id: "tregua" }, T0)).toThrow(/en camino/);
    for (let i = 0; i < 5; i++) applyCity(c, { t: "use", id: "tregua" }, T0 + 10 * MIN);
    expect(c.shield).toBe(T0 + TRUCE * 6);
    expect(() => applyCity(c, { t: "use", id: "tregua" }, T0 + 10 * MIN)).toThrow(/ya no puede durar más/);
    expect(c.shield).toBeLessThanOrEqual(T0 + 10 * MIN + TRUCE_MAX);
    expect(has(c, "tregua")).toBe(3);
  });
});

describe("ciudades guardadas antes de todo esto", () => {
  it("se ponen al día sin perder nada", () => {
    const c = town((x) => ((x.quest = 34), (x.c.camp = 71), (x.troops = { arquero: 500 })));
    const old = structuredClone(c) as unknown as Record<string, unknown> & { c: Record<string, unknown>; day: { base: Record<string, unknown> } };
    for (const k of ["it", "boon", "spin", "war"]) delete old[k];
    for (const k of ["spin", "chest", "vela"]) (delete old.c[k], delete old.day.base[k]);
    old.v = 1;
    const now = JSON.parse(JSON.stringify(old)) as City;
    expect(upgrade(now)).toBe(true);
    expect(upgrade(now)).toBe(false);
    expect(now).toEqual({ ...c, quest: 37 });
    advance(now, T0 + DAY);
    sound(now);
  });
  it("quien no había llegado a esos encargos los encuentra en su lugar", () => {
    const at = QUESTS.findIndex((q) => q.id === "timon");
    expect(QUESTS.slice(at, at + 3).map((q) => q.id)).toEqual(["timon", "cofre", "vela"]);
    expect(at).toBe(20);
    const c = { ...town((x) => (x.quest = 19)), v: 1 } as City;
    upgrade(c);
    expect(c.quest).toBe(19);
  });
});

describe("en el servidor", () => {
  const rich = async (fn: (c: City) => void = () => undefined): Promise<Player> => {
    const p = await new Player().join();
    await p.cheat((c) => (Object.assign(c.b, { fortaleza: 6, granja: 5, almacen: 9 }), (c.quest = 9), fn(c)));
    return p;
  };
  it("el timón gira una vez al día: pedirlo otra vez enseña lo mismo y no da nada", async () => {
    const p = await rich();
    const a = (await p.do("spin")).spin as { i: number; got: Prize; again: boolean };
    await p.do("sync");
    const kept = JSON.stringify([p.s.city.it, p.s.city.bag.asc]);
    expect(p.s.city.it).toEqual(tally([a.got]));
    for (let i = 0; i < 4; i++) expect((await p.do("spin")).spin).toEqual({ ...a, again: true });
    await p.do("sync");
    expect(JSON.stringify([p.s.city.it, p.s.city.bag.asc])).toBe(kept);
    expect(p.s.city.c.spin).toBe(1);
    mesa.now = nextDay(mesa.now) - 1000;
    expect(((await p.do("spin")).spin as { again: boolean }).again).toBe(true);
    mesa.now += 1000;
    expect(((await p.do("spin")).spin as { again: boolean }).again).toBe(false);
  });
  it("cae donde le toca y paga lo que dice cada gajo", async () => {
    const p = await rich();
    let edge = 0;
    for (const [i, s] of WHEEL.entries()) {
      mesa.now = nextDay(mesa.now) + MIN;
      const x = (edge + s.w / 2) / 100;
      edge += s.w;
      mesa.env.luck = () => x;
      await p.do("sync");
      const [it, asc] = [{ ...p.s.city.it }, p.s.city.bag.asc];
      const r = (await p.do("spin")).spin as { i: number; got: Prize };
      expect(r.i).toBe(i);
      await p.do("sync");
      expect(p.s.city.it).toEqual(tally([r.got], it));
      expect(p.s.city.bag.asc - asc).toBe(s.asc ? ascuasAt(s.asc, 6) : 0);
    }
  });
  it("cada cofre cuesta una llave y trae tres cosas; si se pierde la respuesta, no se vuelve a cobrar", async () => {
    const p = await rich((c) => (c.it = { llave: 12 }));
    const a = (await p.do("chest", { i: "uno", n: 1 })).got as Prize[];
    expect(a).toHaveLength(CHEST_DRAWS);
    expect((await p.do("chest", { i: "uno", n: 1 })).got).toEqual(a);
    await p.do("sync");
    expect(p.s.city.it).toEqual(tally(a, { llave: 11 }));
    const b = (await p.do("chest", { i: "dos", n: CHEST_AT_ONCE })).got as Prize[];
    expect(b).toHaveLength(CHEST_DRAWS * CHEST_AT_ONCE);
    await p.do("sync");
    expect(p.s.city.it).toEqual(tally([...a, ...b], { llave: 1 }));
    expect(p.s.city.c.chest).toBe(11);
    expect((await p.do("chest", { i: "tres", n: 2 })).err).toMatch(/No te alcanzan/);
    for (const n of [0, -1, 11, 0.9, "10", null, NaN, 1e9]) expect([n, (await p.do("chest", { i: `x${String(n)}`, n })).err]).toEqual([n, expect.stringMatching(/hasta 10/)]);
    await p.do("chest", { i: "cuatro", n: 1 });
    expect((await p.do("chest", { i: "cinco", n: 1 })).err).toMatch(/Necesitas una llave/);
  });
  it("los recursos de un cofre salen de lo que produce tu ciudad", async () => {
    const p = await rich((c) => (c.it = { llave: 1 }));
    let edge = 0;
    for (const s of CHEST) {
      if (s.hours) break;
      edge += s.w;
    }
    const turns = [edge / 100 + 0.01, 0];
    mesa.env.luck = () => turns[0]!;
    await p.do("sync");
    const want = RES.map((r) => rate(p.s.city, r) * 3);
    const got = (await p.do("chest", { i: "a", n: 1 })).got as Prize[];
    for (const g of got) expect(want).toContain(Object.values(g.bag!)[0]);
  });
  it("los tres encargos del día dejan una llave, una sola vez", async () => {
    const p = await rich((c) => {
      c.dragon.born = true;
      for (const d of DAILY(c)) c.c[d.c] = c.day.base[d.c] + d.n;
    });
    const r = await p.cmd({ t: "daily", i: 0 }, { t: "daily", i: 1 });
    expect([r.err, p.s.city.it.llave]).toEqual([undefined, undefined]);
    await p.cmd({ t: "daily", i: 2 });
    expect(p.s.city.it.llave).toBe(1);
    for (const i of [0, 1, 2]) await p.cmd({ t: "daily", i });
    expect(p.s.city.it.llave).toBe(1);
  });
  it("la quinta Marea sube una llave, y se dice en el informe", async () => {
    const p = await rich((c) => ((c.dragon.born = true), (c.dragon.lvl = 12), (c.tide.best = 4), (c.b.muralla = 6), (c.b.casas = 9), (c.troops = { arquero: 1500, alabardero: 400 })));
    const t = (await p.do("home", { w: "marea", form: "abanico", dragon: true })).ticket;
    const r = await p.do("fight", { id: t.id, orders: null });
    expect([r.win, (r.report as { it?: Items }).it, p.s.city.it.llave]).toEqual([true, { llave: 1 }, 1]);
  });
  it("con un ataque en camino a otra persona no hay tregua; si se da la vuelta, sí", async () => {
    const a = await rich((c) => ((c.shield = 0), (c.troops = { arquero: 600 }), (c.b.atalaya = 14), (c.it = { tregua: 2 })));
    const b = await rich((c) => ((c.shield = 0), (c.troops = { arquero: 500 })));
    const m = await a.do("send", { q: b.s.me.q, r: b.s.me.r, army: { arquero: 300 } });
    expect(m.err).toBeUndefined();
    expect((await a.cmd({ t: "use", id: "tregua" })).err).toMatch(/en camino/);
    await a.do("recall", { id: a.s.marches[0]!.id });
    expect((await a.cmd({ t: "use", id: "tregua" })).err).toBeUndefined();
    expect(a.s.city.shield).toBe(mesa.now + TRUCE);
    expect((await b.do("send", { q: a.s.me.q, r: a.s.me.r, army: { arquero: 300 } })).err).toMatch(/en tregua/);
  });
  it("el halcón dice qué mejoras tiene encendidas quien defiende", async () => {
    const a = await rich((c) => (c.b.atalaya = 20));
    const b = await rich((c) => ((c.shield = 0), (c.boon = { temple: mesa.now + 5 * HOUR, filo: mesa.now - 1 })));
    expect((await a.do("send", { kind: "halcon", q: b.s.me.q, r: b.s.me.r })).err).toBeUndefined();
    mesa.now += HOUR;
    await a.do("sync");
    const r = (await a.do("reports")).reports.find((x) => x.k === "halcon");
    expect(r?.spy?.boon).toEqual(["temple"]);
  });
  it("el Viento acorta el viaje a un campamento y no el viaje a una ciudad", async () => {
    const p = await rich((c) => ((c.troops = { arquero: 900 }), (c.b.atalaya = 14)));
    const foe = await rich((c) => ((c.shield = 0), (c.troops = { arquero: 800 })));
    const go = async (to: { q: number; r: number }): Promise<number> => {
      expect((await p.do("send", { ...to, army: { arquero: 60 } })).err).toBeUndefined();
      const m = p.s.marches.at(-1)!;
      const ms = m.t1 - m.t0;
      await p.do("recall", { id: m.id });
      mesa.now += 10 * MIN;
      await p.do("sync");
      return ms;
    };
    const [camp, town] = [p.near("camp", 1), { q: foe.s.me.q, r: foe.s.me.r }];
    const calm = [await go(camp), await go(town)];
    await p.cheat((c) => (c.boon.viento = mesa.now + HOUR));
    expect((await go(camp)) / calm[0]!).toBeCloseTo(0.7, 2);
    expect(await go(town)).toBe(calm[1]);
  });
  it("nadie puede escribir en la ciudad lo que no se ganó", async () => {
    const p = await rich((c) => (c.it = { v5: 1 }));
    for (const id of BOON_IDS) expect((await p.cmd({ t: "use", id })).err).toMatch(/no te queda/);
    expect((await p.cmd({ t: "burn", v: "v480", x: 1, k: "build", b: "casas" })).err).toMatch(/no te quedan/);
    // una respuesta que trae lo guardado no depende de lo que mande el navegador
    await patch<CityDoc>("cty", p.s.me.uid, (d) => void (d.box = { id: "viejo", got: [{ it: "v480", n: 1 }] }));
    expect((await p.do("chest", { i: "viejo", n: 1 })).got).toEqual([{ it: "v480", n: 1 }]);
    await p.do("sync");
    expect(p.s.city.it).toEqual({ v5: 1 });
  });
});
