/** Lo que el juego promete en pantalla se comprueba peleando: los números exactos de arqueros y quién le gana a quién. */
import { describe, expect, it } from "vitest";
import { Battle, NO_MODS, forecast } from "../src/core/battle.ts";
import { CAMP_NEED, CAMPS } from "../src/core/camps.ts";
import { advise, COUNTER, fearsOf, HURTS, winsOf } from "../src/core/contras.ts";
import { FOE_IDS, FOES, TROOP_IDS, TROOPS, UNITS } from "../src/core/data.ts";
import { BEASTS, PAGES, RUINS } from "../src/core/libro.ts";
import { QUESTS } from "../src/core/quests.ts";
import type { Army, FoeId, TroopId } from "../src/core/types.ts";
import { bossCfg } from "../src/core/war.ts";
import { against, cfg, duel, MINE, roomFor, THEIRS } from "../tools/contras.ts";

const LEVELS = CAMP_NEED.slice(1).map((n, i) => [i + 1, n] as const);
const shoot = (n: number, l: number): Battle => new Battle(cfg({ arquero: n }, CAMPS[l]!), true).run();

describe("cincuenta arqueros, no cuarenta y nueve", () => {
  it.each(LEVELS)("campamento %i: con %i se arrasa y con uno menos no vuelve nadie", (l, n) => {
    const w = shoot(n, l);
    expect(w.win).toBe(0);
    expect(1 - (w.survivors(0).arquero ?? 0) / n).toBeLessThanOrEqual(l <= 5 ? 0 : 0.03);
    const f = shoot(n - 1, l);
    expect(f.win).toBe(1);
    expect(f.survivors(0).arquero ?? 0).toBe(0);
  });
  it.each(LEVELS)("campamento %i: ni antes de %i se gana ni después se pierde", (l, n) => {
    for (let i = 1; i <= 24; i++) {
      expect(shoot(Math.floor((n * i) / 25), l).win, `con ${Math.floor((n * i) / 25)}`).toBe(1);
      expect(shoot(Math.ceil(n * (1 + (i * 1.4) / 24)), l).win, `con ${Math.ceil(n * (1 + (i * 1.4) / 24))}`).toBe(0);
    }
  });
  it("cada nivel trae más que el anterior", () => {
    const size = (a: Army): number => Object.entries(a).reduce((s, [u, n]) => s + n * UNITS[u as FoeId].hp, 0);
    for (let l = 2; l <= 12; l++) expect(size(CAMPS[l]!), `nivel ${l}`).toBeGreaterThan(size(CAMPS[l - 1]!));
  });
});

describe("quién le gana a quién", () => {
  const pairs = MINE.flatMap((e) => COUNTER[e].map((u) => [u, e] as const));
  it.each(pairs)("%s le gana a %s con el mismo lugar", (u, e) => {
    for (const room of [200, 800, 3000]) expect(duel(u, e, room), `${room} lugares`).toBeGreaterThan(0);
  });
  it.each([800, 3000])("contra cada criatura se recomienda lo mejor (%i lugares)", (room) => {
    const t = against(room);
    for (const e of THEIRS) {
      COUNTER[e].forEach((u, i) => expect(t[u][e], `${u} contra ${e}`).toBeGreaterThanOrEqual(i ? 0.75 : 0.97));
      for (const u of HURTS[e]) expect(t[u][e], `${u} contra ${e}`).toBeLessThanOrEqual(0.4);
    }
  });
  it("contra los capitanes también", () => {
    for (const e of ["sargazo", "farera", "anclas"] as const) {
      const need = Object.fromEntries(MINE.map((u) => [u, roomFor(u, e)])) as Record<TroopId, number>;
      const best = Math.min(...MINE.map((u) => need[u]));
      COUNTER[e].forEach((u, i) => expect(best / need[u], `${u} contra ${e}`).toBeGreaterThanOrEqual(i ? 0.9 : 0.97));
      for (const u of HURTS[e]) expect(best / need[u], `${u} contra ${e}`).toBeLessThanOrEqual(0.42);
    }
  });
  it("contra Nácar, magos y caballeros hacen más daño que nadie", () => {
    const dmg = (u: TroopId): number => Math.max(...(["abanico", "muro", "cuna"] as const).map((form) => new Battle(bossCfg(1, { army: { [u]: Math.round(1000 / TROOPS[u].room) }, mods: NO_MODS, form, dragon: null }, 1e9, 1), true).run().bossDmg));
    const all = [...MINE].sort((a, b) => dmg(b) - dmg(a));
    expect(all.slice(0, 2)).toEqual([...COUNTER.nacar]);
    for (const u of HURTS.nacar) expect(dmg(u) / dmg(all[0]!)).toBeLessThan(0.4);
  });
  it("nadie es invencible y todos sirven contra alguien", () => {
    for (const u of MINE) {
      expect(fearsOf(u).length, u).toBeGreaterThan(0);
      // reclutas y arqueros ganan de otra forma: unos dan la cara y los otros no dejan que nadie llegue
      if (u !== "recluta" && u !== "arquero") expect(winsOf(u).length, u).toBeGreaterThan(1);
    }
  });
  it("sin alabarderos no alcanza; con alabarderos, sí", () => {
    for (const l of [3, 4, 5, 6, 8]) {
      const n = Math.round(CAMP_NEED[l]! * 0.7);
      const best = (a: Army): number => Math.max(...(["abanico", "muro", "cuna"] as const).map((f) => { const r = forecast(cfg(a, CAMPS[l]!, f)); return r.win ? 1 - r.loss : 0; }));
      expect(best({ arquero: n }), `nivel ${l} sin escolta`).toBe(0);
      expect(best({ arquero: n, alabardero: Math.round(CAMP_NEED[l]! * 0.15) }), `nivel ${l} con alabarderos`).toBeGreaterThan(0.5);
    }
  });
  it("el consejo pesa a todo el ejército", () => {
    expect(advise({ sabueso: 100, gargola: 40 })[0]).toBe("alabardero");
    expect(advise({ gigante: 5 })).toEqual(["mago"]);
    expect(advise({ ahogado: 60 })[0]).toBe("minotauro");
    expect(advise({})).toEqual([]);
  });
});

describe("el libro de Yesca", () => {
  it("habla de todas las criaturas", () => {
    for (const u of FOE_IDS) {
      expect(BEASTS[u].lore.length, u).toBeGreaterThan(30);
      expect(BEASTS[u].how.length, u).toBeGreaterThan(30);
      expect(FOES[u].name.length).toBeGreaterThan(3);
    }
    for (const u of TROOP_IDS) expect(TROOPS[u].tip.length, u).toBeGreaterThan(30);
  });
  it("cada página se abre cuando toca", () => {
    const at = (x: { tide?: number; boss?: number; quest?: number; spin?: number }) => PAGES.filter((p) => p.open({ tide: { best: x.tide ?? 0 }, c: { boss: x.boss ?? 0, spin: x.spin ?? 0 }, quest: x.quest ?? 0 } as never)).map((p) => p.id);
    expect(at({})).toEqual(["bruma"]);
    expect(at({ tide: 1 })).toEqual(["bruma", "ultima"]);
    expect(at({ tide: 15, boss: 1, spin: 1, quest: QUESTS.length })).toEqual(PAGES.map((p) => p.id));
    expect(RUINS).toHaveLength(12);
    for (const p of PAGES) expect(p.id === "bruma" || p.lock.length > 5).toBe(true);
  });
});
