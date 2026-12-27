/**
 * Lo que hay en cada campamento. Todos los del mismo nivel son iguales, para que los números se aprendan y se
 * compartan: CAMP_NEED dice con cuántos arqueros (sin mejoras ni dragona) se arrasa sin bajas o casi. Con uno menos, o con
 * cualquier número menor, no vuelve nadie. La tabla sale de tools/campamentos.ts y la cuida tests/contras.check.ts: si
 * cambias algo del motor, vuelve a correr `node tools/campamentos.ts --revisa`.
 */
import type { Army } from "./types.ts";

export const CAMP_NEED = [0, 50, 90, 160, 280, 480, 800, 1300, 2100, 3400, 5400, 8500, 13000] as const;
export const CAMPS: readonly Army[] = [
  {},
  { ahogado: 62 },
  { ahogado: 117, sabueso: 12 },
  { ahogado: 208, sabueso: 37 },
  { ahogado: 244, sabueso: 46, hachero: 13 },
  { ahogado: 314, sabueso: 63, hachero: 38, nigromante: 6 },
  { ahogado: 507, sabueso: 138, hachero: 94, nigromante: 16, arponero: 16 },
  { ahogado: 498, sabueso: 78, hachero: 187, nigromante: 10, arponero: 32, gargola: 13 },
  { ahogado: 916, sabueso: 254, hachero: 272, nigromante: 36, arponero: 72, gargola: 72 },
  { ahogado: 968, sabueso: 267, hachero: 365, nigromante: 47, arponero: 54, gargola: 71, gigante: 6 },
  { ahogado: 1178, sabueso: 348, hachero: 775, nigromante: 44, arponero: 116, gargola: 283, gigante: 11 },
  { ahogado: 2186, sabueso: 1023, hachero: 1213, nigromante: 135, arponero: 224, gargola: 156, gigante: 25 },
  { ahogado: 3478, sabueso: 1271, hachero: 1863, nigromante: 180, arponero: 471, gargola: 591, gigante: 53 },
];
