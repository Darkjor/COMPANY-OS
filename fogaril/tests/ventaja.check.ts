/** Defender siempre pesa más: con la misma tropa nadie arrasa a nadie, por rápido que haya crecido. */
import { describe, expect, it } from "vitest";
import { Battle } from "../src/core/battle.ts";
import { award, dragonForce, mods, newCity, prizeOf, roomMax } from "../src/core/city.ts";
import { armyRoom, BUILDING_IDS, HOUR, KNOW_IDS } from "../src/core/data.ts";
import { CHEST } from "../src/core/premios.ts";
import type { Army, City, FormId, LineId } from "../src/core/types.ts";
import { guardForm, home, mySide, pvpCfg } from "../src/core/war.ts";

const T0 = 1_800_000_000_000;
const FORMS: FormId[] = ["abanico", "muro", "cuna"];
/** Partes de lugar en las Casas, no de cabezas: un golem ocupa lo que ocupan muchos reclutas. */
const by = (p: Army): Army => Object.fromEntries(Object.entries(p).map(([u, x]) => [u, (x * 1000) / armyRoom({ [u]: 1 } as Army)]));
const fit = (a: Army, room: number): Army => {
  const k = room / armyRoom(a);
  return Object.fromEntries(Object.entries(a).map(([u, n]) => [u, Math.max(1, Math.round(n! * k))]));
};
const MIX: Record<string, { a: Army; from: number }> = {
  "puros arqueros": { a: by({ arquero: 1 }), from: 4 },
  "arqueros y reclutas": { a: by({ arquero: 0.65, recluta: 0.35 }), from: 4 },
  "arqueros y alabarderos": { a: by({ arquero: 0.6, alabardero: 0.4 }), from: 4 },
  "con caballeros": { a: by({ arquero: 0.5, alabardero: 0.25, caballero: 0.25 }), from: 6 },
  "con magos": { a: by({ arquero: 0.45, alabardero: 0.3, mago: 0.25 }), from: 8 },
  "de todo": { a: by({ arquero: 0.4, alabardero: 0.25, caballero: 0.1, mago: 0.1, golem: 0.15 }), from: 10 },
};
/** Dos ciudades iguales en todo: edificios, saberes y dragona. */
const LINES: (LineId | null)[] = [null, "brasa", "basalto", "tormenta"];
function city(f: number, line: LineId | null): City {
  const c = newCity(T0);
  for (const b of BUILDING_IDS) c.b[b] = f;
  c.b.muralla = Math.max(0, f - 1);
  for (const id of KNOW_IDS) c.know[id] = Math.floor(f / 2.5);
  const lvl = Math.round(f * 1.2);
  Object.assign(c.dragon, { born: true, lvl, line: lvl >= 5 ? line : null, hp: line ? 1 : 0.1 });
  return c;
}
/** ¿Gana quien ataca con `k` veces el lugar que ocupa la guardia? */
function falls(f: number, line: LineId | null, guard: Army, atk: Army, form: FormId, k: number, touch?: (a: City) => void): boolean {
  const D = city(f, line);
  const room = roomMax(D) * 0.8;
  D.troops = fit(guard, room);
  const A = city(f, line);
  touch?.(A);
  return new Battle(pvpCfg(7, mySide(A, fit(atk, room * k), form, !!line), D, {}), true).run().win === 0;
}

describe("la ventaja de quien defiende", () => {
  for (const f of [4, 6, 8, 10, 11, 12]) {
    it(`Fortaleza ${f}: con un cuarto más de la misma tropa todavía no se gana`, () => {
      const won: string[] = [];
      for (const [n, m] of Object.entries(MIX)) if (f >= m.from) for (const line of LINES) for (const form of FORMS) if (falls(f, line, m.a, m.a, form, 1.25)) won.push(`${n} en ${form}, dragona: ${line}`);
      expect(won).toEqual([]);
    });
  }
  it("ni con el Filo nuevo del timón encendido", () => {
    const won: string[] = [];
    for (const f of [6, 10, 12]) for (const [n, m] of Object.entries(MIX)) if (f >= m.from) for (const line of LINES) for (const form of FORMS) if (falls(f, line, m.a, m.a, form, 1.1, (a) => (a.boon.filo = T0 + HOUR))) won.push(`${f}: ${n} en ${form}, dragona: ${line}`);
    expect(won).toEqual([]);
  });
  it("una guardia de todo un poco resiste a cualquier ejército de su tamaño", () => {
    const ATK: Army[] = [{ arquero: 1 }, { caballero: 1 }, { minotauro: 1 }, { golem: 1 }, { aguila: 1 }, { golem: 0.5, mago: 0.5 }, { caballero: 0.5, arquero: 0.5 }, { aguila: 0.4, arquero: 0.6 }, { mago: 0.5, alabardero: 0.5 }];
    const won: string[] = [];
    for (const f of [10, 12]) for (const a of ATK) for (const form of FORMS) if (falls(f, null, MIX["de todo"]!.a, by(a), form, 1)) won.push(`${f}: ${JSON.stringify(a)} en ${form}`);
    expect(won).toEqual([]);
  });
  it("pero nadie es intocable: con la tropa que le gana y bastante gente, una ciudad cae", () => {
    const some = (f: number, line: LineId | null, guard: Army, atk: Army, k: number): boolean => FORMS.some((x) => falls(f, line, guard, atk, x, k));
    // a los tiradores les cae encima una carga de minotauros
    for (const line of LINES) {
      expect([line, some(8, line, by({ arquero: 1 }), by({ minotauro: 1 }), 1.4)]).toEqual([line, true]);
      expect([line, some(10, line, MIX["arqueros y reclutas"]!.a, by({ minotauro: 1 }), 1.4)]).toEqual([line, true]);
    }
    for (const f of [6, 10, 12]) for (const n of ["puros arqueros", "arqueros y alabarderos"]) expect([f, n, some(f, null, MIX[n]!.a, MIX[n]!.a, 3)]).toEqual([f, n, true]);
    expect(some(12, "brasa", MIX["de todo"]!.a, MIX["de todo"]!.a, 2.4)).toBe(true);
  });
  it("cada nivel de Muralla suma, y hasta sin ella se defiende mejor que se ataca", () => {
    for (let l = 0; l < 20; l++) {
      expect(home(l + 1).hp).toBeGreaterThan(home(l).hp);
      expect(home(l + 1).atk).toBeGreaterThan(home(l).atk);
    }
    expect(home(0).hp * home(0).atk).toBeGreaterThan(1.4);
    const f = (wall: number): boolean => {
      const D = city(6, null);
      D.b.muralla = wall;
      D.troops = { arquero: 600, alabardero: 200 };
      return new Battle(pvpCfg(7, mySide(city(6, null), { arquero: 600, alabardero: 200 }, "abanico", false), D, {}), true).run().win === 0;
    };
    expect([f(0), f(5)]).toEqual([false, false]);
  });
  it("la guardia se forma según con qué cuenta", () => {
    expect(guardForm({ arquero: 400 })).toBe("abanico");
    expect(guardForm({ arquero: 100, recluta: 900, alabardero: 300 })).toBe("muro");
    expect(guardForm({})).toBe("muro");
  });
  it("lo que sale de un cofre no cambia nada en una batalla: solo da tiempo y recursos", () => {
    const c = city(10, "brasa");
    const before = JSON.stringify([mods(c), dragonForce(c), c.troops, mySide(c, { arquero: 900 }, "abanico", true)]);
    for (const s of CHEST) for (const x of [0, 0.3, 0.6, 0.99]) award(c, prizeOf(c, s, x));
    expect(JSON.stringify([mods(c), dragonForce(c), c.troops, mySide(c, { arquero: 900 }, "abanico", true)])).toBe(before);
  });
});
