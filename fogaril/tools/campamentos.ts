/** Ajusta cada campamento para que haga falta exactamente el número de arqueros de CAMP_NEED. Escribe la tabla. */
import { readFileSync, writeFileSync } from "node:fs";
import { forecast } from "../src/core/battle.ts";
import { CAMP_NEED } from "../src/core/camps.ts";
import { addArmy, armyCount } from "../src/core/data.ts";
import type { Army } from "../src/core/types.ts";
import { cfgOf } from "./umbral.ts";

/** Proporción de cada enemigo por nivel. */
const MIX: Army[] = [
  {},
  { ahogado: 1 },
  { ahogado: 1, sabueso: 0.10 },
  { ahogado: 1, sabueso: 0.18, hachero: 0.03 },
  { ahogado: 1, sabueso: 0.22, hachero: 0.08 },
  { ahogado: 1, sabueso: 0.20, hachero: 0.12, nigromante: 0.02 },
  { ahogado: 1, sabueso: 0.24, hachero: 0.18, nigromante: 0.03, arponero: 0.03 },
  { ahogado: 1, sabueso: 0.26, hachero: 0.24, nigromante: 0.03, arponero: 0.05, gargola: 0.05 },
  { ahogado: 1, sabueso: 0.28, hachero: 0.30, nigromante: 0.04, arponero: 0.08, gargola: 0.08 },
  { ahogado: 1, sabueso: 0.30, hachero: 0.36, nigromante: 0.04, arponero: 0.10, gargola: 0.10, gigante: 0.004 },
  { ahogado: 1, sabueso: 0.32, hachero: 0.42, nigromante: 0.05, arponero: 0.12, gargola: 0.12, gigante: 0.008 },
  { ahogado: 1, sabueso: 0.34, hachero: 0.48, nigromante: 0.05, arponero: 0.14, gargola: 0.14, gigante: 0.012 },
  { ahogado: 1, sabueso: 0.36, hachero: 0.54, nigromante: 0.06, arponero: 0.16, gargola: 0.16, gigante: 0.016 },
];
const scale = (m: Army, k: number): Army => {
  const out: Army = {};
  for (const u in m) {
    const n = Math.round(m[u as "ahogado"]! * k);
    if (n > 0) out[u as "ahogado"] = n;
  }
  return out;
};
const ok = (foe: Army, n: number): boolean => {
  const f = forecast(cfgOf({ arquero: n }, foe));
  return f.win && f.loss <= 0.02;
};
const out: string[] = ["  {},"];
for (let l = 1; l <= 12; l++) {
  const N = CAMP_NEED[l]!;
  let lo = 0;
  let hi = N * 3;
  for (let i = 0; i < 40 && hi - lo > 0.25; i++) {
    const m = (lo + hi) / 2;
    if (ok(scale(MIX[l]!, m), N)) lo = m;
    else hi = m;
  }
  let foe = scale(MIX[l]!, lo);
  // remata de uno en uno con ahogados para que con uno menos ya no alcance
  for (let i = 0; i < 60; i++) {
    const more = addArmy({ ...foe }, { ahogado: 1 });
    if (!ok(more, N)) break;
    foe = more;
  }
  // y luego prueba cambios pequeños hasta que el corte caiga justo entre N − 1 y N
  const cliff = (a: Army): boolean => ok(a, N) && !forecast(cfgOf({ arquero: N - 1 }, a)).win;
  if (!cliff(foe)) {
    const kinds = Object.keys(foe) as (keyof Army)[];
    busca: for (let r = 1; r <= 14; r++) {
      for (const u of kinds) {
        for (const v of kinds) {
          for (const [i, j] of [[r, 0], [-r, 0], [r, -1], [-r, 1], [1, -r], [-1, r], [r, -r]]) {
            const a = addArmy(addArmy({ ...foe }, { [u]: i! }), { [v]: j! });
            if (Object.values(a).every((n) => n! >= 0) && cliff(a)) {
              foe = a;
              break busca;
            }
          }
        }
      }
    }
  }
  const say = (n: number): string => {
    const f = forecast(cfgOf({ arquero: n }, foe));
    return `${n}: ${f.win ? "gana" : "pierde"} −${f.dead.arquero ?? 0}`;
  };
  console.log(l, JSON.stringify(foe), armyCount(foe), "|", [Math.round(N * 0.9), N - 1, N, N + 1, Math.round(N * 1.15), Math.round(N * 1.5)].map(say).join(" · "));
  out.push(`  ${JSON.stringify(foe).replace(/"/g, "").replace(/([:,])/g, "$1 ").replace("{", "{ ").replace("}", " }")},`);
}
if (process.argv.includes("--escribe")) {
  const p = new URL("../src/core/camps.ts", import.meta.url);
  const s = readFileSync(p, "utf8");
  writeFileSync(p, s.replace(/export const CAMPS: readonly Army\[\] = \[[\s\S]*?\n\];/, `export const CAMPS: readonly Army[] = [\n${out.join("\n")}\n];`));
}
