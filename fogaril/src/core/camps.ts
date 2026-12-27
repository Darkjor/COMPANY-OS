/**
 * Lo que hay en cada campamento. Todos los del mismo nivel son iguales, para que los números se aprendan y se
 * compartan: CAMP_NEED dice con cuántos arqueros (sin mejoras ni dragona) se arrasa sin bajas. Con uno menos, no vuelve
 * nadie. La tabla la calcula tools/campamentos.ts; no la edites a mano.
 */
import type { Army } from "./types.ts";

export const CAMP_NEED = [0, 50, 90, 160, 280, 480, 800, 1300, 2100, 3400, 5400, 8500, 13000] as const;
export const CAMPS: readonly Army[] = [
  {},
  { ahogado: 62 },
  { ahogado: 117, sabueso: 12 },
  { ahogado: 208, sabueso: 37 },
  { ahogado: 244, sabueso: 40, hachero: 15 },
  { ahogado: 314, sabueso: 63, hachero: 38, nigromante: 6 },
  { ahogado: 507, sabueso: 138, hachero: 94, nigromante: 16, arponero: 16 },
  { ahogado: 566, sabueso: 147, hachero: 136, nigromante: 17, arponero: 28, gargola: 28 },
  { ahogado: 916, sabueso: 254, hachero: 272, nigromante: 36, arponero: 72, gargola: 72 },
  { ahogado: 935, sabueso: 262, hachero: 315, nigromante: 35, arponero: 87, gargola: 87, gigante: 3 },
  { ahogado: 1177, sabueso: 377, hachero: 494, nigromante: 59, arponero: 141, gargola: 141, gigante: 9 },
  { ahogado: 1851, sabueso: 629, hachero: 889, nigromante: 93, arponero: 259, gargola: 259, gigante: 22 },
  { ahogado: 2834, sabueso: 1020, hachero: 1531, nigromante: 170, arponero: 454, gargola: 454, gigante: 45 },
];
