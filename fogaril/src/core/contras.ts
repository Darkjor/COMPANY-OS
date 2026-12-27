/**
 * Quién le gana a quién. La pantalla lo enseña (Cuartel, hoja de cada sitio y libro de Yesca) y tests/contras.check.ts
 * lo comprueba peleando en el motor: con el mismo lugar de cada lado, la primera de la lista es la mejor o casi. Si
 * cambias números de una unidad, corre esa prueba; `node tools/contras.ts` da la tabla completa.
 */
import { TROOP_IDS, UNITS } from "./data.ts";
import type { Army, FoeId, TroopId, UnitId } from "./types.ts";

/** Qué tropa conviene contra cada quien, de mejor a peor. */
export const COUNTER: Record<UnitId, readonly TroopId[]> = {
  porteador: [],
  recluta: ["minotauro", "golem"],
  arquero: ["caballero", "aguila"],
  alabardero: ["minotauro", "golem"],
  caballero: ["alabardero", "minotauro"],
  mago: ["caballero", "aguila"],
  minotauro: ["mago"],
  golem: ["mago", "minotauro"],
  aguila: ["alabardero"],
  ahogado: ["minotauro", "golem"],
  sabueso: ["alabardero", "aguila"],
  hachero: ["minotauro", "golem"],
  arponero: ["caballero", "minotauro"],
  nigromante: ["minotauro", "aguila"],
  gargola: ["alabardero"],
  gigante: ["mago"],
  sargazo: ["caballero", "minotauro"],
  farera: ["caballero", "minotauro"],
  anclas: ["caballero", "minotauro"],
  nacar: ["mago", "caballero"],
};
/** A quién destroza cada criatura. */
export const HURTS: Record<FoeId, readonly TroopId[]> = {
  ahogado: ["recluta"],
  sabueso: ["arquero", "mago"],
  hachero: ["arquero"],
  arponero: ["aguila", "mago"],
  nigromante: ["recluta"],
  gargola: ["arquero", "mago"],
  gigante: ["arquero", "recluta", "alabardero"],
  sargazo: ["arquero", "recluta"],
  farera: ["arquero", "recluta"],
  anclas: ["arquero"],
  nacar: ["golem", "recluta"],
};

const units = Object.keys(COUNTER) as UnitId[];
/** A quién le gana una tropa, sin contar capitanes. */
export const winsOf = (u: TroopId): UnitId[] => units.filter((x) => COUNTER[x].includes(u) && UNITS[x].role !== "jefe");
/** De quién hay que cuidarla. */
export const fearsOf = (u: TroopId): UnitId[] => [...COUNTER[u], ...(Object.keys(HURTS) as FoeId[]).filter((x) => HURTS[x].includes(u) && UNITS[x].role !== "jefe")];

/** Contra un ejército entero: las tropas que más sirven, pesando cada enemigo por lo que aguanta y lo que pega. */
export function advise(a: Army): TroopId[] {
  const score = new Map<TroopId, number>();
  for (const x in a) {
    const u = x as UnitId;
    const d = UNITS[u];
    const w = (a[u] ?? 0) * Math.sqrt(d.hp * Math.max(1, d.dps));
    COUNTER[u].forEach((t, i) => score.set(t, (score.get(t) ?? 0) + w / (i + 1)));
  }
  return TROOP_IDS.filter((u) => score.has(u)).sort((x, y) => score.get(y)! - score.get(x)!);
}
