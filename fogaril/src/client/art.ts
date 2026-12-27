/** Dónde está cada imagen y cuánto mide. Las medidas las escribe arte/publica.py en piezas.json. */
import { stageOf, tierOf } from "../core/data.ts";
import type { BuildingId, Coin, Dragon, UnitId } from "../core/types.ts";
import type { Color, GL } from "./gl.ts";
import raw from "./piezas.json";

export interface Piece { x: number; y: number; w: number; h: number; f: number[][] }
export interface MapPiece { an: number; oy: number; fuego: number[][] }
interface Art {
  ciudad: Record<string, Piece>;
  solar: Record<BuildingId, [number, number, number]>;
  via: [number, number][][];
  mapa: Record<string, MapPiece>;
  uni: Record<string, { m: number; c: number; z: number }>;
  dra: Record<string, { vuelo?: number; nido?: [number, number]; retrato?: number; alta?: number }>;
  campo: string[];
  ret: string[];
  ico: string[];
  anexos: string[];
  /** Los personajes: de medio cuerpo y su cara en redondo. */
  guarda: string[];
  cara: string[];
}
export const ART = raw as unknown as Art;
/** Huella de cada imagen (tools/huellas.ts). En las pruebas no existe. */
declare const __ARTE__: Record<string, string>;
const MARK = typeof __ARTE__ === "object" ? __ARTE__ : {};
export const url = (p: string): string => `${import.meta.env.BASE_URL}arte/${p}.webp${MARK[p] ? `?v=${MARK[p]}` : ""}`;
/** Yesca, si su retrato ya está publicado. */
export const yescaPic = (): string | null => (ART.anexos.includes("yesca") ? url("anexos/yesca") : null);

/** Sprite de un edificio según su nivel; si falta ese tamaño usa el más cercano. */
export function buildingArt(b: BuildingId, lvl: number): string {
  const t = tierOf(Math.max(1, lvl));
  for (const k of [t, t - 1, t + 1, 1, 2, 3]) if (ART.ciudad[b + k]) return b + k;
  return b + "1";
}
/** Variante de imagen de una dragona: linaje y etapa. */
export function dragonArt(d: Pick<Dragon, "lvl" | "born" | "line">): string {
  const s = Math.max(1, stageOf(d.lvl, d.born));
  if (s === 1) return "cria1";
  const l = d.line ?? "brasa";
  for (const k of [s, 3, 2, 4]) if (ART.dra[l + k]) return l + k;
  return "cria1";
}
export const portrait = (u: UnitId): string => url(`ret/${u}`);
export const coinArt = (c: Coin): string => url(`ico/${c}`);

/** Mientras una tropa no tiene su lámina, presta la de otra de su tamaño. */
const LEND: Partial<Record<UnitId, UnitId>> = { golem: "gigante" };
export const sheetOf = (u: UnitId): UnitId => (ART.uni[u] ? u : LEND[u] ?? u);
const COS = 0.788;
/** Dibuja una figura con los pies en (x, y). row: 0 de espaldas, 1 de lado, 2 de frente. k: tamaño de un metro. dye: 1 si es tropa del rival. */
export function drawUnit(g: GL, u: UnitId, frame: number, row: number, x: number, y: number, k: number, flip = false, a = 1, col: Color | null = null, add = 0, dye = 0): void {
  const v = sheetOf(u);
  const m = ART.uni[v];
  if (!m) return;
  if (v !== u && !col) col = [0.72, 0.74, 0.8];
  const t = g.img(url(`uni/${v}`));
  const w = m.m * k;
  // medio píxel adentro para que no se asome el cuadro vecino
  const e = 0.5 / (m.c * 8);
  const f = 0.5 / (m.c * 3);
  const u0 = frame / 8 + e;
  const u1 = (frame + 1) / 8 - e;
  g.draw(t, x, y - m.z * COS * k, w, w, flip ? u1 : u0, row / 3 + f, flip ? u0 : u1, (row + 1) / 3 - f, a, col, add, 0, 0, dye);
}
/** Dragona en vuelo. dir: 0 hacia arriba, 1 a la derecha, 2 hacia abajo, 3 a la izquierda. ph: aleteo de 0 a 1. */
export function drawFlight(g: GL, v: string, ph: number, dir: number, x: number, y: number, k: number, a = 1, col: Color | null = null, rot = 0): void {
  const wide = ART.dra[v]?.vuelo;
  if (!wide) return;
  const t = g.img(url(`dra/${v}_vuelo`));
  const row = dir === 0 ? 0 : dir === 2 ? 2 : 1;
  const f = Math.floor((((ph % 1) + 1) % 1) * 8);
  const e = 0.5 / 2560;
  const u0 = f / 8 + e;
  const u1 = (f + 1) / 8 - e;
  g.draw(t, x, y, wide * k, wide * k, dir === 3 ? u1 : u0, row / 3 + 0.0006, dir === 3 ? u0 : u1, (row + 1) / 3 - 0.0006, a, col, 0, rot);
}
