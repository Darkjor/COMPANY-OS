/** Recursos: comida, madera, piedra y hierro. Las ascuas se ganan jugando y aceleran esperas. */
export type Res = "com" | "mad" | "pie" | "hie";
export type Coin = Res | "asc";
export type Bag = Record<Coin, number>;
export type Cost = Partial<Bag>;

export type BuildingId =
  | "nido" | "fortaleza" | "granja" | "aserradero" | "cantera" | "mina" | "casas"
  | "cuartel" | "academia" | "almacen" | "enfermeria" | "atalaya" | "muralla";
export type TroopId = "porteador" | "recluta" | "arquero" | "alabardero" | "caballero" | "mago" | "minotauro" | "golem" | "aguila";
export type FoeId = "ahogado" | "arponero" | "sabueso" | "hachero" | "nigromante" | "gargola" | "gigante" | "sargazo" | "farera" | "anclas" | "nacar";
export type UnitId = TroopId | FoeId;
export type Army = Partial<Record<UnitId, number>>;
export type KnowId =
  | "agricultura" | "tala" | "canteria" | "forja" | "arquitectura" | "despensa"
  | "disciplina" | "armas" | "arqueria" | "alcance" | "armadura" | "marcha" | "medicina" | "equitacion"
  | "arcano" | "runas" | "cetreria"
  | "arrullo" | "fuelle" | "escama";
export type LineId = "brasa" | "basalto" | "tormenta";
export type FormId = "muro" | "cuna" | "abanico";
/** Velas marcadas: cada una le quita tiempo a una espera. */
export type VelaId = "v5" | "v15" | "v60" | "v180" | "v480";
/** Mejoras que duran unas horas. */
export type BoonId = "cosecha" | "viento" | "filo" | "temple";
export type ItemId = VelaId | BoonId | "tregua" | "llave";
export type Items = Partial<Record<ItemId, number>>;

export interface BuildJob { b: BuildingId; l: number; t0: number; t1: number }
/** Tanda de tropa: salen de una en una cada `per` ms. */
export interface TrainJob { u: TroopId; n: number; got: number; t0: number; per: number }
export interface StudyJob { id: KnowId; l: number; t0: number; t1: number }
export interface HealJob { a: Army; t0: number; t1: number }

export interface Dragon {
  name: string;
  born: boolean;
  lvl: number;
  xp: number;
  line: LineId | null;
  /** Salud de 0 a 1. */
  hp: number;
  /** Fuera de casa, en una marcha. */
  out: boolean;
  /** Desde cuándo puede volver a comer. */
  hungry: number;
  /** Perlas ganadas contra Nácar: cada una da un poco de fuerza para siempre. */
  pearls: number;
}

export interface Counters {
  camp: number; campL: number; beacon: number; train: number; archer: number; feed: number; study: number;
  direct: number; skill: number; ruin: number; hold: number; pvp: number; scout: number; boss: number; tide: number; send: number;
  loot: number; kill: number; gate: number; spin: number; chest: number; vela: number;
}

/** Fogaril en poder de la ciudad: q, r, recurso y nivel. */
export interface Lit { q: number; r: number; k: Res; l: number }

export interface City {
  v: number;
  /** Último instante calculado (ms). */
  t: number;
  born: number;
  bag: Bag;
  /** Nivel de cada edificio; 0 es sin construir. */
  b: Record<BuildingId, number>;
  builds: BuildJob[];
  troops: Army;
  hurt: Army;
  train: TrainJob[];
  heal: HealJob | null;
  know: Partial<Record<KnowId, number>>;
  study: StudyJob | null;
  dragon: Dragon;
  quest: number;
  c: Counters;
  day: { d: number; base: Counters; ok: boolean[] };
  tide: { best: number; next: number };
  lit: Lit[];
  ruins: string[];
  /** Tregua: hasta cuándo nadie puede atacar la ciudad. */
  shield: number;
  /** Tropa resguardada: no defiende, pero tampoco cae. */
  hide: boolean;
  /** Tropas fuera de casa; cuentan para el aforo. */
  away: number;
  /** Nácar: en qué vuelta le pegó por última vez, cuánto daño le lleva hecho en ella (cero si ya se le pagó) y los intentos de hoy. */
  boss: { n: number; dmg: number; used: number; next: number };
  /** Lo que guarda para usar cuando quiera. */
  it: Items;
  /** Hasta cuándo dura cada mejora encendida. */
  boon: Partial<Record<BoonId, number>>;
  /** El último día que giró el timón, en qué casilla cayó y qué le dio. */
  spin: { d: number; i: number; got: { it?: ItemId; n?: number; bag?: Cost } | null };
  /** Hasta cuándo tiene un ataque suyo en camino a la ciudad de otra persona: mientras, no puede pedir tregua. */
  war: number;
}

/** Un trabajo en marcha, por su nombre y no por su lugar en la fila: entre el toque y el servidor la fila pudo avanzar. */
export type JobRef = { k: "build"; b: BuildingId } | { k: "train"; u: TroopId; n: number } | { k: "study"; id: KnowId } | { k: "heal" };

export type CityCmd =
  | { t: "hatch"; name: string }
  | { t: "dragonName"; name: string }
  | { t: "build"; b: BuildingId }
  | ({ t: "rush" } & JobRef)
  /** Enciende hasta `x` velas junto a un trabajo. Solo se gastan las que hacen falta. */
  | ({ t: "burn"; v: VelaId; x: number } & JobRef)
  | { t: "use"; id: BoonId | "tregua" }
  | { t: "stop"; k: "build"; b: BuildingId }
  | { t: "stop"; k: "train"; i: number; u: TroopId; n: number }
  | { t: "stop"; k: "study"; id: KnowId }
  | { t: "train"; u: TroopId; n: number }
  | { t: "dismiss"; u: TroopId; n: number }
  | { t: "heal" }
  | { t: "study"; id: KnowId }
  | { t: "feed" }
  | { t: "line"; id: LineId }
  | { t: "quest" }
  | { t: "daily"; i: number }
  | { t: "hide"; on: boolean };

export type CityEvent =
  | { k: "built"; b: BuildingId; l: number }
  | { k: "trained"; u: TroopId; n: number }
  | { k: "studied"; id: KnowId; l: number }
  | { k: "healed"; n: number }
  | { k: "dragonUp"; l: number }
  | { k: "got"; bag: Cost }
  | { k: "items"; it: Items };

/** Error con mensaje para el jugador. */
export class GameError extends Error {}
export const fail = (m: string): never => {
  throw new GameError(m);
};
