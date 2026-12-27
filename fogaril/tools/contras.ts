/** Mide quién le gana a quién en el motor de verdad: con el mismo gasto o el mismo lugar, cuántos enemigos vence cada tropa. */
import { Battle, NO_MODS, type BattleCfg, type Side } from "../src/core/battle.ts";
import { FOES, TROOPS } from "../src/core/data.ts";
import type { Army, FoeId, FormId, TroopId, UnitId } from "../src/core/types.ts";

export const MINE: TroopId[] = ["recluta", "arquero", "alabardero", "caballero", "mago", "minotauro", "golem", "aguila"];
export const THEIRS: FoeId[] = ["ahogado", "sabueso", "hachero", "arponero", "nigromante", "gargola", "gigante"];
export const price = (u: TroopId): number => Object.values(TROOPS[u].cost).reduce((s, x) => s + x, 0);
const side = (army: Army, form: FormId): Side => ({ army, mods: NO_MODS, form, dragon: null });
export const cfg = (a: Army, b: Army, fa: FormId = "abanico", fb: FormId = "muro"): BattleCfg => ({ seed: 1, sides: [side(a, fa), side(b, fb)], wall: null, waves: [], ticks: 2400, tie: 1 });
const FORMS3: FormId[] = ["abanico", "muro", "cuna"];
/** La mejor formación para cada quien. */
export const wins = (a: Army, b: Army, fb: FormId = "muro"): boolean => FORMS3.some((f) => new Battle(cfg(a, b, f, fb), true).run().win === 0);
/** El grupo más grande que vence un ejército fijo. */
export function most(a: Army, of: (n: number) => Army, top = 40000): number {
  let lo = 0;
  let hi = 8;
  while (hi < top && wins(a, of(hi))) { lo = hi; hi *= 2; }
  while (hi - lo > Math.max(1, lo * 0.02)) {
    const m = (lo + hi) >> 1;
    if (wins(a, of(m))) lo = m;
    else hi = m;
  }
  return lo;
}
/** Fuerza de referencia de un grupo, para comparar enemigos distintos entre sí. */
export const mass = (u: UnitId): number => { const d = { ...TROOPS, ...FOES }[u]; return Math.sqrt((d.hp / (1 - d.arm)) * d.dps); };

/**
 * Duelo con el mismo lugar de cada lado y cada quien con su mejor formación. Positivo: lo que conserva a. Negativo: lo
 * que conserva b.
 */
export function duel(a: TroopId, b: TroopId, room: number): number {
  const na = Math.max(1, Math.round(room / TROOPS[a].room));
  const nb = Math.max(1, Math.round(room / TROOPS[b].room));
  let best = -9;
  for (const fa of FORMS3) {
    let worst = 9;
    for (const fb of FORMS3) {
      const r = new Battle(cfg({ [a]: na }, { [b]: nb }, fa, fb), true).run();
      worst = Math.min(worst, r.win === 0 ? (r.survivors(0)[a] ?? 0) / na : -Math.max((r.survivors(1)[b] ?? 0) / nb, 0.01));
    }
    best = Math.max(best, worst);
  }
  return best;
}
/** Qué tan buena es cada tropa contra cada criatura con el mismo lugar: 1 es la mejor. */
export function against(room: number): Record<TroopId, Record<FoeId, number>> {
  const raw = MINE.map((u) => THEIRS.map((e) => most({ [u]: Math.max(1, Math.round(room / TROOPS[u].room)) }, (k) => (e === "nigromante" ? { ahogado: k * 4, nigromante: k } : { [e]: k })) * mass(e)));
  const top = THEIRS.map((_, j) => Math.max(...raw.map((r) => r[j]!)));
  return Object.fromEntries(MINE.map((u, i) => [u, Object.fromEntries(THEIRS.map((e, j) => [e, raw[i]![j]! / top[j]!]))])) as Record<TroopId, Record<FoeId, number>>;
}
/** Lugares que hacen falta para vencer a un capitán que viene solo. */
export function roomFor(u: TroopId, e: FoeId, n = 1): number {
  const R = TROOPS[u].room;
  const ok = (x: number): boolean => wins({ [u]: Math.ceil(x / R) }, { [e]: n });
  let lo = 0;
  let hi = 4;
  while (hi < 1e6 && !ok(hi)) { lo = hi; hi *= 2; }
  while (hi - lo > lo * 0.03 + 1) {
    const m = (lo + hi) >> 1;
    if (ok(m)) hi = m;
    else lo = m;
  }
  return hi;
}

if (process.argv[1]?.endsWith("contras.ts")) {
  const pad = (l: string[]): string => l.map((x) => x.slice(0, 9).padStart(11)).join("");
  for (const room of [200, 800, 3000]) {
    console.log(`\nTropa contra tropa, ${room} lugares de cada lado: + conserva la de la izquierda, − la de arriba\n${"".padEnd(12)}${pad(MINE)}`);
    for (const a of MINE) console.log(a.padEnd(12) + pad(MINE.map((b) => (a === b ? "·" : String(Math.round(duel(a, b, room) * 100))))));
    const t = against(room);
    console.log(`\nTropa contra criatura, ${room} lugares: 100 = la mejor\n${"".padEnd(12)}${pad(THEIRS)}`);
    for (const a of MINE) console.log(a.padEnd(12) + pad(THEIRS.map((e) => String(Math.round(t[a][e] * 100)))));
  }
  console.log(`\nLugares para vencer a cada capitán\n${"".padEnd(12)}${pad(MINE)}`);
  for (const e of ["sargazo", "farera", "anclas"] as FoeId[]) console.log(e.padEnd(12) + pad(MINE.map((u) => String(roomFor(u, e)))));
}
