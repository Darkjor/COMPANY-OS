import { describe, expect, it } from "vitest";
import { Battle, cleanOrders, forecast, NO_MODS, type BattleCfg, type DragonSnap } from "../src/core/battle.ts";
import { CAMP_NEED, CAMPS } from "../src/core/camps.ts";
import { advance, applyCity, newCity, rate, roomMax, roomUsed } from "../src/core/city.ts";
import { armyCount, BUILDING_IDS, HOUR, MIN, TROOP_IDS } from "../src/core/data.ts";
import { DAILY, goalText, QUESTS } from "../src/core/quests.ts";
import type { Army, City } from "../src/core/types.ts";
import { bossCfg, gateCfg, mySide, siteCfg, tideCfg } from "../src/core/war.ts";
import { siteAt, sitesIn, spotOf, WORLD_MAX } from "../src/core/world.ts";

const T0 = 1_800_000_000_000;
const DRAGON: DragonSnap = { lvl: 12, atk: 900, hp: 9000, hpMax: 9000, regen: 3.4, line: "tormenta" };
const cfg = (a: Army, b: Army, dragon: DragonSnap | null = null): BattleCfg => ({ seed: 1, sides: [{ army: a, mods: NO_MODS, form: "abanico", dragon }, { army: b, mods: NO_MODS, form: "muro", dragon: null }], wall: null, waves: [], ticks: 2400, tie: 1 });

describe("la regla de los arqueros", () => {
  it("50 arqueros arrasan un campamento de nivel 1 sin una baja", () => {
    const f = forecast(cfg({ arquero: 50 }, CAMPS[1]!));
    expect(f.win).toBe(true);
    expect(armyCount(f.dead)).toBe(0);
  });
  it("con 49 no vuelve ninguno", () => {
    const f = forecast(cfg({ arquero: 49 }, CAMPS[1]!));
    expect(f.win).toBe(false);
    expect(f.dead.arquero).toBe(49);
  });
  it("se cumple en los primeros cinco niveles", () => {
    for (let l = 1; l <= 5; l++) {
      const n = CAMP_NEED[l]!;
      const f = forecast(cfg({ arquero: n }, CAMPS[l]!));
      expect([l, f.win, armyCount(f.dead)]).toEqual([l, true, 0]);
      expect(forecast(cfg({ arquero: n - 1 }, CAMPS[l]!)).dead.arquero).toBe(n - 1);
    }
  });
  it("con infantería al frente, faltar uno ya no es el fin", () => {
    const f = forecast(cfg({ arquero: 49, recluta: 30 }, CAMPS[1]!));
    expect(f.win).toBe(true);
  });
});

describe("batallas", () => {
  it("son deterministas", () => {
    const c = cfg({ arquero: 300, alabardero: 80, mago: 20, minotauro: 6 }, CAMPS[6]!, DRAGON);
    const a = new Battle(c).run();
    const b = new Battle(JSON.parse(JSON.stringify(c)) as BattleCfg).run();
    expect(b.k).toBe(a.k);
    expect(b.survivors(0)).toEqual(a.survivors(0));
    expect(b.survivors(1)).toEqual(a.survivors(1));
    expect(b.drakeHp(0)).toBe(a.drakeHp(0));
  });
  it("el servidor repite igual lo que hizo la dragona sola", () => {
    const c = cfg({ arquero: 260, alabardero: 60 }, CAMPS[6]!, DRAGON);
    const a = new Battle(c, true).run();
    expect(a.orders.length).toBeGreaterThan(0);
    const orders = cleanOrders(JSON.parse(JSON.stringify(a.orders)));
    const b = new Battle(c, false).run(orders);
    expect([b.k, b.win, b.survivors(0)]).toEqual([a.k, a.win, a.survivors(0)]);
  });
  it("las órdenes de quien juega se repiten igual aunque lleguen sin energía", () => {
    const c = cfg({ arquero: 200, recluta: 80 }, CAMPS[5]!, DRAGON);
    const live = new Battle(c, false);
    while (!live.over) {
      if (live.k % 17 === 3) live.order("aliento", ((live.k * 7) % 30) - 15, 10, 1, 1);
      if (live.k % 90 === 5) live.order("picado", 0, 12, 0, 1);
      live.step();
    }
    const again = new Battle(c, false).run(cleanOrders(JSON.parse(JSON.stringify(live.orders))));
    expect([again.k, again.win, again.survivors(0), again.drakeHp(0)]).toEqual([live.k, live.win, live.survivors(0), live.drakeHp(0)]);
  });
  it("tirar órdenes inventadas no rompe nada", () => {
    expect(cleanOrders("hola")).toEqual([]);
    expect(cleanOrders([{ k: 1.5, s: "aliento", x: 0, y: 0, dx: 0, dy: 1 }, { k: 5, s: "bomba", x: 0, y: 0, dx: 0, dy: 1 }, { k: 6, s: "aliento", x: 999, y: 0, dx: 0, dy: 1 }, { k: 7, s: "aliento", x: NaN, y: 0, dx: 0, dy: 1 }])).toEqual([]);
  });
  it("toda batalla termina", () => {
    for (let l = 1; l <= 12; l++) expect(new Battle(cfg({ golem: 3 * l, arquero: 40 * l }, CAMPS[l]!, DRAGON)).run().over).toBe(true);
  });
});

describe("ciudad", () => {
  const born = (): City => {
    const c = newCity(T0);
    applyCity(c, { t: "hatch", name: "Ascua" }, T0);
    return c;
  };
  it("produce lo mismo de un jalón que a pedacitos", () => {
    const a = born();
    const b = born();
    advance(a, T0 + 5 * HOUR);
    for (let i = 1; i <= 300; i++) advance(b, T0 + i * MIN);
    expect(Math.abs(a.bag.com - b.bag.com)).toBeLessThan(0.01);
    expect(a.bag.com).toBeGreaterThan(3000 + rate(a, "com") * 4.9);
  });
  it("construye, entrena y respeta el aforo", () => {
    const c = born();
    applyCity(c, { t: "build", b: "cuartel" }, T0);
    advance(c, T0 + MIN);
    expect(c.b.cuartel).toBe(1);
    expect(() => applyCity(c, { t: "train", u: "arquero", n: 5 }, T0 + MIN)).toThrow(/Cuartel nivel 2/);
    applyCity(c, { t: "train", u: "recluta", n: 30 }, T0 + MIN);
    advance(c, T0 + MIN + 45_000);
    expect(c.troops.recluta).toBeGreaterThan(5);
    expect(c.troops.recluta).toBeLessThan(30);
    expect(roomUsed(c)).toBe(30);
    advance(c, T0 + 10 * MIN);
    expect(c.troops.recluta).toBe(30);
    c.bag.com = c.bag.mad = c.bag.hie = 1e6;
    expect(() => applyCity(c, { t: "train", u: "recluta", n: roomMax(c) }, T0 + 10 * MIN)).toThrow(/No caben/);
  });
  it("no deja gastar lo que no hay ni construir de más", () => {
    const c = born();
    expect(() => applyCity(c, { t: "build", b: "academia" }, T0)).toThrow(/Fortaleza/);
    c.bag.mad = 0;
    expect(() => applyCity(c, { t: "build", b: "granja" }, T0)).toThrow(/recursos/);
  });
  it("cancelar no regala recursos", () => {
    const c = born();
    const m = c.bag.mad;
    applyCity(c, { t: "build", b: "granja" }, T0);
    applyCity(c, { t: "stop", k: "build", i: 0 }, T0);
    expect(c.bag.mad).toBeLessThanOrEqual(m);
    expect(c.builds.length).toBe(0);
  });
  it("la puerta se gana con reclutas y la cría", () => {
    const c = born();
    c.troops.recluta = 30;
    expect(new Battle(gateCfg(1, c), true).run().win).toBe(0);
  });
  it("la primera Marea se puede resistir", () => {
    const c = born();
    c.troops = { arquero: 90, recluta: 40 };
    c.b.muralla = 1;
    expect(new Battle(tideCfg(1, c, 1, "abanico", true), true).run().win).toBe(0);
  });
  it("Nácar recibe daño y cobra bajas", () => {
    const c = born();
    c.troops = { arquero: 400, alabardero: 200 };
    const b = new Battle(bossCfg(1, mySide(c, c.troops, "abanico", true), 1e7, 1), true).run();
    expect(b.bossDmg).toBeGreaterThan(10_000);
    expect(armyCount(b.survivors(0))).toBeLessThan(600);
  });
});

describe("mundo", () => {
  it("cada ciudad tiene cerca dos campamentos de nivel 1 y un fogaril", () => {
    for (const n of [0, 1, 7, 40, 111, WORLD_MAX - 1]) {
      const s = spotOf(n)!;
      const near = sitesIn(99, s.q, s.r, 1);
      expect(near.filter((x) => x.k === "camp" && x.l === 1).length).toBe(2);
      expect(near.filter((x) => x.k === "fogaril").length).toBe(1);
    }
  });
  it("Nácar está en el centro y nadie nace encima de nadie", () => {
    expect(siteAt(5, 0, 0)!.k).toBe("nacar");
    const all = new Set(Array.from({ length: WORLD_MAX }, (_, i) => `${spotOf(i)!.q},${spotOf(i)!.r}`));
    expect(all.size).toBe(WORLD_MAX);
    expect(spotOf(WORLD_MAX)).toBeNull();
  });
  it("los sitios no cambian", () => {
    expect(JSON.stringify(sitesIn(3, 14, 0, 6))).toBe(JSON.stringify(sitesIn(3, 14, 0, 6)));
    const s = sitesIn(3, 14, 0, 3).find((x) => x.k === "camp")!;
    expect(siteCfg(1, { army: {}, mods: NO_MODS, form: "muro", dragon: null }, s).sides[1].army).toEqual(CAMPS[s.l]);
  });
});

describe("textos", () => {
  it("todos los encargos se entienden", () => {
    for (const q of QUESTS) expect([q.id, goalText(q.goal).length > 5, q.say.length > 10]).toEqual([q.id, true, true]);
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
    expect(DAILY(newCity(T0)).length).toBe(3);
    expect(BUILDING_IDS.length).toBe(13);
    expect(TROOP_IDS.length).toBe(9);
  });
});
