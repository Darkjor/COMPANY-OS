// @vitest-environment happy-dom
/** Fotos de batallas sueltas, para revisar efectos con los ojos. Solo corre con LIENZO=<carpeta con @napi-rs/canvas>. */
import { mkdirSync } from "node:fs";
import { expect, test, vi } from "vitest";
import * as L from "./lienzo.ts";
import type { Army, LineId } from "../src/core/types.ts";
import type { Place } from "../src/client/render/battle.ts";

vi.mock("../src/client/gl.ts", async () => await import("./lienzo.ts"));
const DIR = "/tmp/fotos-fogaril";
const casos: [string, Place, number, LineId | null, Army, Army, number[]][] = [
  ["puerta", "puerta", 2, null, { recluta: 40 }, { ahogado: 48 }, [2.6, 5, 11]],
  ["campamento", "campamento", 10, "tormenta", { arquero: 260, alabardero: 80 }, { ahogado: 160, sabueso: 60, hachero: 40, nigromante: 8 }, [3, 6]],
  ["cumbre", "cumbre", 16, "brasa", { arquero: 900, mago: 60, golem: 12, aguila: 20 }, { recluta: 700, caballero: 120, gigante: 6 }, [3, 7]],
];
test.skipIf(!L.canPhoto)("fotos de batalla", async () => {
  mkdirSync(DIR, { recursive: true });
  const { BattleScene } = await import("../src/client/render/battle.ts");
  const { newCity } = await import("../src/core/city.ts");
  const { mySide } = await import("../src/core/war.ts");
  const { NO_MODS } = await import("../src/core/battle.ts");
  for (const [n, place, lvl, line, mia, suya, veces] of casos) {
    const c = newCity(0);
    Object.assign(c.dragon, { born: true, lvl, line });
    const S = new BattleScene({ seed: 5, sides: [mySide(c, mia, "abanico", true), { army: suya, mods: NO_MODS, form: "muro", dragon: null }], wall: null, waves: [], ticks: 2400, tie: 1 }, place);
    const g = new L.GL(document.createElement("canvas")) as never;
    (g as L.GL).resize();
    const v = S.view;
    v.W = 390; v.H = 844; v.ox = 195; v.oy = 400;
    S.size?.(390, 844);
    S.ready = false;
    S.b.auto = false;
    let t = 0;
    let soplos = 0;
    for (const [i, hasta] of veces.entries()) {
      while (t < hasta) {
        t += 1 / 30;
        if (S.b.can(0, "aliento") && soplos < 3 && t > 1) { S.cast("aliento", 0, 6, 0.3, -1); soplos++; }
        (g as L.GL).begin();
        S.frame(g, t, 1 / 30);
      }
      await L.loadAll();
      L.openPhoto();
      (g as L.GL).begin();
      S.frame(g, t, 1 / 60);
      L.savePhoto(`${DIR}/pelea-${n}-${i + 1}.png`);
    }
  }
  expect([...L.vista.faltan]).toEqual([]);
}, 60_000);
