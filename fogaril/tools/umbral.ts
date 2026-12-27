/** Busca cuántos arqueros hacen falta contra cada grupo y qué pasa con uno menos. */
import { forecast, NO_MODS, type BattleCfg } from "../src/core/battle.ts";
import type { Army } from "../src/core/types.ts";

export const cfgOf = (mine: Army, foe: Army): BattleCfg => ({
  seed: 1, sides: [{ army: mine, mods: NO_MODS, form: "abanico", dragon: null }, { army: foe, mods: NO_MODS, form: "muro", dragon: null }], wall: null, waves: [], ticks: 2400, tie: 1,
});
export function need(foe: Army, u: "arquero" = "arquero"): number {
  let lo = 1;
  let hi = 8;
  while (!forecast(cfgOf({ [u]: hi }, foe)).win) hi *= 2;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (forecast(cfgOf({ [u]: m }, foe)).win) hi = m;
    else lo = m + 1;
  }
  return lo;
}
if (process.argv[1]?.endsWith("umbral.ts")) {
  const t0 = performance.now();
  let runs = 0;
  for (const foe of [{ ahogado: 40 }, { ahogado: 60 }, { ahogado: 40, arponero: 10 }, { ahogado: 40, sabueso: 12 }, { ahogado: 100, arponero: 30, sabueso: 20 }, { ahogado: 200, hachero: 40, arponero: 60, sabueso: 40, nigromante: 8 }, { ahogado: 300, hachero: 120, arponero: 150, sabueso: 80, gargola: 40, gigante: 6 }] as Army[]) {
    const n = need(foe);
    const f = (k: number): string => {
      runs++;
      const r = forecast(cfgOf({ arquero: k }, foe));
      return `${k}: ${r.win ? "gana" : "pierde"} ${r.dead.arquero ?? 0} caídos ${r.secs.toFixed(0)}s`;
    };
    console.log(JSON.stringify(foe), "→", n, "|", [n - 3, n - 1, n, n + 1, Math.round(n * 1.1), Math.round(n * 1.5)].map(f).join(" · "));
  }
  console.log(((performance.now() - t0) / 1000).toFixed(1), "s");
}
