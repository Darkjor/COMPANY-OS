/** Las reglas del mundo compartido: marchas, guerras, fogariles, Cordadas y Nácar. Todo pasa dentro de una transacción. */
import { Battle, type BattleCfg, type Order, type Side } from "../core/battle.ts";
import { advance, award, capOf, gainXp, give, know, litFull, newCity, power, prizeOf, restMs, roomMax, saveOf, sound, spend, store, takeLosses, upgrade, vaultOf, workSecs } from "../core/city.ts";
import { caraOf } from "../core/caras.ts";
import { addArmy, armyCount, armyLoad, armyRoom, BUILDING_IDS, BUILDINGS, canPay, gain, HOUR, isTroop, KNOW, marchMax, MIN, pay, RES, stageOf, STAGES, TROOP_IDS, TROOPS, UNITS, whole } from "../core/data.ts";
import { dist, key } from "../core/hex.ts";
import type { Ask, BossView, CityView, CorRow, CorView, Incoming, MapView, March, MarchKind, Member, Msg, Post, RankRow, Report, SiteView, State, Ticket } from "../core/net.ts";
import { BOON_IDS, bossItems, CHEST, CHEST_AT_ONCE, CHEST_DRAWS, draw, has, haste, live, tideItems, WHEEL, type Prize } from "../core/premios.ts";
import { dayOf } from "../core/quests.ts";
import { hash } from "../core/rng.ts";
import { fail, GameError, type Army, type BuildingId, type City, type Cost, type FormId, type KnowId, type LineId, type TroopId, type UnitId } from "../core/types.ts";
import { BOSS_SPARE, BOSS_TRIES, bossCfg, bossGift, canFly, carry, dragonSnap, garrisonCfg, gateCfg, loadOf, mySide, pvpCfg, respawn, ruinGift, siteCfg, siteLoot, siteXp, TIDE_REST, tideCfg, tideGift, tideXp } from "../core/war.ts";
import { BOSS_MARCH, GAP, inReach, marchSecs, reachOf, scoutSecs, siteAt, spotOf, WORLD_MAX, type Site } from "../core/world.ts";
import type { Row, Tx } from "./store.ts";

const DAY = 24 * HOUR;
/** Cada cuánto se anota que alguien sigue por aquí. */
export const SEEN = 3 * MIN;
export const DIRECT_WAIT = 10 * MIN;
const LIT_CALM = 2 * HOUR;
const LOSER_CALM = 4 * HOUR;
const BOSS_LONG = 3 * DAY;
const BOSS_SLEEP = DAY;
const BOSS_HP = 8_000;
/** Días sin venir para que una ciudad se duerma: pocos si apenas empezaba y ni contraseña tenía. */
const idle = (d: CityDoc): number => (d.safe || d.c.b.fortaleza > 3 ? 14 : 3) * DAY;
/** Una ciudad dormida y sin contraseña que nadie abre en este tiempo se borra. */
const GONE = 90 * DAY;
/** La celda de quien duerme: fuera del mapa. */
const NOWHERE = 9999;
export const COR_MAX = 30;
export const COR_COST: Cost = { com: 5000, mad: 5000 };

export interface World {
  id: string;
  name: string;
  seed: number;
  born: number;
  /** Siguiente lugar libre para una ciudad. */
  next: number;
  pop: number;
  /** Este documento se lee en cada petición: de Nácar solo guarda la tabla de los diez primeros. Lo que hizo cada quien va en su ciudad. */
  boss: { n: number; hp: number; max: number; t0: number; t1: number; top: { uid: string; name: string; tag: string; dmg: number }[] };
  /** Cómo acabaron sus últimas vueltas, de la más nueva a la más vieja. */
  past: { n: number; won: boolean; max: number }[];
  swept: number;
  /** Lugares que dejó quien se fue, de adentro hacia afuera: ahí llegan los siguientes. */
  free?: number[];
  /** Qué pedazo del mundo se revisó en la última limpieza. */
  part?: number;
}
export interface CityDoc {
  uid: string;
  name: string;
  /** El personaje que escogió. */
  face?: number;
  q: number;
  r: number;
  c: City;
  cid: string;
  tag: string;
  /** Ciudad automática: nadie la juega. Guarda el día de su última crecida. */
  bot?: number;
  busy: number;
  hits: Record<string, number[]>;
  seen: number;
  mute: string[];
  safe: boolean;
  /** Hasta cuándo no puede escribir en la charla, por reportes o porque lo decidió quien modera. */
  hush?: number;
  /** Quien le pasó el enlace para llegar a este mundo. */
  by?: string;
  /** Desde cuándo duerme: dejó de venir, su lugar del mapa quedó libre y al volver despierta en otro. */
  off?: number;
  /** Las últimas tandas de órdenes ya atendidas: si la respuesta se perdió y el teléfono insiste, no se repiten. */
  did?: string[];
  /** Lo que salió la última vez que abrió cofres, por si se perdió la respuesta. */
  box?: { id: string; got: Prize[] };
}
/** Lo que se anota cuando alguien empieza a dirigir su batalla: a qué hora y desde qué pantalla. */
interface Begun { begun?: number; go?: string }
export interface MarchDoc extends March, Begun { side?: Side; cfg?: BattleCfg; rm: number; stay?: boolean; /** Lo que duró la ida. */ way?: number; /** En qué vuelta de Nácar llegó. */ turn?: number; /** Va contra la ciudad de otra persona, no contra una automática. */ war?: boolean }
export interface SiteDoc { q: number; r: number; down: number; busy: number; own: string; ownName: string; ownTag: string; ownCid: string; calm: number }
export interface PostDoc { uid: string; who: string; at: [number, number]; name: string; army: Army; side: Side; host: string }
export interface TicketDoc extends Begun { id: string; uid: string; k: "puerta" | "marea"; cfg: BattleCfg; army: Army; n: number; dragon: boolean; until: number }
export interface Flag { text: string; who: string; uid: string; by: string; byName: string; /** Su Cordada al reportar. */ cid: string; real: boolean; at: number }
/** Cuántos reportes de gente distinta quitan un mensaje sin esperar a nadie. */
const FLAGS = 3;
export interface Cordada { id: string; name: string; tag: string; desc: string; open: boolean; mem: Member[]; req: { uid: string; name: string; face?: number; pow: number }[]; asks: Ask[] }

/** Personas que caben cómodas en un mundo: uno de cada cuatro lugares es de una ciudad automática. */
const WORLD_POP = 180;
/** Lugares guardados para quienes llegan en el mismo instante en que el mundo se llena. */
const SPARE = 20;
/** Está abierto mientras quepa gente y quede dónde: un lugar sin estrenar o uno que dejó alguien. */
export const worldRow = (W: World): Row<World> => ({ id: W.id, w: "", a: W.pop < WORLD_POP && (W.next < WORLD_MAX - SPARE || !!W.free?.length) ? "abierto" : "lleno", b: "", n: W.pop, d: W });
export class FullError extends GameError {}
/** Falló la base y no el juego: eso se arregla solo al reintentar. */
export const outage = (e: unknown): boolean => /^(08|25|40|53|55|57|CONNECT|ECONN|EPIPE|ETIMEDOUT)/.test(String((e as { code?: unknown } | null)?.code ?? ""));
/** Algo que ya venció y no se puede resolver. Se deshace la transacción entera, Game.aside lo aparta y se vuelve a empezar. */
export class StuckError extends Error {
  k: "mar" | "fgt" | "cty";
  id: string;
  why: unknown;
  constructor(k: "mar" | "fgt" | "cty", id: string, why: unknown) {
    super(why instanceof Error ? why.message : String(why));
    this.k = k;
    this.id = id;
    this.why = why;
  }
}

const rid = (): string => {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(36).padStart(2, "0")).join("").slice(0, 18);
};
export const newId = rid;
/** Un número al azar de 0 a 1 que nadie puede adivinar desde fuera. */
export const chance = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
const plus = (a: Army, b: Army, f = 1): Army => addArmy({ ...a }, b, f);
const regionOf = (q: number, r: number): string => `${Math.round(q / GAP)},${Math.round(r / GAP)}`;
/** Un fogaril tuyo o de tu Cordada. */
const friendly = (S: SiteDoc, d: CityDoc): boolean => !!S.own && (S.own === d.uid || (!!d.cid && S.ownCid === d.cid));
/** Dónde puede haber tropa prestada a alguien: su ciudad y sus fogariles. */
const homes = (d: CityDoc): string[] => [key(d.q, d.r), ...d.c.lit.map((x) => key(x.q, x.r))];
/** De una parte de la tropa, cuántos cayeron si del total cayeron `fallen`. */
const partOf = (all: Army, fallen: Army) => (part: Army): Army => {
  const out: Army = {};
  for (const k in part) {
    const u = k as UnitId;
    const n = Math.min(part[u] ?? 0, Math.floor(((fallen[u] ?? 0) * (part[u] ?? 0)) / Math.max(1, all[u] ?? 0)));
    if (n > 0) out[u] = n;
  }
  return out;
};
const share = (a: Army, k: number): Army => {
  const out: Army = {};
  for (const u in a) {
    const n = Math.floor((a[u as UnitId] ?? 0) * k);
    if (n > 0) out[u as UnitId] = n;
  }
  return out;
};

/** Lo que se ve de una ciudad desde fuera. */
interface Seen { name: string; face?: number; tag: string; cid: string; q: number; r: number; fort: number; shield: number; lvl: number; born?: boolean; line?: LineId | null; bot?: number }
const SEE: Record<keyof Seen, string> = { name: "name", face: "face", tag: "tag", cid: "cid", q: "q", r: "r", fort: "c.b.fortaleza", shield: "c.shield", lvl: "c.dragon.lvl", born: "c.dragon.born", line: "c.dragon.line", bot: "bot" };

/** Lo que se enseña de una guarnición y de un ejército que viene. */
const POST = { uid: "uid", who: "who", at: "at", name: "name", army: "army" };
const COMING = { uid: "uid", who: "who", st: "st", kind: "kind", from: "from", t0: "t0", t1: "t1", army: "army", dragon: "dragon" };

export class Game {
  t: Tx;
  W: World;
  now: number;
  /** De dónde sale la suerte. Las pruebas ponen la suya. */
  luck: () => number = chance;
  private cities = new Map<string, CityDoc>();
  private dirty = new Set<string>();
  private worldDirty = false;

  constructor(t: Tx, W: World, now: number) {
    this.t = t;
    this.W = W;
    this.now = now;
  }
  static async open(t: Tx, w: string, now: number): Promise<Game> {
    const r = await t.get<World>("wld", w);
    if (!r) fail("Ese mundo ya no existe.");
    return new Game(t, r!.d, now);
  }
  /**
   * Entra alguien que ya tiene cuenta. Todo lo que hace falta para empezar viaja junto: su llave, el mundo, su ciudad y lo que ya venció.
   * Nulo si la llave no es suya o su ciudad ya no existe. `late` dice si hay algo que poner al día, y eso solo se hace con el turno del mundo.
   */
  static async enter(t: Tx, w: string, uid: string, tok: string, now: number): Promise<{ g: Game; d: CityDoc; tok: Row; late: boolean } | null> {
    const [T, W, C, mar, fgt] = await Promise.all([
      t.get("tok", tok), t.get<World>("wld", w), t.get<CityDoc>("cty", uid),
      t.find<MarchDoc>("mar", { w, max: now, limit: 25 }), t.find<TicketDoc>("fgt", { w, max: now, limit: 25 }),
    ]);
    if (!T || T.a !== uid || !W || !C || C.w !== w) return null;
    const g = new Game(t, W.d, now);
    g.me = uid;
    const d = g.keep(C.d);
    g.due = [mar.map((x) => x.d), fgt.map((x) => x.d)];
    const B = W.d.boss;
    const late = mar.length > 0 || fgt.length > 0 || (B.hp > 0 && now >= B.t1) || now - W.d.swept > HOUR || now - d.seen > SEEN || now - T.n > 6 * HOUR || (d.c.boss.dmg > 0 && d.c.boss.n <= (W.d.past[0]?.n ?? 0));
    return { g, d, tok: T, late };
  }
  /** Quien está pidiendo algo ahora mismo. */
  private me = "";
  /** Lo vencido que ya se leyó al entrar. */
  private due: [MarchDoc[], TicketDoc[]] | null = null;

  /* ------------------------------------------------------------------ ciudades */

  async city(uid: string): Promise<CityDoc | null> {
    const had = this.cities.get(uid);
    if (had) return had;
    const r = await this.t.get<CityDoc>("cty", uid);
    if (!r || r.w !== this.W.id) return null;
    return this.keep(r.d);
  }
  async cityAt(q: number, r: number): Promise<CityDoc | null> {
    for (const c of this.cities.values()) if (c.q === q && c.r === r) return c;
    const l = await this.t.find<CityDoc>("cty", { w: this.W.id, a: key(q, r), limit: 1 });
    return l[0] ? this.keep(l[0].d) : null;
  }
  private keep(d: CityDoc): CityDoc {
    this.cities.set(d.uid, d);
    if (upgrade(d.c)) this.dirty.add(d.uid);
    if (d.bot !== undefined && this.grow(d)) this.dirty.add(d.uid);
    return d;
  }
  mark(d: CityDoc): void {
    this.cities.set(d.uid, d);
    this.dirty.add(d.uid);
  }
  async flush(): Promise<void> {
    const l = [...this.dirty].map((uid) => {
      const d = this.cities.get(uid)!;
      // pase lo que pase, una ciudad con cuentas imposibles no se guarda
      sound(d.c);
      // dormida va hasta el fondo de la tabla; sin contraseña, además, por fecha, para encontrar las que nadie volvió a abrir
      return this.t.put<CityDoc>("cty", { id: uid, w: this.W.id, a: key(d.q, d.r), b: d.cid, n: d.off === undefined ? power(d.c) : d.safe ? -9e15 : -d.seen, d });
    });
    if (this.worldDirty) l.push(this.t.put<World>("wld", worldRow(this.W)));
    this.dirty.clear();
    this.worldDirty = false;
    await Promise.all(l);
  }
  /** Anota que sigue aquí, también en la lista de su Cordada. */
  async here(d: CityDoc): Promise<void> {
    if (this.now - d.seen <= SEEN) return;
    d.seen = this.now;
    this.mark(d);
    const x = await this.cordada(d.cid);
    const m = x?.mem.find((y) => y.uid === d.uid);
    if (!x || !m) return;
    Object.assign(m, { pow: power(d.c), name: d.name, face: caraOf(d.uid, d.face), seen: this.now });
    await this.saveCor(x);
  }

  /** Un lugar para alguien: primero los que quedaron libres. De los que se estrenan, uno de cada cuatro es de una ciudad automática. */
  private async place(bots: boolean): Promise<{ q: number; r: number } | null> {
    const W = this.W;
    this.worldDirty = true;
    const n = W.free?.shift();
    if (n !== undefined) return spotOf(n);
    if (bots && W.next % 4 === 3) await this.foundBot();
    const s = spotOf(W.next);
    if (s) W.next++;
    return s;
  }
  /** Funda la ciudad de alguien que llega. */
  async found(uid: string, name: string, bots: boolean, face?: number): Promise<CityDoc> {
    const W = this.W;
    const s = await this.place(bots);
    if (!s) throw new FullError("Este mundo está lleno.");
    W.pop++;
    const d: CityDoc = { uid, name, ...(face === undefined ? {} : { face }), q: s.q, r: s.r, c: newCity(this.now), cid: "", tag: "", busy: 0, hits: {}, seen: this.now, mute: [], safe: false };
    this.mark(d);
    return d;
  }
  /** Deja libre el lugar de una ciudad que se va. */
  private release(d: CityDoc): void {
    const W = this.W;
    for (let n = 0; n < W.next; n++) {
      const s = spotOf(n)!;
      if (s.q !== d.q || s.r !== d.r) continue;
      W.free = [...(W.free ?? []), n].sort((a, b) => a - b);
      W.pop = Math.max(0, W.pop - 1);
      this.worldDirty = true;
      return;
    }
  }
  /**
   * Quien deja de venir no pierde nada, pero su lugar sí se libera: así el mundo se queda con la gente que juega y no con ciudades vacías.
   * Lo prestado vuelve a su dueño, sus fogariles se apagan y, si guiaba una Cordada, la guía pasa a alguien que sí viene.
   */
  private async sleep(d: CityDoc): Promise<void> {
    for (const l of [...d.c.lit]) await this.quench(d, l.q, l.r);
    for (const f of [{ a: d.uid }, { b: key(d.q, d.r) }]) for (const p of await this.t.find<PostDoc>("pst", { w: this.W.id, ...f, limit: 200 })) await this.leavePost(p.id, p.d);
    const x = await this.cordada(d.cid);
    const me = x?.mem.find((m) => m.uid === d.uid);
    const here = (m: Member): number => (this.now - m.seen < 7 * DAY ? 1 : 0);
    const heir = x?.mem.filter((m) => m !== me).sort((a, b) => here(b) - here(a) || b.role - a.role || b.seen - a.seen)[0];
    if (x && me?.role === 2 && heir) {
      me.role = 1;
      heir.role = 2;
      await this.saveCor(x);
      await this.report(heir.uid, { k: "nota", title: x.name, text: `${d.name} lleva días sin venir. Ahora tú guías la Cordada.` });
    }
    this.release(d);
    d.off = this.now;
    d.q = d.r = NOWHERE;
    this.mark(d);
  }
  /** Vuelve alguien cuya ciudad dormía: despierta en otra cumbre, con todo lo suyo y un día de tregua. */
  async wake(d: CityDoc): Promise<void> {
    let s = await this.place(true);
    // con el mundo repleto, le cede su lugar la ciudad automática más lejana
    for (let n = this.W.next - 1; !s && n >= 0; n--) {
      const B = n % 4 === 3 ? await this.city(`bot-${this.W.id}-${n}`) : null;
      if (!B) continue;
      await this.t.del("cty", B.uid);
      this.cities.delete(B.uid);
      this.dirty.delete(B.uid);
      s = { q: B.q, r: B.r };
    }
    if (!s) throw new FullError("Tu mundo está lleno por ahora. Tu ciudad está a salvo: vuelve a intentarlo más tarde.");
    delete d.off;
    d.q = s.q;
    d.r = s.r;
    d.c.shield = Math.max(d.c.shield, this.now + DAY);
    this.W.pop++;
    this.worldDirty = true;
    this.mark(d);
    await this.report(d.uid, { k: "nota", title: "Despertaste en otra cumbre", text: "Mientras no venías, la Bruma tapó tu risco y tu gente subió todo a otro. No falta nada, solo se apagaron tus fogariles. Tienes un día de tregua.", at: [d.q, d.r] });
  }
  /** Cada hora, un pedazo del mundo: se duermen las ciudades de quien ya no viene, y las que nadie protegió ni volvió a abrir se borran. */
  private async tuck(): Promise<void> {
    const W = this.W;
    const PARTS = 6;
    W.part = ((W.part ?? -1) + 1) % PARTS;
    const l: string[] = [];
    for (let n = W.part; n < W.next; n += PARTS) l.push(key(spotOf(n)!.q, spotOf(n)!.r));
    for (const x of l.length ? await this.t.find<CityDoc>("cty", { w: W.id, a: l, limit: 100 }) : []) {
      if (x.d.bot !== undefined || x.id === this.me || this.now - x.d.seen < idle(x.d)) continue;
      const out = await Promise.all(["mar", "fgt"].map((k) => this.t.find(k, { w: W.id, a: x.id, limit: 1 })));
      const d = this.cities.get(x.id) ?? this.keep(x.d);
      // quien abrió el juego un minuto y no volvió no deja nada que guardar
      if (!out.some((y) => y.length)) await this.one("cty", x.id, () => (!d.safe && d.c.quest < 3 ? this.erase(d) : this.sleep(d)));
    }
    for (const x of await this.t.find<CityDoc>("cty", { w: W.id, a: key(NOWHERE, NOWHERE), min: GONE - this.now, limit: 10 })) if (x.id !== this.me) await this.one("cty", x.id, () => this.erase(this.cities.get(x.id) ?? this.keep(x.d)));
  }
  async foundBot(): Promise<void> {
    const W = this.W;
    const s = spotOf(W.next);
    if (!s) return;
    const names = ["Torre Cernícalo", "Casa Brea", "Los Quejigos", "Villa Salmuera", "El Portazgo", "Peñas Rubias", "La Atalayuela", "Hoz Vieja", "Casa Ventisca", "El Tejo", "Rocaverde", "Los Menhires"];
    const h = hash(W.seed, s.q, s.r, 501);
    const d = this.blank(`bot-${W.id}-${W.next}`, names[h % names.length]!, s.q, s.r);
    W.next++;
    this.grow(d);
    this.mark(d);
  }
  private blank(uid: string, name: string, q: number, r: number): CityDoc {
    return { uid, name, q, r, c: { ...newCity(this.now), shield: 0 }, cid: "", tag: "", bot: -1, busy: 0, hits: {}, seen: this.now, mute: [], safe: false };
  }
  /** Las ciudades automáticas crecen con los días del mundo. Falso si ya estaba al día. */
  private grow(d: CityDoc): boolean {
    const day = Math.floor((this.now - this.W.born) / DAY);
    if (d.bot === day) return false;
    const h = hash(this.W.seed, d.q, d.r, 77);
    const f = Math.min(13, Math.max(2, Math.round(3 + (h % 3) + day * 0.85)));
    d.bot = day;
    const c = d.c;
    for (const b of BUILDING_IDS) c.b[b] = Math.max(BUILDINGS[b].fort <= f ? 1 : 0, f - (hash(h, b.length, b.charCodeAt(0)) % 3));
    c.b.fortaleza = f;
    c.b.muralla = f >= 4 ? f - 3 : 0;
    const n = Math.round(roomMax(c) * 0.42);
    c.troops = { arquero: Math.round(n * 0.6), recluta: Math.round(n * 0.4) };
    if (f >= 6) c.troops.alabardero = Math.round(n * 0.12);
    c.dragon = { ...c.dragon, born: true, lvl: Math.min(18, Math.max(1, Math.round(f * 1.1))), line: f >= 5 ? (["brasa", "basalto", "tormenta"] as LineId[])[h % 3]! : null, hp: 1, name: "Vesta" };
    for (const r of RES) c.bag[r] = Math.max(c.bag[r], Math.round(vaultOf(c) * 1.4));
    c.t = this.now;
    return true;
  }

  /* --------------------------------------------------------------------- sitios */

  private sid = (q: number, r: number): string => `${this.W.id}:${key(q, r)}`;
  async site(q: number, r: number): Promise<SiteDoc> {
    const x = await this.t.get<SiteDoc>("sit", this.sid(q, r));
    return x?.d ?? { q, r, down: 0, busy: 0, own: "", ownName: "", ownTag: "", ownCid: "", calm: 0 };
  }
  private async saveSite(s: SiteDoc): Promise<void> {
    await this.t.put<SiteDoc>("sit", { id: this.sid(s.q, s.r), w: this.W.id, a: regionOf(s.q, s.r), b: s.own, n: Math.max(s.down, s.calm, s.busy, s.own ? 9e14 : 0), d: s });
  }
  async map(q: number, r: number, d: number): Promise<MapView> {
    const near = Math.min(20, Math.max(6, d));
    const regs: string[] = [];
    const spots: string[] = [];
    const ci = Math.round(q / GAP);
    const cj = Math.round(r / GAP);
    const k = Math.ceil(near / GAP) + 1;
    for (let i = ci - k; i <= ci + k; i++) {
      for (let j = cj - k; j <= cj + k; j++) {
        if (dist(i * GAP, j * GAP, q, r) > near + GAP) continue;
        regs.push(`${i},${j}`);
        spots.push(key(i * GAP, j * GAP));
      }
    }
    const [lc, ls] = await Promise.all([
      this.t.find<Seen>("cty", { w: this.W.id, a: spots, limit: 400, pick: SEE }),
      this.t.find<SiteDoc>("sit", { w: this.W.id, a: regs, min: this.now, limit: 900 }),
    ]);
    const cities = lc.map((x) => {
      const had = this.cities.get(x.id);
      return had ? this.view(had) : this.far(x);
    });
    const sites: SiteView[] = [];
    for (const x of ls) {
      const s = x.d;
      const v: SiteView = { q: s.q, r: s.r };
      if (s.down > this.now) v.down = s.down;
      if (s.own) v.own = { uid: s.own, name: s.ownName, tag: s.ownTag, cid: s.ownCid };
      if (s.calm > this.now) v.calm = s.calm;
      if (s.busy > this.now) v.busy = s.busy;
      sites.push(v);
    }
    return { cities, sites, at: this.now };
  }
  view(d: CityDoc): CityView {
    return { uid: d.uid, name: d.name, face: caraOf(d.uid, d.face), tag: d.tag, cid: d.cid, q: d.q, r: d.r, fort: d.c.b.fortaleza, pow: power(d.c), shield: d.c.shield > this.now ? d.c.shield : 0, stage: stageOf(d.c.dragon.lvl, d.c.dragon.born), line: d.c.dragon.line, bot: d.bot !== undefined };
  }

  /** Lo mismo que view, con lo poco que se pidió de una ciudad que solo se va a mirar. */
  private far({ id, n, d }: Row<Seen>): CityView {
    if (d.bot != null && d.bot !== Math.floor((this.now - this.W.born) / DAY)) {
      // hoy nadie la ha tocado todavía: se dibuja como va a amanecer
      const B = this.blank(id, d.name, d.q, d.r);
      this.grow(B);
      return this.view(B);
    }
    return { uid: id, name: d.name, face: caraOf(id, d.face), tag: d.tag, cid: d.cid, q: d.q, r: d.r, fort: d.fort, pow: n, shield: d.shield > this.now ? d.shield : 0, stage: stageOf(d.lvl, !!d.born), line: d.line ?? null, bot: d.bot != null };
  }

  /* -------------------------------------------------------------------- informes */

  async report(uid: string, r: Omit<Report, "id" | "t">, extra?: { cfg: BattleCfg; orders: Order[] }): Promise<Report> {
    const rep: Report = { id: rid(), t: this.now, ...r };
    if (extra) rep.replay = true;
    if (uid.startsWith("bot-")) return rep;
    // «n» de nuevo: así se cuentan los que faltan por leer sin traer los demás
    await this.t.put("rep", { id: rep.id, w: this.W.id, a: uid, b: "n", n: this.now, d: rep });
    if (extra) await this.t.put("rpl", { id: rep.id, w: this.W.id, a: uid, b: "", n: this.now, d: extra });
    return rep;
  }

  /* -------------------------------------------------------------------- marchas */

  private async saveMarch(m: MarchDoc): Promise<void> {
    await this.t.put<MarchDoc>("mar", { id: m.id, w: this.W.id, a: m.uid, b: key(m.to[0], m.to[1]), n: m.t1, d: m });
  }
  async marches(uid: string): Promise<MarchDoc[]> {
    return (await this.t.find<MarchDoc>("mar", { w: this.W.id, a: uid, limit: 40 })).map((x) => x.d);
  }
  private free(d: CityDoc): void {
    if (d.busy > this.now) fail("Termina primero la batalla que tienes en curso.");
  }

  async send(d: CityDoc, o: { kind?: string; q: number; r: number; army?: Army; dragon?: boolean; form?: FormId; direct?: boolean; stay?: boolean }): Promise<March> {
    const now = this.now;
    const c = d.c;
    advance(c, now);
    this.free(d);
    const q = Math.trunc(Number(o.q));
    const r = Math.trunc(Number(o.r));
    if (!Number.isFinite(q) || !Number.isFinite(r) || (q === d.q && r === d.r)) fail("Elige un lugar del mapa.");
    const T = await this.cityAt(q, r);
    const site = T ? null : siteAt(this.W.seed, q, r);
    const far = dist(d.q, d.r, q, r);
    const mine = await this.marches(d.uid);
    const base = { id: rid(), uid: d.uid, who: d.name, from: [d.q, d.r] as [number, number], to: [q, r] as [number, number], t0: now, form: (["muro", "cuna", "abanico"].includes(o.form ?? "") ? o.form : "abanico") as FormId };

    if (o.kind === "halcon") {
      if (c.b.atalaya < 1) fail("Primero construye la Atalaya.");
      if (!T) fail("Los halcones solo exploran ciudades.");
      if (mine.filter((m) => m.kind === "halcon").length >= 3) fail("Tus halcones ya están volando.");
      if (far > reachOf(c) + 14) fail("Está demasiado lejos para tus halcones.");
      const m: MarchDoc = { ...base, kind: "halcon", st: "go", name: T!.name, l: 0, t1: now + scoutSecs(far, know(c, "cetreria") * KNOW.cetreria.per) * 1000, army: {}, dragon: false, direct: false, rm: 0 };
      await this.saveMarch(m);
      this.mark(d);
      return m;
    }

    const army: Army = {};
    for (const u of TROOP_IDS) {
      const n = whole(o.army?.[u]);
      if (!(n > 0)) continue;
      if (n > (c.troops[u] ?? 0)) fail(`No tienes tantos ${TROOPS[u].name.toLowerCase()} en casa.`);
      army[u] = n;
    }
    const fighters = armyCount(army) - (army.porteador ?? 0);
    const dragon = !!o.dragon;
    if (dragon && !canFly(c)) fail(c.dragon.out ? `${c.dragon.name} está fuera.` : `${c.dragon.name} necesita descansar antes de volver a pelear.`);
    if (mine.filter((m) => m.kind !== "halcon").length >= marchMax(c.b.fortaleza)) fail("Ya tienes fuera todos los ejércitos que permite tu Fortaleza.");

    let kind: MarchKind;
    let name = "";
    let l = 0;
    let stay = false;
    const ally = !!T && !!d.cid && T.cid === d.cid;
    if (T && ally) {
      kind = "puesto";
      name = T.name;
      if (dragon) fail("Tu dragona no puede quedarse de refuerzo.");
      if (!fighters) fail("Elige a quién mandar.");
    } else if (T) {
      kind = "ciudad";
      name = T.name;
      l = T.c.b.fortaleza;
      if (!fighters) fail("Una ciudad no se toma sin tropa.");
      if (T.c.shield > now) fail(`${T.name} está en tregua.`);
      if (far > reachOf(c) + 10) fail("Está fuera del alcance de tu luz.");
      const [a, b] = [power(c), power(T.c)];
      if (T.bot === undefined && b < a * 0.35) fail("Es demasiado débil para ti. No hay gloria ahí, ni botín.");
      const hits = (d.hits[T.uid] ?? []).filter((x) => x > now - DAY);
      if (hits.length >= 3) fail("Ya la atacaste tres veces hoy. Déjala respirar.");
      d.hits = Object.fromEntries(Object.entries({ ...d.hits, [T.uid]: [...hits, now] }).filter(([, v]) => v.some((x) => x > now - DAY)));
      if (T.bot === undefined) c.shield = 0;
    } else if (site && site.k !== "cumbre") {
      l = site.l;
      name = site.name;
      kind = site.k;
      const S = await this.site(q, r);
      if (kind === "nacar") {
        this.wakeBoss();
        if (!this.bossUp()) fail("Nácar se hundió. Todavía no despierta.");
        if (!fighters) fail("Nácar no baja la cabeza ante una dragona sola. Lleva tropa.");
        const B = c.boss;
        if (B.next <= now) Object.assign(B, { used: 0, next: now + DAY });
        if (B.used >= BOSS_TRIES) fail("Ya la enfrentaste tres veces hoy.");
        B.used++;
      } else {
        if (!inReach(c, d.q, d.r, q, r)) fail("Está fuera del alcance de tu luz. Haz crecer a tu dragona o enciende un fogaril más cerca.");
        if (S.down > now) fail("Ahí ya no queda nadie. Vuelve más tarde.");
        if (S.busy > now) fail("Alguien está peleando ahí ahora mismo.");
      }
      if (kind === "ruina") {
        if (c.ruins.includes(key(q, r))) fail("Ya exploraste estas ruinas.");
        if (!fighters) fail("Manda al menos a alguien que sepa leer.");
      } else if (kind === "fogaril") {
        if (friendly(S, d)) {
          kind = "puesto";
          if (dragon) fail("Tu dragona no puede quedarse de guardia.");
          if (!fighters) fail("Elige quién se queda de guardia.");
        } else {
          if (S.calm > now) fail("Acaban de encenderlo. Espera a que baje la guardia.");
          if (litFull(c)) fail("Tu Fortaleza ya no puede con más fogariles.");
          stay = !!o.stay;
        }
      }
      if (!fighters) fail(dragon ? `${c.dragon.name} no va sola. Mándala con tropa.` : "Los porteadores no pelean. Manda tropa.");
    } else return fail("Ahí no hay nada que hacer.");

    let spd = armyCount(army) ? 99 : 9;
    for (const u in army) spd = Math.min(spd, UNITS[u as UnitId].spd);
    const secs = (kind === "nacar" ? BOSS_MARCH : marchSecs(far, spd, kind === "ciudad", know(c, "marcha") * KNOW.marcha.per)) * haste(c, !!T);
    const side = mySide(c, army, base.form, dragon);
    addArmy(c.troops, army, -1);
    const rm = armyRoom(army);
    c.away += rm;
    if (dragon) c.dragon.out = true;
    const m: MarchDoc = { ...base, kind, st: "go", name, l, t1: now + secs * 1000, army, dragon, direct: !!o.direct && dragon && kind !== "ciudad" && kind !== "puesto" && kind !== "ruina", side, rm };
    if (stay) m.stay = true;
    if (kind === "ciudad" && T!.bot === undefined) {
      m.war = true;
      c.war = Math.max(c.war, m.t1);
    }
    await this.saveMarch(m);
    this.mark(d);
    return m;
  }

  async recall(d: CityDoc, id: string): Promise<void> {
    const r = await this.t.get<MarchDoc>("mar", id);
    if (r && r.d.uid === d.uid) {
      const m = r.d;
      if (m.st !== "go" || m.kind === "halcon") fail("Ya no puede dar la vuelta.");
      if (m.kind === "nacar") fail("Nadie da la espalda a Nácar.");
      m.st = "back";
      const gone = this.now - m.t0;
      m.t0 = this.now;
      m.t1 = this.now + Math.max(1000, gone);
      await this.saveMarch(m);
      if (!m.war) return;
      // si ya no va a atacar a nadie más, puede volver a pedir tregua
      d.c.war = (await this.marches(d.uid)).reduce((t, x) => (x.id !== id && x.war && x.st === "go" ? Math.max(t, x.t1) : t), 0);
      this.mark(d);
      return;
    }
    const p = await this.t.get<PostDoc>("pst", id);
    if (!p || p.d.uid !== d.uid) fail("Ese ejército ya no está ahí.");
    await this.leavePost(id, p!.d);
  }
  private async leavePost(id: string, p: PostDoc): Promise<void> {
    const d = await this.city(p.uid);
    await this.t.del("pst", id);
    if (!d) return;
    const far = dist(d.q, d.r, p.at[0], p.at[1]);
    let spd = 99;
    for (const u in p.army) spd = Math.min(spd, UNITS[u as UnitId].spd);
    const secs = marchSecs(far, spd, false, know(d.c, "marcha") * KNOW.marcha.per);
    await this.saveMarch({ id: rid(), uid: p.uid, who: d.name, kind: "puesto", st: "back", from: [d.q, d.r], to: p.at, name: p.name, l: 0, t0: this.now, t1: this.now + secs * 1000, army: p.army, dragon: false, direct: false, form: "muro", rm: armyRoom(p.army) });
  }

  private async overdue(): Promise<[MarchDoc[], TicketDoc[]]> {
    const had = this.due;
    this.due = null;
    if (had) return had;
    const f = { w: this.W.id, max: this.now, limit: 25 };
    const [a, b] = await Promise.all([this.t.find<MarchDoc>("mar", f), this.t.find<TicketDoc>("fgt", f)]);
    return [a.map((x) => x.d), b.map((x) => x.d)];
  }
  /** Pone el mundo al día: todo lo que ya venció, en orden. */
  async settle(): Promise<void> {
    for (let g = 0; g < 60; g++) {
      const [due, fights] = await this.overdue();
      if (!due.length && !fights.length) break;
      for (const f of fights) await this.one("fgt", f.id, () => this.closeTicket(f, null));
      for (const x of due) await this.one("mar", x.id, () => this.tick(x));
    }
    this.wakeBoss();
    if (this.now - this.W.swept > HOUR) {
      this.W.swept = this.now;
      this.worldDirty = true;
      await Promise.all(([["rep", 14 * DAY], ["rpl", 3 * DAY], ["cha", 5 * DAY], ["mod", 30 * DAY], ["sit", HOUR]] as [string, number][]).map(([k, age]) => this.t.purge(k, { w: this.W.id, max: this.now - age })));
      await this.tuck();
    }
  }
  /** Resuelve algo que venció. Si truena, o si deja una ciudad con cuentas imposibles, se sabe qué fue: una sola marcha rota no puede parar a todo un mundo. */
  private async one(k: StuckError["k"], id: string, fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
      for (const uid of this.dirty) sound(this.cities.get(uid)!.c);
    } catch (e) {
      throw outage(e) ? e : new StuckError(k, id, e);
    }
  }
  /** Quita del camino lo que no se pudo resolver. La tropa vuelve a casa completa y el caso queda guardado un mes para revisarlo. */
  static async aside(t: Tx, w: string, s: StuckError, now: number): Promise<void> {
    if (s.k === "cty") {
      // no se pudo dormir ni borrar: se intenta otra vez dentro de unos días
      const C = await t.get<CityDoc>("cty", s.id);
      if (C) await t.put("cty", { ...C, n: C.d.off !== undefined && !C.d.safe ? -now : C.n, d: { ...C.d, seen: now } });
      return;
    }
    const r = await t.get<MarchDoc | TicketDoc>(s.k, s.id);
    if (!r || r.w !== w) return;
    await t.del(s.k, s.id);
    await t.purge("bad", { w: "", max: now - 30 * DAY });
    await t.put("bad", { id: s.id, w: "", a: r.a, b: s.k, n: now, d: { why: s.message, w, doc: r.d } });
    const C = await t.get<CityDoc>("cty", r.a);
    if (!C) return;
    const c = C.d.c;
    const m = r.d as MarchDoc;
    try {
      if (s.k === "fgt") {
        C.d.busy = 0;
        c.tide.next = Math.min(c.tide.next, now);
      } else {
        for (const u of TROOP_IDS) if (whole(m.army?.[u]) > 0) c.troops[u] = (c.troops[u] ?? 0) + whole(m.army[u]);
        c.away = Math.max(0, c.away - whole(m.rm));
        if (m.dragon) c.dragon.out = false;
        for (const x of RES) c.bag[x] += Math.max(0, whole(m.loot?.[x]));
      }
    } catch {
      // la rota es la ciudad: lo que llevaba queda en el caso guardado
      return;
    }
    await t.put("cty", C);
    const note: Report = { id: rid(), t: now, k: "nota", title: s.k === "fgt" ? "Una batalla que no fue" : typeof m.name === "string" ? m.name : "Tu ejército", text: s.k === "fgt" ? "Algo falló de nuestro lado y esa batalla no se pudo terminar. No perdiste a nadie." : "Algo falló de nuestro lado y tu ejército dio la vuelta. Volvió completo." };
    await t.put("rep", { id: note.id, w, a: r.a, b: "n", n: now, d: note });
  }
  private async tick(m: MarchDoc): Promise<void> {
    const real = this.now;
    // las cuentas se hacen con la hora en que pasó, no con la de quien preguntó
    this.now = Math.max(m.t1, m.t0);
    try {
      if (m.st === "back") await this.home(m);
      else if (m.st === "wait") await this.resolve(m, null);
      else await this.arrive(m);
    } finally {
      this.now = real;
    }
  }
  private turn(m: MarchDoc): void {
    // quien la dirigió no espera más de minuto y medio de vuelta, venga de donde venga
    const go = m.st === "wait" ? Math.min(m.way ?? 90_000, 90_000) : m.t1 - m.t0;
    m.st = "back";
    m.t0 = this.now;
    m.t1 = this.now + Math.max(3000, go);
    delete m.cfg;
  }
  private async home(m: MarchDoc): Promise<void> {
    await this.t.del("mar", m.id);
    const d = await this.city(m.uid);
    if (!d) return;
    advance(d.c, this.now);
    addArmy(d.c.troops, m.army);
    d.c.away = Math.max(0, d.c.away - m.rm);
    if (m.dragon) d.c.dragon.out = false;
    if (m.loot) {
      store(d.c, m.loot);
      for (const r of RES) d.c.c.loot += m.loot[r] ?? 0;
    }
    this.mark(d);
  }
  private async arrive(m: MarchDoc): Promise<void> {
    const [q, r] = m.to;
    const d = await this.city(m.uid);
    if (!d) return void (await this.t.del("mar", m.id));
    advance(d.c, this.now);
    const back = async (text: string): Promise<void> => {
      await this.report(m.uid, { k: "nota", title: m.name, text, at: m.to });
      this.turn(m);
      await this.saveMarch(m);
    };
    if (m.kind === "halcon") return this.spy(m, d);
    if (m.kind === "ciudad") return this.siege(m, d, back);
    if (m.kind === "puesto") return this.settlePost(m, d, back);
    if (m.kind === "nacar") {
      this.wakeBoss();
      if (!this.bossUp()) return back("Cuando llegaron, el agua ya estaba quieta. Nácar se había hundido.");
      m.turn = this.lap;
      m.cfg = bossCfg(hash(this.W.seed, m.t1 & 0xffff), m.side!, this.hurtBoss(d.c) ? this.W.boss.hp : 1e9, this.W.boss.n);
    } else {
      const s = siteAt(this.W.seed, q, r);
      if (!s) return back("No había nada.");
      const S = await this.site(q, r);
      if (m.kind === "ruina") {
        if (d.c.ruins.includes(key(q, r))) return back("Ya no quedaba nada por leer.");
        d.c.ruins.push(key(q, r));
        d.c.c.ruin++;
        m.loot = ruinGift(d.c.ruins.length);
        await this.report(m.uid, { k: "nota", title: s.name, text: `ruina:${(d.c.ruins.length - 1) % 12}`, at: m.to, loot: m.loot });
        this.mark(d);
        this.turn(m);
        return this.saveMarch(m);
      }
      if (S.down > this.now) return back("Alguien pasó antes. Solo quedaban brasas.");
      if (S.busy > this.now) return back("Ya había una batalla ahí. Dieron media vuelta.");
      if (m.kind === "fogaril" && friendly(S, d)) return back("El fogaril ya estaba encendido por los tuyos.");
      m.cfg = await this.guardCfg(m, s, S);
      if (m.direct) {
        S.busy = this.now + DIRECT_WAIT;
        await this.saveSite(S);
      }
    }
    if (m.direct) {
      m.st = "wait";
      m.way = m.t1 - m.t0;
      m.t1 = this.now + DIRECT_WAIT;
      return this.saveMarch(m);
    }
    await this.resolve(m, null);
  }
  /** Quién defiende un sitio: su guardia, o la guarnición de quien lo tiene. */
  private async guardCfg(m: MarchDoc, s: Site, S: SiteDoc): Promise<BattleCfg> {
    const seed = hash(this.W.seed, s.q, s.r, m.t1 & 0xffff);
    if (!S.own) return siteCfg(seed, m.side!, s);
    const posts = await this.t.find<PostDoc>("pst", { w: this.W.id, b: key(s.q, s.r), limit: 40 });
    const O = await this.city(S.own);
    let army: Army = { recluta: 14 * s.l ** 2, arquero: 9 * s.l ** 2 };
    for (const p of posts) army = plus(army, p.d.army);
    return garrisonCfg(seed, m.side!, O ? mySide(O.c, army, "muro", false) : { ...m.side!, army, dragon: null });
  }

  /** Cierra una batalla contra la Bruma, dirigida o no. */
  async resolve(m: MarchDoc, orders: Order[] | null): Promise<{ win: boolean; report: Report }> {
    const d = (await this.city(m.uid))!;
    const c = d.c;
    advance(c, this.now);
    const cfg = m.cfg!;
    const boss = m.kind === "nacar";
    if (boss && (m.turn !== this.lap || !this.bossUp())) {
      // otros la hundieron mientras esta gente esperaba órdenes: ese daño no puede caerle a la que apenas duerme
      c.boss.used = Math.max(0, c.boss.used - 1);
      const R = await this.report(m.uid, { k: "nota", title: m.name, text: "Cuando les tocaba pelear, el agua ya estaba quieta. Nácar se había hundido y todos vuelven enteros. Ese intento no cuenta.", at: m.to, of: { id: m.id, win: true } });
      this.mark(d);
      this.turn(m);
      await this.saveMarch(m);
      return { win: true, report: R };
    }
    const b = new Battle(cfg, orders === null).run(orders ?? []);
    this.clock(m, b, orders);
    const win = b.win === 0;
    const left = b.survivors(0);
    if (!win && !boss) {
      if (b.fled) for (const u in left) left[u as UnitId] = Math.floor((left[u as UnitId] ?? 0) * 0.6);
      else for (const u in left) delete left[u as UnitId];
    }
    const dead = plus(m.army, left, -1);
    if (boss) for (const u in dead) dead[u as UnitId] = Math.ceil((dead[u as UnitId] ?? 0) * (1 - BOSS_SPARE));
    const hurt = takeLosses(c, dead, win || boss ? 1 : 0.5);
    const foeLeft = b.survivors(1);
    const foe = cfg.waves.reduce((a, w) => plus(a, w.army), { ...cfg.sides[1].army });
    const foeDead = plus(foe, foeLeft, -1);
    c.c.kill += armyCount(foeDead);
    if (orders) {
      c.c.direct++;
      c.c.skill += b.orders.filter((o) => o.s !== "retira").length;
    }
    if (m.dragon) c.dragon.hp = Math.max(0.03, b.drakeHp(0));
    m.army = plus(m.army, dead, -1);
    const rm = armyRoom(m.army);
    c.away = Math.max(0, c.away - (m.rm - rm));
    m.rm = rm;

    const rep: Omit<Report, "id" | "t"> = { k: win ? "win" : "lose", title: m.name, at: m.to, sent: { ...cfg.sides[0].army }, dead, hurt, foe, foeDead };
    if (boss) {
      const B = this.W.boss;
      let dmg = Math.round(b.bossDmg);
      const had = this.hurtBoss(c);
      if (!had) {
        // si le quedaba un premio de otra vuelta, se le paga antes de anotar esta
        await this.payBoss(d);
        // Nácar se crece con cada ciudad que la reta: hacen falta unas cinco peleas por cabeza para hundirla
        const more = Math.round(dmg * 4.2 * Math.max(0, (B.t1 - this.now) / (B.t1 - B.t0)));
        B.hp += more;
        B.max += more;
      }
      dmg = Math.min(B.hp, dmg);
      B.hp -= dmg;
      Object.assign(c.boss, { n: this.lap, dmg: had + dmg });
      B.top = [...B.top.filter((x) => x.uid !== d.uid), { uid: d.uid, name: d.name, tag: d.tag, dmg: had + dmg }].sort((x, y) => y.dmg - x.dmg).slice(0, 10);
      this.worldDirty = true;
      c.c.boss++;
      Object.assign(rep, { k: "nacar", dmg, foe: undefined, foeDead: undefined });
      if (m.dragon) {
        rep.xp = Math.round(60 * 1.22 ** c.b.fortaleza);
        gainXp(c, rep.xp);
      }
      if (B.hp <= 0) this.sinkBoss(true);
    } else {
      const s = siteAt(this.W.seed, m.to[0], m.to[1])!;
      const S = await this.site(s.q, s.r);
      S.busy = 0;
      if (m.dragon) {
        rep.xp = Math.round(siteXp(s) * (win ? 1 : 0.15));
        gainXp(c, rep.xp);
      }
      if (win) {
        if (s.k === "fogaril") {
          await this.light(d, m, s, S, { cfg, orders: b.orders });
          rep.text = "luz";
        } else {
          m.loot = carry(siteLoot(s), loadOf(c, m.army, m.dragon));
          rep.loot = m.loot;
          S.down = this.now + respawn(s);
          if (s.k === "camp") {
            c.c.camp++;
            c.c.campL = Math.max(c.c.campL, s.l);
          } else c.c.hold++;
        }
      } else if (S.own && (await this.city(S.own))) await this.tower(m, s, S, partOf(foe, foeDead), 1, `${d.name} quiso quedarse con este fogaril y la guardia no le dejó.`, { cfg, orders: b.orders });
      await this.saveSite(S);
    }
    if (m.dragon) rep.dragon = c.dragon.hp;
    rep.of = { id: m.id, win };
    const R = await this.report(m.uid, rep, { cfg, orders: b.orders });
    this.mark(d);
    if (!armyCount(m.army) && !m.dragon) await this.t.del("mar", m.id);
    else {
      this.turn(m);
      await this.saveMarch(m);
    }
    return { win, report: R };
  }
  /** Les quita a quienes tenían tropa ahí los que cayeron, y les cuenta cómo les fue. Devuelve cuántos cayeron en total. */
  private async lentLosses(posts: Row<PostDoc>[], lost: (a: Army) => Army, f: number, r: { title: string; text: string }, play: { cfg: BattleCfg; orders: Order[] }): Promise<Army> {
    let all: Army = {};
    for (const p of posts) {
      const sent = p.d.army;
      const dead = lost(sent);
      all = plus(all, dead);
      p.d.army = plus(sent, dead, -1);
      if (armyCount(p.d.army)) await this.t.put("pst", p);
      else await this.t.del("pst", p.id);
      const P = await this.city(p.d.uid);
      if (!P) continue;
      P.c.away = Math.max(0, P.c.away - armyRoom(dead));
      const hurt = takeLosses(P.c, dead, f);
      this.mark(P);
      await this.report(P.uid, { k: "nota", ...r, at: p.d.at, sent, dead, hurt }, play);
    }
    return all;
  }
  /** Cómo le fue a la guardia de un fogaril. Quien lo tiene se entera aunque no hubiera dejado a nadie. */
  private async tower(m: MarchDoc, s: Site, S: SiteDoc, lost: (a: Army) => Army, f: number, text: string, play: { cfg: BattleCfg; orders: Order[] }): Promise<void> {
    const posts = await this.t.find<PostDoc>("pst", { w: this.W.id, b: key(s.q, s.r), limit: 40 });
    await this.lentLosses(posts, lost, f, { title: s.name, text }, play);
    if (!posts.some((p) => p.d.uid === S.own)) await this.report(S.own, { k: "nota", title: s.name, text, at: m.to }, play);
  }
  /** Un fogaril cambia de manos. */
  private async light(d: CityDoc, m: MarchDoc, s: Site, S: SiteDoc, play: { cfg: BattleCfg; orders: Order[] }): Promise<void> {
    if (S.own) {
      const O = await this.city(S.own);
      if (O) {
        O.c.lit = O.c.lit.filter((x) => x.q !== s.q || x.r !== s.r);
        this.mark(O);
        await this.tower(m, s, S, (a) => a, 0.8, `${d.name} se quedó con este fogaril.`, play);
      }
    }
    Object.assign(S, { own: d.uid, ownName: d.name, ownTag: d.tag, ownCid: d.cid, calm: this.now + LIT_CALM });
    d.c.lit.push({ q: s.q, r: s.r, k: s.res!, l: s.l });
    d.c.c.beacon++;
    if (m.stay && armyCount(m.army)) {
      await this.t.put<PostDoc>("pst", { id: rid(), w: this.W.id, a: d.uid, b: key(s.q, s.r), n: this.now, d: { uid: d.uid, who: d.name, at: [s.q, s.r], name: s.name, army: m.army, side: m.side!, host: d.uid } });
      m.army = {};
      m.rm = 0;
    }
  }
  async quench(d: CityDoc, q: number, r: number): Promise<void> {
    const S = await this.site(q, r);
    if (S.own !== d.uid) fail("Ese fogaril no es tuyo.");
    d.c.lit = d.c.lit.filter((x) => x.q !== q || x.r !== r);
    for (const p of await this.t.find<PostDoc>("pst", { w: this.W.id, b: key(q, r), limit: 40 })) await this.leavePost(p.id, p.d);
    Object.assign(S, { own: "", ownName: "", ownTag: "", ownCid: "", calm: 0 });
    await this.saveSite(S);
    this.mark(d);
  }

  /* --------------------------------------------------------- otras ciudades */

  private async siege(m: MarchDoc, d: CityDoc, back: (t: string) => Promise<void>): Promise<void> {
    const T = await this.cityAt(m.to[0], m.to[1]);
    if (!T) return back("La ciudad ya no estaba.");
    advance(T.c, this.now);
    if (T.c.shield > this.now) return back("Llegaron tarde: la ciudad ya estaba en tregua.");
    if (d.cid && T.cid === d.cid) return back("Ahora son de tu Cordada. Volvieron sin desenvainar.");
    const posts = await this.t.find<PostDoc>("pst", { w: this.W.id, b: key(T.q, T.r), limit: 40 });
    let extra: Army = {};
    for (const p of posts) extra = plus(extra, p.d.army);
    const own: Army = T.c.hide ? {} : { ...T.c.troops };
    delete own.porteador;
    const cfg = pvpCfg(hash(this.W.seed, m.t1 & 0xffff, T.q), m.side!, { ...T.c, troops: own }, extra);
    const b = new Battle(cfg, true).run();
    const win = b.win === 0;
    const c = d.c;
    const left = win ? b.survivors(0) : {};
    const dead = plus(m.army, left, -1);
    const hurt = takeLosses(c, dead, win ? 1 : 0.5);
    if (m.dragon) c.dragon.hp = Math.max(0.03, b.drakeHp(0));
    if (cfg.sides[1].dragon) T.c.dragon.hp = Math.max(0.03, b.drakeHp(1));
    // el que defiende nunca pierde más de seis de cada diez
    const foe = { ...cfg.sides[1].army };
    const fallen = plus(foe, b.survivors(1), -1);
    const foeDead = win ? share(fallen, 0.6) : fallen;
    const lostBy = partOf(foe, foeDead);
    const ownDead = lostBy(own);
    addArmy(T.c.troops, ownDead, -1);
    const ownHurt = takeLosses(T.c, ownDead, 1.3);
    const play = { cfg, orders: b.orders };
    const allyDead = await this.lentLosses(posts, lostBy, 1, { title: `Tu gente con ${T.name}`, text: win ? `${d.name} atacó su ciudad y no alcanzaron para detener el golpe.` : `${d.name} atacó su ciudad y entre todos la defendieron.` }, play);
    m.army = left;
    const rm = armyRoom(left);
    c.away = Math.max(0, c.away - (m.rm - rm));
    m.rm = rm;
    c.c.kill += armyCount(foeDead);
    T.c.c.kill += armyCount(dead);
    let xp = 0;
    if (m.dragon) {
      xp = Math.round(30 * 1.32 ** Math.min(13, T.c.b.fortaleza) * (win ? 1 : 0.2));
      gainXp(c, xp);
    }
    if (win) {
      const safe = vaultOf(T.c);
      const pot: Cost = {};
      for (const r of RES) pot[r] = Math.floor(Math.max(0, T.c.bag[r] - safe) * 0.5);
      m.loot = carry(pot, loadOf(c, left, m.dragon));
      for (const r of RES) T.c.bag[r] -= m.loot[r] ?? 0;
      c.c.pvp++;
      T.c.shield = Math.max(T.c.shield, this.now + LOSER_CALM);
    }
    await this.report(m.uid, { k: win ? "win" : "lose", title: T.name, ...(T.bot === undefined ? { face: caraOf(T.uid, T.face) } : {}), at: m.to, sent: { ...cfg.sides[0].army }, dead, hurt, foe, foeDead, ...(m.loot ? { loot: m.loot } : {}), ...(xp ? { xp } : {}), ...(m.dragon ? { dragon: c.dragon.hp } : {}) }, play);
    await this.report(T.uid, { k: win ? "saqueo" : "def", title: d.name, face: caraOf(d.uid, d.face), at: m.from, text: win ? `${d.name} venció a tu guardia. Tu ciudad queda en tregua unas horas.` : `Tu ciudad rechazó a ${d.name}.`, sent: own, dead: ownDead, hurt: ownHurt, ...(armyCount(extra) ? { ally: extra, allyDead } : {}), foe: { ...cfg.sides[0].army }, foeDead: dead, ...(m.loot ? { loot: m.loot } : {}) }, play);
    this.mark(d);
    this.mark(T);
    if (!armyCount(m.army) && !m.dragon) return void (await this.t.del("mar", m.id));
    this.turn(m);
    await this.saveMarch(m);
  }
  private async settlePost(m: MarchDoc, d: CityDoc, back: (t: string) => Promise<void>): Promise<void> {
    const [q, r] = m.to;
    const T = await this.cityAt(q, r);
    const S = T ? null : await this.site(q, r);
    if (T ? !d.cid || T.cid !== d.cid : !friendly(S!, d)) return back("Ya no los esperaban. Vuelven a casa.");
    const host = T?.uid ?? S!.own;
    await this.t.del("mar", m.id);
    await this.t.put<PostDoc>("pst", { id: rid(), w: this.W.id, a: d.uid, b: key(q, r), n: this.now, d: { uid: d.uid, who: d.name, at: m.to, name: m.name, army: m.army, side: m.side!, host } });
    if (host !== d.uid) await this.report(host, { k: "nota", title: "Llegaron refuerzos", face: caraOf(d.uid, d.face), text: `${d.name} mandó tropa a cuidar ${T ? "tu ciudad" : m.name}.`, ...(T ? {} : { at: m.to }), sent: m.army });
  }
  private async spy(m: MarchDoc, d: CityDoc): Promise<void> {
    await this.t.del("mar", m.id);
    const T = await this.cityAt(m.to[0], m.to[1]);
    if (!T) return;
    advance(T.c, this.now);
    const eye = d.c.b.atalaya + know(d.c, "cetreria");
    const guard = T.c.b.atalaya + know(T.c, "cetreria") * 0.5;
    const good = eye + 2 >= guard;
    const posts = await this.t.find<PostDoc>("pst", { w: this.W.id, b: key(T.q, T.r), limit: 40 });
    let troops: Army = T.c.hide ? {} : { ...T.c.troops };
    for (const p of posts) troops = plus(troops, p.d.army);
    d.c.c.scout++;
    await this.report(d.uid, {
      k: "halcon", title: T.name, ...(T.bot === undefined ? { face: caraOf(T.uid, T.face) } : {}), at: m.to, text: good ? "" : "Su Atalaya vio venir al halcón y solo alcanzó a mirar los almacenes.",
      spy: { bag: Object.fromEntries(RES.map((r) => [r, Math.floor(T.c.bag[r])])), safe: vaultOf(T.c), troops: good ? troops : null, b: good ? { fortaleza: T.c.b.fortaleza, muralla: T.c.b.muralla, enfermeria: T.c.b.enfermeria, atalaya: T.c.b.atalaya } : null, dragon: T.c.dragon.born && good ? { lvl: T.c.dragon.lvl, line: T.c.dragon.line, home: canFly(T.c) && !T.c.hide } : null, ...(good ? { boon: BOON_IDS.filter((b) => live(T.c, b)) } : {}) },
    });
    await this.report(T.uid, { k: "nota", title: "Un halcón sobrevoló tu ciudad", ...(guard >= eye - 1 ? { face: caraOf(d.uid, d.face) } : {}), text: guard >= eye - 1 ? `Lo mandó ${d.name}.` : "No alcanzaron a ver de quién era.", at: [d.q, d.r] });
    this.mark(d);
  }

  /* --------------------------------------------------- batallas en casa y en marcha */

  async ticket(uid: string): Promise<TicketDoc | null> {
    return (await this.t.find<TicketDoc>("fgt", { w: this.W.id, a: uid, limit: 1 }))[0]?.d ?? null;
  }
  async homeFight(d: CityDoc, k: "puerta" | "marea", form: FormId, dragon: boolean): Promise<Ticket> {
    const c = d.c;
    advance(c, this.now);
    this.free(d);
    let cfg: BattleCfg;
    let n = 0;
    if (k === "puerta") {
      if (c.c.gate) fail("La puerta ya está en calma.");
      if (!c.dragon.born) fail("Primero despierta a tu dragona.");
      if ((c.troops.recluta ?? 0) < 10) fail("Necesitas al menos diez reclutas.");
      cfg = gateCfg(hash(this.W.seed, d.q, d.r), c);
    } else {
      if (c.b.fortaleza < 4) fail("La Marea empieza a subir cuando tu Fortaleza llega al nivel 4.");
      if (c.tide.next > this.now) fail("La Bruma todavía no vuelve a subir.");
      n = c.tide.best + 1;
      const fly = dragon && canFly(c);
      if (armyCount(c.troops) - (c.troops.porteador ?? 0) < 1 && !fly) fail("No hay nadie en casa para defender.");
      const real = c.troops;
      c.troops = { ...real };
      delete c.troops.porteador;
      cfg = tideCfg(hash(this.W.seed, d.q, n), c, n, form, fly);
      c.troops = real;
      c.tide.next = this.now + TIDE_REST;
    }
    const T: TicketDoc = { id: rid(), uid: d.uid, k, cfg, army: { ...cfg.sides[0].army }, n, dragon: !!cfg.sides[0].dragon, until: this.now + DIRECT_WAIT };
    d.busy = T.until;
    await this.t.put<TicketDoc>("fgt", { id: T.id, w: this.W.id, a: d.uid, b: "", n: T.until, d: T });
    this.mark(d);
    return this.showTicket(T);
  }
  private showTicket(T: TicketDoc): Ticket {
    return { id: T.id, k: T.k, cfg: T.cfg, until: T.until, title: T.k === "puerta" ? "La puerta" : `Marea ${T.n}`, ...(T.begun === undefined ? {} : { begun: T.begun }) };
  }
  /**
   * «Comenzar». Desde aquí corre el reloj y la batalla ya no se puede empezar de nuevo: quien recarga la página sigue donde iba.
   * `by` es de la pantalla que la empezó: así se puede repetir el aviso si se perdió la respuesta.
   */
  async begin(d: CityDoc, id: string, by: string): Promise<void> {
    const until = this.now + DIRECT_WAIT;
    /** Falso si ya se había avisado. */
    const first = (x: Begun): boolean => {
      if (x.begun !== undefined) return x.go === by ? false : fail("Esa batalla ya empezó en otra pantalla.");
      Object.assign(x, { begun: this.now, go: by });
      return true;
    };
    const f = await this.t.get<TicketDoc>("fgt", id);
    if (f && f.d.uid === d.uid) {
      if (!first(f.d)) return;
      d.busy = f.n = f.d.until = until;
      this.mark(d);
      return this.t.put("fgt", f);
    }
    const m = (await this.t.get<MarchDoc>("mar", id))?.d;
    if (!m || m.uid !== d.uid || m.st !== "wait" || !m.cfg) return fail("Esa batalla ya terminó.");
    if (!first(m)) return;
    m.t1 = until;
    await this.saveMarch(m);
    if (m.kind === "nacar") return;
    const S = await this.site(m.to[0], m.to[1]);
    S.busy = until;
    await this.saveSite(S);
  }
  /** Nadie dirige más rápido que al doble: unas órdenes que llegan antes de tiempo no se dieron mirando la batalla. */
  private clock(x: Begun, b: Battle, orders: Order[] | null): void {
    if (orders && (x.begun === undefined || b.k * 50 > this.now - x.begun + 3000)) fail("Esas órdenes llegaron antes de tiempo. La batalla sigue esperándote.");
  }
  async closeTicket(T: TicketDoc, orders: Order[] | null): Promise<{ win: boolean; report: Report } | null> {
    await this.t.del("fgt", T.id);
    const d = await this.city(T.uid);
    if (!d) return null;
    const c = d.c;
    advance(c, this.now);
    d.busy = 0;
    const b = new Battle(T.cfg, orders === null).run(orders ?? []);
    this.clock(T, b, orders);
    const win = b.win === 0;
    const foe = T.cfg.waves.reduce((a, w) => plus(a, w.army), { ...T.cfg.sides[1].army });
    const foeDead = plus(foe, b.survivors(1), -1);
    if (orders) {
      c.c.direct++;
      c.c.skill += b.orders.filter((o) => o.s !== "retira").length;
    }
    c.c.kill += armyCount(foeDead);
    const rep: Omit<Report, "id" | "t"> = { k: "marea", title: T.k === "puerta" ? "La puerta" : `Marea ${T.n}`, sent: T.army, foe, foeDead, text: win ? "win" : "lose" };
    if (T.k === "puerta") {
      if (win) c.c.gate++;
      rep.dead = {};
    } else {
      const fallen = plus(T.army, b.survivors(0), -1);
      const dead = win ? fallen : share(fallen, 0.5);
      for (const u in dead) dead[u as UnitId] = Math.min(dead[u as UnitId] ?? 0, c.troops[u as UnitId] ?? 0);
      addArmy(c.troops, dead, -1);
      rep.dead = dead;
      rep.hurt = takeLosses(c, dead, 1.6);
      if (T.dragon) {
        c.dragon.hp = Math.max(0.03, b.drakeHp(0));
        rep.dragon = c.dragon.hp;
        rep.xp = Math.round(tideXp(T.n) * (win ? 1 : 0.2));
        gainXp(c, rep.xp);
      }
      if (win) {
        c.tide.best = Math.max(c.tide.best, T.n);
        c.c.tide++;
        rep.loot = store(c, tideGift(T.n));
        const it = tideItems(T.n);
        give(c, it);
        if (it.llave) rep.it = it;
      }
    }
    rep.of = { id: T.id, win };
    const report = await this.report(d.uid, rep, { cfg: T.cfg, orders: b.orders });
    this.mark(d);
    return { win, report };
  }
  /** El navegador ya peleó: aquí se repite con sus órdenes para saber qué pasó de verdad. */
  async fight(d: CityDoc, id: string, orders: Order[] | null): Promise<{ win: boolean; report: Report }> {
    const f = await this.t.get<TicketDoc>("fgt", id);
    if (f && f.d.uid === d.uid) return (await this.closeTicket(f.d, orders))!;
    const m = await this.t.get<MarchDoc>("mar", id);
    if (m && m.d.uid === d.uid && m.d.st === "wait" && m.d.cfg) return this.resolve(m.d, orders);
    // ya se había resuelto: se perdió la respuesta, o tardó tanto que la gente peleó sin esperar órdenes
    const had = (await this.t.find<Report>("rep", { w: this.W.id, a: d.uid, desc: true, limit: 20 })).find((x) => x.d.of?.id === id);
    if (!had) fail("Esa batalla ya terminó.");
    return { win: had!.d.of!.win, report: had!.d };
  }

  /* ---------------------------------------------------------- el timón y los cofres */

  /** La vuelta del día. El sorteo es aquí: el navegador solo hace girar el timón hasta donde se le dice. Pedirla otra vez no da nada más. */
  spin(d: CityDoc): { i: number; got: Prize; again: boolean } {
    const c = d.c;
    advance(c, this.now);
    const day = dayOf(this.now);
    if (c.spin.d === day && c.spin.got) return { i: c.spin.i, got: c.spin.got, again: true };
    const i = draw(WHEEL, this.luck());
    const got = prizeOf(c, WHEEL[i]!, this.luck());
    award(c, got);
    c.spin = { d: day, i, got };
    c.c.spin++;
    this.mark(d);
    return { i, got, again: false };
  }
  /** Abre `n` cofres, con una llave cada uno. `id` es de quien los pide: si se perdió la respuesta y vuelve a pedir, ve lo mismo sin gastar otra llave. */
  chest(d: CityDoc, id: string, n: number): Prize[] {
    if (id && d.box?.id === id) return d.box.got;
    const c = d.c;
    advance(c, this.now);
    const k = whole(n);
    if (!(k >= 1 && k <= CHEST_AT_ONCE)) fail(`Se abren hasta ${CHEST_AT_ONCE} a la vez.`);
    if (has(c, "llave") < k) fail(has(c, "llave") ? "No te alcanzan las llaves." : "Necesitas una llave.");
    const got: Prize[] = [];
    for (let i = 0; i < k * CHEST_DRAWS; i++) got.push(prizeOf(c, CHEST[draw(CHEST, this.luck())]!, this.luck()));
    spend(c, "llave", k);
    for (const p of got) award(c, p);
    c.c.chest += k;
    d.box = { id, got };
    this.mark(d);
    return got;
  }

  /* --------------------------------------------------------------------- Nácar */

  bossUp(): boolean {
    const B = this.W.boss;
    return B.hp > 0 && this.now >= B.t0 && this.now < B.t1;
  }
  private wakeBoss(): void {
    const B = this.W.boss;
    if (B.hp > 0 && this.now >= B.t1) this.sinkBoss(false);
  }
  private sinkBoss(won: boolean): void {
    const W = this.W;
    const B = W.boss;
    W.past = [{ n: this.lap, won, max: B.max }, ...W.past].slice(0, 12);
    W.boss = { n: B.n + (won ? 1 : 0), hp: BOSS_HP, max: BOSS_HP, t0: this.now + BOSS_SLEEP, t1: this.now + BOSS_SLEEP + BOSS_LONG, top: [] };
    this.worldDirty = true;
  }
  /** En qué vuelta de Nácar vamos. */
  private get lap(): number {
    return (this.W.past[0]?.n ?? 0) + 1;
  }
  /** Lo que alguien le lleva hecho en esta vuelta. */
  private hurtBoss(c: City): number {
    return c.boss.n === this.lap ? c.boss.dmg : 0;
  }
  /** Paga lo ganado en una vuelta que ya terminó, aunque haya tardado semanas en volver por ello. */
  async payBoss(d: CityDoc): Promise<void> {
    const { n, dmg } = d.c.boss;
    if (!dmg || n >= this.lap) return;
    d.c.boss.dmg = 0;
    this.mark(d);
    const P = this.W.past.find((x) => x.n === n);
    if (!P) return;
    const part = dmg / P.max;
    const g = bossGift(d.c, part, P.won);
    const it = bossItems(P.won);
    gain(d.c.bag, g.bag);
    give(d.c, it);
    d.c.dragon.pearls += g.pearls;
    await this.report(d.uid, { k: "nacar", title: P.won ? "Nácar se hundió" : "Nácar volvió al fondo", text: P.won ? `Tu gente hizo ${Math.max(0.1, part * 100).toFixed(1)}% del trabajo. ${g.pearls === 1 ? "Una perla" : `${g.pearls} perlas`} para ${d.c.dragon.name}.` : "Se fue antes de caer, pero la hicieron retroceder.", loot: g.bag, it, dmg });
  }
  bossView(d: CityDoc): BossView {
    const B = this.W.boss;
    const P = this.W.past[0];
    return { n: B.n, hp: B.hp, max: B.max, t0: B.t0, t1: B.t1, awake: this.bossUp(), mine: this.hurtBoss(d.c), left: d.c.boss.next <= this.now ? BOSS_TRIES : BOSS_TRIES - d.c.boss.used, again: d.c.boss.next, top: B.top.map(({ name, tag, dmg }) => ({ name, tag, dmg })), last: P ? { won: P.won } : null };
  }

  /* ------------------------------------------------------------------ Cordadas */

  async cordada(id: string): Promise<Cordada | null> {
    const r = id ? await this.t.get<Cordada>("cor", id) : null;
    return r && r.w === this.W.id ? r.d : null;
  }
  /** De su Cordada, solo lo que se ve siempre: la lista completa de gente no viaja en cada puesta al día. */
  private async brief(d: CityDoc): Promise<{ name: string; tag: string; asks: Ask[]; req: unknown[]; me?: Member } | null> {
    return (d.cid ? await this.t.get<{ name: string; tag: string; asks: Ask[]; req: unknown[]; me?: Member }>("cor", d.cid, { name: "name", tag: "tag", asks: "asks", req: "req", me: { in: "mem", uid: d.uid } }) : null)?.d ?? null;
  }
  private async saveCor(x: Cordada): Promise<void> {
    let n = 0;
    for (const m of x.mem) n += m.pow;
    await this.t.put<Cordada>("cor", { id: x.id, w: this.W.id, a: x.name.toLowerCase(), b: "", n, d: x });
  }
  private roleIn(x: Cordada, uid: string): number {
    return x.mem.find((m) => m.uid === uid)?.role ?? -1;
  }
  private async my(d: CityDoc, role = 0): Promise<Cordada> {
    const x = (await this.cordada(d.cid)) ?? fail("No estás en ninguna Cordada.");
    if (this.roleIn(x, d.uid) < role) fail("Eso lo decide quien guía la Cordada.");
    return x;
  }
  /** Marca los fogariles de alguien con su Cordada actual. */
  private async retag(d: CityDoc): Promise<void> {
    for (const l of d.c.lit) {
      const S = await this.site(l.q, l.r);
      if (S.own !== d.uid) continue;
      S.ownCid = d.cid;
      S.ownTag = d.tag;
      S.ownName = d.name;
      await this.saveSite(S);
    }
  }
  private async enter(x: Cordada, d: CityDoc, role: number): Promise<void> {
    if (x.mem.length >= COR_MAX) fail("La Cordada está completa.");
    x.req = x.req.filter((y) => y.uid !== d.uid);
    x.mem.push({ uid: d.uid, name: d.name, face: caraOf(d.uid, d.face), role, pow: power(d.c), seen: d.seen });
    d.cid = x.id;
    d.tag = x.tag;
    d.c.c.send = Math.max(1, d.c.c.send);
    this.mark(d);
    await this.retag(d);
    await this.saveCor(x);
  }
  async corNew(d: CityDoc, name: string, tag: string): Promise<void> {
    if (d.cid) fail("Primero sal de tu Cordada.");
    if (name.length < 3) fail("El nombre necesita al menos tres letras.");
    if (tag.length < 2) fail("Las siglas llevan de dos a cuatro letras.");
    if ((await this.t.find("cor", { w: this.W.id, a: name.toLowerCase(), limit: 1 })).length) fail("Ya existe una Cordada con ese nombre.");
    advance(d.c, this.now);
    if (!canPay(d.c.bag, COR_COST)) fail("Fundar una Cordada cuesta 5,000 de comida y 5,000 de madera.");
    pay(d.c.bag, COR_COST);
    await this.enter({ id: rid(), name, tag, desc: "", open: true, mem: [], req: [], asks: [] }, d, 2);
  }
  async corJoin(d: CityDoc, id: string): Promise<string> {
    if (d.cid) fail("Primero sal de tu Cordada.");
    const x = (await this.cordada(id)) ?? fail("Esa Cordada ya no existe.");
    if (x.open) {
      await this.enter(x, d, 0);
      return "Bienvenido a la Cordada.".replace("Bienvenido a", "Ya eres parte de");
    }
    if (!x.req.some((y) => y.uid === d.uid)) x.req.push({ uid: d.uid, name: d.name, face: caraOf(d.uid, d.face), pow: power(d.c) });
    if (x.req.length > 40) x.req.shift();
    await this.saveCor(x);
    return "Enviaste tu solicitud. Te avisan cuando respondan.";
  }
  async corAnswer(d: CityDoc, uid: string, yes: boolean): Promise<void> {
    const x = await this.my(d, 1);
    if (!x.req.some((y) => y.uid === uid)) fail("Esa solicitud ya se atendió.");
    x.req = x.req.filter((y) => y.uid !== uid);
    const T = await this.city(uid);
    if (yes && T && !T.cid) {
      await this.enter(x, T, 0);
      await this.report(uid, { k: "nota", title: x.name, text: "Te abrieron la puerta. Ya eres parte de la Cordada." });
    } else await this.saveCor(x);
  }
  async corLeave(d: CityDoc, uid: string): Promise<void> {
    const x = await this.my(d);
    const T = uid === d.uid ? d : await this.city(uid);
    const his = this.roleIn(x, uid);
    if (his < 0) fail("Ya no está en la Cordada.");
    if (uid !== d.uid && this.roleIn(x, d.uid) <= Math.max(0, his)) fail("No puedes sacar a alguien de tu mismo rango.");
    x.mem = x.mem.filter((m) => m.uid !== uid);
    x.asks = x.asks.filter((a) => a.uid !== uid);
    if (T) {
      T.cid = "";
      T.tag = "";
      this.mark(T);
      await this.retag(T);
      for (const p of await this.t.find<PostDoc>("pst", { w: this.W.id, a: uid, limit: 40 })) if (p.d.host !== uid) await this.leavePost(p.id, p.d);
      for (const p of await this.t.find<PostDoc>("pst", { w: this.W.id, b: homes(T), limit: 200 })) if (p.d.uid !== uid) await this.leavePost(p.id, p.d);
      if (uid !== d.uid) await this.report(uid, { k: "nota", title: x.name, text: "Te soltaron de la cuerda. Ya no eres parte de la Cordada." });
    }
    if (!x.mem.length) return this.t.del("cor", x.id);
    if (!x.mem.some((m) => m.role === 2)) x.mem.sort((a, b) => b.role - a.role || b.pow - a.pow)[0]!.role = 2;
    await this.saveCor(x);
  }
  async corRole(d: CityDoc, uid: string, role: number): Promise<void> {
    const x = await this.my(d, 2);
    const m = x.mem.find((y) => y.uid === uid) ?? fail("Ya no está en la Cordada.");
    if (uid === d.uid) fail("Para dejar la guía, pásasela a otra persona.");
    m.role = Math.max(0, Math.min(2, Math.trunc(role)));
    if (m.role === 2) x.mem.find((y) => y.uid === d.uid)!.role = 1;
    await this.saveCor(x);
  }
  async corEdit(d: CityDoc, desc: string, open: boolean): Promise<void> {
    const x = await this.my(d, 2);
    x.desc = desc;
    x.open = open;
    await this.saveCor(x);
  }
  /** Pide manos para una obra: cada compañero le quita un poco de tiempo. */
  async corAsk(d: CityDoc, b: string): Promise<void> {
    const x = await this.my(d);
    advance(d.c, this.now);
    const j = d.c.builds.find((y) => y.b === b) ?? fail("Esa obra ya terminó.");
    const id = `${d.uid}:${j.b}:${j.l}`;
    if (x.asks.some((a) => a.id === id)) fail("Ya pediste ayuda para esta obra.");
    x.asks = x.asks.filter((a) => a.t1 > this.now).slice(-60);
    x.asks.push({ id, uid: d.uid, name: d.name, what: j.b, l: j.l, t1: j.t1, by: [] });
    await this.saveCor(x);
  }
  async corHelp(d: CityDoc): Promise<number> {
    const x = await this.my(d);
    let n = 0;
    for (const a of x.asks) {
      if (a.uid === d.uid || a.by.includes(d.uid) || a.t1 <= this.now || a.by.length >= 10) continue;
      const T = await this.city(a.uid);
      if (!T) continue;
      advance(T.c, this.now);
      const j = T.c.builds.find((y) => y.b === (a.what as BuildingId) && y.l === a.l);
      a.by.push(d.uid);
      n++;
      if (!j) continue;
      j.t1 = Math.max(this.now, j.t1 - Math.max(MIN, workSecs(T.c, j.b, j.l) * 12));
      a.t1 = j.t1;
      this.mark(T);
    }
    if (n) {
      store(d.c, { com: 60 * n * d.c.b.fortaleza, mad: 60 * n * d.c.b.fortaleza });
      this.mark(d);
    }
    x.asks = x.asks.filter((a) => a.t1 > this.now && a.by.length < 10);
    await this.saveCor(x);
    return n;
  }
  async corView(id: string, d: CityDoc): Promise<CorView | null> {
    const x = await this.cordada(id);
    if (!x) return null;
    let sum = 0;
    const me = x.mem.find((y) => y.uid === d.uid);
    if (me) Object.assign(me, { pow: power(d.c), name: d.name, face: caraOf(d.uid, d.face), seen: this.now });
    for (const m of x.mem) sum += m.pow;
    const mine = d.cid === id;
    return { id: x.id, name: x.name, tag: x.tag, desc: x.desc, open: x.open, pow: sum, mem: [...x.mem].sort((a, b) => b.role - a.role || b.pow - a.pow), req: mine && this.roleIn(x, d.uid) >= 1 ? x.req : [], asks: mine ? x.asks.filter((a) => a.t1 > this.now) : [] };
  }
  async corList(d: CityDoc): Promise<CorRow[]> {
    const row = (x: Cordada, pow: number): CorRow => ({ id: x.id, name: x.name, tag: x.tag, desc: x.desc, open: x.open, pow, n: x.mem.length });
    const l = (await this.t.find<Cordada>("cor", { w: this.W.id, desc: true, limit: 50 })).map((r) => row(r.d, r.n));
    // hasta arriba, la de quien te invitó, aunque sea la más chica del mundo
    const host = d.by && !d.cid ? await this.city(d.by) : null;
    const x = host ? await this.cordada(host.cid) : null;
    if (!host || !x) return l;
    const i = l.findIndex((y) => y.id === x.id);
    return [{ ...(i < 0 ? row(x, x.mem.reduce((s, m) => s + m.pow, 0)) : l.splice(i, 1)[0]!), inv: host.name }, ...l];
  }
  async renamed(d: CityDoc): Promise<void> {
    const top = this.W.boss.top.find((x) => x.uid === d.uid);
    if (top) {
      Object.assign(top, { name: d.name, tag: d.tag });
      this.worldDirty = true;
    }
    await this.retag(d);
    const x = await this.cordada(d.cid);
    const m = x?.mem.find((y) => y.uid === d.uid);
    if (x && m) {
      m.name = d.name;
      await this.saveCor(x);
    }
  }

  /** Cambia de personaje. En la lista de su Cordada se ve de inmediato; lo que ya dijo en la charla se queda como estaba. */
  async dress(d: CityDoc, n: number): Promise<void> {
    if (d.face === n) return;
    d.face = n;
    this.mark(d);
    const x = await this.cordada(d.cid);
    const m = x?.mem.find((y) => y.uid === d.uid);
    if (!x || !m) return;
    m.face = n;
    await this.saveCor(x);
  }

  /* --------------------------------------------------------------- charla y tabla */

  async say(d: CityDoc, ch: string, text: string): Promise<void> {
    if ((d.hush ?? 0) > this.now) fail(`No puedes escribir por ahora: varias personas reportaron lo que dijiste. Vuelve en ${Math.ceil((d.hush! - this.now) / MIN)} minutos.`);
    const chan = ch === "c" ? d.cid || fail("No estás en ninguna Cordada.") : this.W.id;
    const last = await this.t.find<Msg>("cha", { w: this.W.id, a: chan, desc: true, limit: 12 });
    const mine = last.filter((x) => x.d.uid === d.uid);
    if (mine[0] && this.now - mine[0].n < 1500) fail("Espera un momento antes de volver a escribir.");
    if (mine.filter((x) => this.now - x.n < 20_000).length >= 5) fail("Espera un momento antes de volver a escribir.");
    if (mine[0]?.d.text === text && this.now - mine[0].n < 30_000) fail("Eso ya lo dijiste.");
    const m: Msg = { id: rid(), t: this.now, uid: d.uid, name: d.name, face: caraOf(d.uid, d.face), tag: d.tag, text };
    await this.t.put<Msg>("cha", { id: m.id, w: this.W.id, a: chan, b: d.uid, n: this.now, d: m });
  }
  /** Lo último que se dijo. Con `since`, solo lo que llegó de ese instante en adelante. */
  async chat(d: CityDoc, ch: string, since = 0): Promise<Msg[]> {
    const chan = ch === "c" ? d.cid : this.W.id;
    if (!chan) return [];
    return (await this.t.find<Msg>("cha", { w: this.W.id, a: chan, desc: true, limit: 60, ...(since > 0 && since <= this.now ? { min: since } : {}) })).map((x) => x.d).filter((m) => !d.mute.includes(m.uid)).reverse();
  }
  /**
   * Alguien reporta un mensaje. Se guarda lo que de verdad se dijo, no lo que diga quien reporta, y una sola vez por persona.
   * Con tres personas que ya llevan rato jugando, el mensaje se quita y su autor queda callado una hora: nadie tiene que estar vigilando.
   * En la charla del mundo, una Cordada entera cuenta como una sola voz: así no puede ponerse de acuerdo para callar a un rival.
   */
  async flag(d: CityDoc, id: string): Promise<void> {
    const m = await this.t.get<Msg>("cha", id);
    if (!m || m.w !== this.W.id || (m.a !== this.W.id && m.a !== d.cid)) return;
    if (m.d.uid === d.uid) fail("Ese mensaje es tuyo.");
    const real = d.c.b.fortaleza >= 3;
    await this.t.put<Flag>("mod", { id: `${id}:${d.uid}`, w: this.W.id, a: m.d.uid, b: id, n: this.now, d: { text: m.d.text, who: m.d.name, uid: m.d.uid, by: d.uid, byName: d.name, cid: d.cid, real, at: m.d.t } });
    const l = (await this.t.find<Flag>("mod", { w: this.W.id, b: id, limit: 50 })).filter((x) => x.d.real);
    if (new Set(l.map((x) => (m.a === this.W.id && x.d.cid) || x.d.by)).size < FLAGS) return;
    await this.t.del("cha", id);
    const A = await this.city(m.d.uid);
    if (!A) return;
    A.hush = Math.max(A.hush ?? 0, this.now + HOUR);
    this.mark(A);
  }
  async rank(): Promise<RankRow[]> {
    const l = await this.t.find<{ name: string; face?: number; tag: string; fort: number; bot?: number; off?: number }>("cty", { w: this.W.id, desc: true, limit: 140, pick: { name: "name", face: "face", tag: "tag", fort: "c.b.fortaleza", bot: "bot", off: "off" } });
    return l.filter((x) => x.d.bot == null && x.d.off == null).slice(0, 100).map((x) => ({ uid: x.id, name: x.d.name, face: caraOf(x.id, x.d.face), tag: x.d.tag, val: x.n, fort: x.d.fort }));
  }

  /* -------------------------------------------------------------------- estado */

  private show(m: MarchDoc): March {
    const { side: _s, cfg: _c, rm: _r, stay: _y, way: _w, turn: _t, begun: _b, go: _g, ...rest } = m;
    return rest;
  }
  async state(d: CityDoc): Promise<State> {
    const now = this.now;
    advance(d.c, now);
    await this.payBoss(d);
    const w = this.W.id;
    const here = key(d.q, d.r);
    const [mine, near, sent, kept, T, x, news, unread, lw, lc] = await Promise.all([
      this.marches(d.uid),
      this.t.find<MarchDoc>("mar", { w, b: here, limit: 30, pick: COMING }),
      this.t.find<PostDoc>("pst", { w, a: d.uid, limit: 40, pick: POST }),
      this.t.find<PostDoc>("pst", { w, b: homes(d), not: d.uid, limit: 120, pick: POST }),
      this.ticket(d.uid),
      this.brief(d),
      this.t.find<Pick<Report, "k" | "title" | "text">>("rep", { w, a: d.uid, b: "n", desc: true, limit: 1, pick: { k: "k", title: "title", text: "text" } }),
      this.t.count("rep", { w, a: d.uid, b: "n" }),
      this.t.find("cha", { w, a: w, desc: true, limit: 1, pick: {} }),
      d.cid ? this.t.find("cha", { w, a: d.cid, desc: true, limit: 1, pick: {} }) : [],
    ]);
    const inc: Incoming[] = [];
    for (const x of near) {
      const m = x.d;
      if (m.uid === d.uid || m.st !== "go" || (m.kind !== "ciudad" && m.kind !== "puesto") || d.c.b.atalaya < 1) continue;
      if (m.kind === "puesto") continue;
      const from = await this.city(m.uid);
      inc.push({ id: x.id, who: m.who, face: caraOf(m.uid, from?.face), tag: from?.tag ?? "", from: m.from, t0: m.t0, t1: m.t1, size: d.c.b.atalaya >= 5 ? armyCount(m.army) : null, dragon: d.c.b.atalaya >= 3 && m.dragon });
    }
    const posts: Post[] = [];
    const seen = new Set<string>();
    for (const x of [...sent, ...kept]) {
      if (seen.has(x.id)) continue;
      seen.add(x.id);
      posts.push({ id: x.id, uid: x.d.uid, who: x.d.who, at: x.d.at, name: x.d.name, army: x.d.army, mine: x.d.uid === d.uid });
    }
    const wait = mine.find((m) => m.st === "wait" && m.cfg);
    const role = x?.me?.role ?? -1;
    if (d.cid && !x) {
      d.cid = d.tag = "";
      this.mark(d);
    }
    return {
      now,
      me: { uid: d.uid, name: d.name, face: caraOf(d.uid, d.face), safe: d.safe, q: d.q, r: d.r, busy: d.busy, mute: d.mute },
      city: d.c,
      world: { id: w, name: this.W.name, seed: this.W.seed, pop: this.W.pop },
      marches: mine.map((m) => this.show(m)),
      incoming: inc,
      posts,
      ticket: T ? this.showTicket(T) : wait ? { id: wait.id, k: "marcha", cfg: wait.cfg!, until: wait.t1, title: wait.name, ...(wait.begun === undefined ? {} : { begun: wait.begun }) } : null,
      boss: this.bossView(d),
      cor: x ? { id: d.cid, name: x.name, tag: x.tag, role, asks: x.asks.filter((a) => a.uid !== d.uid && a.t1 > now && !a.by.includes(d.uid) && a.by.length < 10).length, reqs: role >= 1 ? x.req.length : 0 } : null,
      unread,
      news: ((r) => (r ? { id: r.id, k: r.d.k, title: r.d.title, text: r.d.text ?? "" } : null))(news[0]),
      chat: { w: lw[0]?.n ?? 0, c: lc[0]?.n ?? 0 },
    };
  }
  async reports(d: CityDoc): Promise<Report[]> {
    const l = await this.t.find<Report>("rep", { w: this.W.id, a: d.uid, desc: true, limit: 60 });
    const out = l.map((x) => ({ ...x.d }));
    await Promise.all(l.filter((x) => !x.d.seen).map((x) => this.t.put("rep", { ...x, b: "", d: { ...x.d, seen: true } })));
    // más allá de sesenta ya nadie los ve: se van, con sus repeticiones
    if (l.length === 60) await Promise.all(["rep", "rpl"].map((k) => this.t.purge(k, { w: this.W.id, a: d.uid, max: l[59]!.n - 1 })));
    return out;
  }
  /** Lo último que un halcón tuyo vio en esa celda. No marca nada como leído. */
  async spied(d: CityDoc, q: number, r: number): Promise<Report | null> {
    const l = await this.t.find<Report>("rep", { w: this.W.id, a: d.uid, desc: true, limit: 60 });
    return l.find((x) => x.d.spy && x.d.at?.[0] === q && x.d.at[1] === r)?.d ?? null;
  }
  async replay(d: CityDoc, id: string): Promise<{ cfg: BattleCfg; orders: Order[] }> {
    const r = await this.t.get<{ cfg: BattleCfg; orders: Order[] }>("rpl", id);
    if (!r || r.a !== d.uid) fail("Esa batalla ya no se guarda.");
    return r!.d;
  }
  /** Borra todo rastro de una cuenta en el mundo. */
  async wipe(d: CityDoc): Promise<void> {
    if (d.cid) await this.corLeave(d, d.uid);
    for (const l of [...d.c.lit]) await this.quench(d, l.q, l.r);
    for (const k of ["mar", "rep", "rpl", "pst", "fgt"]) await this.t.purge(k, { w: this.W.id, a: d.uid });
    await this.t.purge("cha", { w: this.W.id, b: d.uid });
    // lo que reportó y lo que le reportaron también se va
    for (const x of await this.t.find<Flag>("mod", { w: this.W.id, limit: 5000 })) if (x.a === d.uid || x.d.by === d.uid) await this.t.del("mod", x.id);
    this.W.boss.top = this.W.boss.top.filter((x) => x.uid !== d.uid);
    this.release(d);
    this.worldDirty = true;
    await this.t.del("cty", d.uid);
    this.cities.delete(d.uid);
    this.dirty.delete(d.uid);
  }
  /** Borra la cuenta, sus sesiones y su ciudad. */
  async erase(d: CityDoc): Promise<void> {
    for (const k of ["tok", "bad"]) await this.t.purge(k, { w: "", a: d.uid });
    await this.t.del("nam", d.name.toLowerCase());
    await this.t.del("acc", d.uid);
    await this.wipe(d);
  }
}
export const newWorld = (id: string, seed: number, now: number): World => ({
  id, name: ["Cumbres de Ceniza", "Los Riscos Altos", "Sierra Tizón", "Mar de Bruma", "Las Hermanas", "Collado Frío"][(Number(id.replace(/\D/g, "")) - 1 || 0) % 6]!, seed, born: now, next: 0, pop: 0,
  boss: { n: 1, hp: BOSS_HP, max: BOSS_HP, t0: now, t1: now + BOSS_LONG, top: [] }, past: [], swept: now,
});
export { capOf, restMs, saveOf, STAGES, dragonSnap, armyLoad, isTroop };
export type { Row, KnowId, TroopId };
