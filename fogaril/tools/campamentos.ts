/**
 * Arma los campamentos para que la regla de los arqueros sea exacta: con CAMP_NEED arqueros sin mejoras se arrasa casi
 * sin bajas, con cualquier número menor se pierde y con cualquier número mayor se gana. Prueba mezclas parecidas a la del
 * diseño hasta dar con una que cumpla en todo el rango y la imprime.
 * Uso: node tools/campamentos.ts 4 7 9        (niveles a buscar)
 *      node tools/campamentos.ts --revisa     (comprueba la tabla actual)
 */
import { forecast } from "../src/core/battle.ts";
import { CAMP_NEED, CAMPS } from "../src/core/camps.ts";
import type { Army, FoeId } from "../src/core/types.ts";
import { cfgOf } from "./umbral.ts";

/** Proporción de cada enemigo por nivel: el diseño del que no hay que alejarse mucho. */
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
/** Bajas que se perdonan al ganar con los justos. */
const OK_LOSS = 0.03;
const run = (foe: Army, n: number): { win: boolean; loss: number } => forecast(cfgOf({ arquero: n }, foe));
const good = (foe: Army, n: number): boolean => {
  const f = run(foe, n);
  return f.win && f.loss <= OK_LOSS;
};
const scale = (m: Army, k: number): Army => {
  const out: Army = {};
  for (const u in m) out[u as FoeId] = Math.max(1, Math.round(m[u as FoeId]! * k));
  return out;
};
/** Cantidades de arqueros que se prueban: todas las cercanas al corte y un barrido parejo del resto. */
function* below(N: number, every: number): Generator<number> {
  for (let i = 1; i <= 12; i++) yield N - i;
  for (let n = N - 13; n > N * 0.3; n -= every) yield Math.floor(n);
}
function* above(N: number, every: number): Generator<number> {
  for (let i = 1; i <= 6; i++) yield N + i;
  for (let n = N + 7; n < N * 2.4; n += every) yield Math.floor(n);
}
/** Cuántas veces se rompe la regla, dejando de contar al pasar de `cap`. */
export function faults(foe: Army, N: number, every: number, cap = 1e9): number {
  let bad = good(foe, N) ? 0 : 50;
  if (bad >= cap) return bad;
  for (const n of below(N, every)) if (run(foe, n).win && ++bad >= cap) return bad;
  for (const n of above(N, every)) if (!good(foe, n) && ++bad >= cap) return bad;
  return bad;
}
const say = (a: Army): string => `{ ${Object.entries(a).map(([k, v]) => `${k}: ${v}`).join(", ")} }`;

if (process.argv[1]?.endsWith("campamentos.ts")) {
  if (process.argv.includes("--revisa")) {
    const only = process.argv.slice(2).map(Number).filter((x) => x > 0);
    for (let l = 1; l <= 12; l++) if (!only.length || only.includes(l)) console.log(l, CAMP_NEED[l], say(CAMPS[l]!), "faltas:", faults(CAMPS[l]!, CAMP_NEED[l]!, Math.max(1, CAMP_NEED[l]! / 700)));
  } else {
    let seed = Number(process.env.SEMILLA ?? 7);
    const rnd = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const limit = Number(process.env.SEGUNDOS ?? 80) * 1000;
    for (const l of process.argv.slice(2).map(Number)) {
      const N = CAMP_NEED[l]!;
      const t0 = Date.now();
      let best: Army = CAMPS[l]!;
      let bad = faults(best, N, N / 60);
      let mix: Army = MIX[l]!;
      let tries = 0;
      while (bad > 0 && Date.now() - t0 < limit) {
        tries++;
        const m: Army = {};
        const wide = tries % 3 ? 0.18 : 0.5;
        const from = tries % 4 ? mix : MIX[l]!;
        for (const u in from) m[u as FoeId] = u === "ahogado" ? 1 : from[u as FoeId]! * (1 + (rnd() * 2 - 1) * wide);
        // el grupo más grande que todavía se gana con los justos
        let lo = N * 0.2;
        let hi = N * 2;
        while (hi - lo > 0.5) {
          const k = (lo + hi) / 2;
          if (good(scale(m, k), N)) lo = k;
          else hi = k;
        }
        let foe = scale(m, lo);
        for (let i = 0; i < 40; i++) {
          const more = { ...foe, ahogado: foe.ahogado! + 1 };
          if (!good(more, N)) break;
          foe = more;
        }
        const f = faults(foe, N, N / 60, bad);
        if (f < bad) {
          bad = f;
          best = foe;
          mix = m;
        }
      }
      const all = faults(best, N, Math.max(1, N / 1500));
      console.log(`${l} pide ${N} · ${say(best)} · faltas ${bad}, a fondo ${all} · ${tries} intentos en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  }
}
