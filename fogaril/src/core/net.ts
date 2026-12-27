/** Lo que viaja entre el navegador y el servidor. */
import type { BattleCfg, Order } from "./battle.ts";
import type { Army, BoonId, City, Cost, FormId, Items, KnowId, LineId, Res, TroopId } from "./types.ts";

export type MarchKind = "camp" | "fogaril" | "senorio" | "galeon" | "ruina" | "ciudad" | "puesto" | "halcon" | "nacar";
export interface March {
  id: string;
  uid: string;
  who: string;
  kind: MarchKind;
  /** go: de ida · wait: esperando que la dirijas · back: de vuelta. */
  st: "go" | "wait" | "back";
  from: [number, number];
  to: [number, number];
  /** A dónde va, para mostrar. */
  name: string;
  l: number;
  t0: number;
  t1: number;
  army: Army;
  dragon: boolean;
  direct: boolean;
  form: FormId;
  loot?: Cost;
}
/** Ataque o halcón que viene hacia mí. */
export interface Incoming { id: string; who: string; /** Personaje de quien viene. */ face: number; tag: string; from: [number, number]; t0: number; t1: number; size: number | null; dragon: boolean }
export interface Post { id: string; uid: string; who: string; at: [number, number]; name: string; army: Army; mine: boolean }
export interface Report {
  id: string;
  t: number;
  k: "win" | "lose" | "def" | "saqueo" | "halcon" | "marea" | "nacar" | "nota";
  title: string;
  /** Personaje de quien habla el informe, si es una persona. */
  face?: number;
  text?: string;
  at?: [number, number];
  sent?: Army;
  dead?: Army;
  hurt?: Army;
  foe?: Army;
  foeDead?: Army;
  /** Tropa prestada que peleó de este lado. */
  ally?: Army;
  allyDead?: Army;
  loot?: Cost;
  /** Llaves y demás cosas que se ganaron. */
  it?: Items;
  xp?: number;
  dragon?: number;
  dmg?: number;
  spy?: { bag: Cost; safe: number; troops: Army | null; b: Partial<City["b"]> | null; dragon: { lvl: number; line: LineId | null; home: boolean } | null; /** Mejoras que tenía encendidas. */ boon?: BoonId[] };
  replay?: boolean;
  seen?: boolean;
  /** La batalla de la que salió y si se ganó: así se puede volver a preguntar por ella. */
  of?: { id: string; win: boolean };
}
export interface Ticket { id: string; k: "puerta" | "marea" | "marcha"; cfg: BattleCfg; until: number; title: string; /** Cuándo se empezó a pelear. Ya empezada, solo se puede seguir desde donde iba. */ begun?: number }
export interface BossView { n: number; hp: number; max: number; t0: number; t1: number; awake: boolean; mine: number; /** Intentos que te quedan hoy. */ left: number; again: number; top: { name: string; tag: string; dmg: number }[]; last: { won: boolean } | null }
export interface Me { uid: string; name: string; face: number; safe: boolean; q: number; r: number; busy: number; mute: string[]; local?: boolean }
export interface State {
  now: number;
  me: Me;
  city: City;
  world: { id: string; name: string; seed: number; pop: number };
  marches: March[];
  incoming: Incoming[];
  posts: Post[];
  ticket: Ticket | null;
  boss: BossView;
  cor: { id: string; name: string; tag: string; role: number; asks: number; reqs: number } | null;
  unread: number;
  /** El informe más nuevo que falta por leer. */
  news: { id: string; k: Report["k"]; title: string; text: string } | null;
  chat: { w: number; c: number };
}
export interface CityView { uid: string; name: string; face: number; tag: string; cid: string; q: number; r: number; fort: number; pow: number; shield: number; stage: number; line: LineId | null; bot: boolean }
export interface SiteView { q: number; r: number; down?: number; own?: { uid: string; name: string; tag: string; cid: string }; calm?: number; busy?: number }
export interface MapView { cities: CityView[]; sites: SiteView[]; at: number }
export interface Ask { id: string; uid: string; name: string; what: string; l: number; t1: number; by: string[] }
export interface Member { uid: string; name: string; /** Los que entraron antes de que hubiera personajes no lo traen: caraOf(uid) dice cuál les toca. */ face?: number; role: number; pow: number; seen: number }
export interface CorView { id: string; name: string; tag: string; desc: string; open: boolean; pow: number; mem: Member[]; req: { uid: string; name: string; face?: number; pow: number }[]; asks: Ask[] }
export interface CorRow { id: string; name: string; tag: string; desc: string; open: boolean; pow: number; n: number; /** Aquí está quien te pasó el enlace para jugar. */ inv?: string }
export interface Msg { id: string; t: number; uid: string; name: string; face?: number; tag: string; text: string }
export interface RankRow { uid: string; name: string; face: number; tag: string; val: number; fort: number }
export interface Outcome { win: boolean; report: Report; state: State }
export type { Order, BattleCfg, KnowId, Res, TroopId };
export const ROLES = ["Miembro", "Oficial", "Guía"] as const;
