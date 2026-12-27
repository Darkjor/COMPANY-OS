/** Qué se está viendo: la escena, el panel abierto, la batalla y lo que señala la guía. */
import type { BattleCfg, Order } from "../../core/battle.ts";
import { sitesIn, inReach, reachOf, LIT_REACH, siteAt, type Site } from "../../core/world.ts";
import { dist, key } from "../../core/hex.ts";
import { buildBefore, buildBlock } from "../../core/city.ts";
import { QUESTS, questDone, type Quest } from "../../core/quests.ts";
import type { Report, Ticket } from "../../core/net.ts";
import { BUILDING_IDS, buildCost, canPay, TROOPS } from "../../core/data.ts";
import type { BuildingId, City, Cost, Items, KnowId, TroopId, UnitId } from "../../core/types.ts";
import { app, saved } from "../app.ts";
import { snd } from "../audio/sound.ts";
import { BattleScene, type Place } from "../render/battle.ts";
import { CityScene } from "../render/city.ts";
import { MapScene } from "../render/map.ts";
import { stage } from "../stage.ts";

export type Panel =
  | { k: "edificio"; b: BuildingId; tab?: number; u?: TroopId; id?: KnowId }
  | { k: "sitio"; q: number; r: number }
  | { k: "marcha"; q: number; r: number }
  | { k: "informes"; id?: string }
  | { k: "cordada"; tab?: number }
  | { k: "timon"; tab?: number }
  | { k: "libro"; tab?: number; u?: UnitId }
  | { k: "reglas" }
  | { k: "buscar"; seek?: "camp" | "fogaril" | "ruina" | "senorio" }
  | { k: "invita" | "ejercito" | "encargos" | "charla" | "rango" | "bolsa" | "ajustes" | "personaje" | "marea" | "nacar" | "mas" | "puerta" };
export interface Fight {
  scene: BattleScene;
  title: string;
  /** Vacío en una repetición. */
  ticket: Ticket | null;
  from: "city" | "map";
  /** Seña de esta pantalla: si se pierde la respuesta y se vuelve a pedir la salida, el servidor sabe que es la misma. */
  key: string;
  /** Esperando a que el servidor dé la salida. */
  wait: boolean;
  /** Se quedó a medias y sigue donde iba. */
  back: boolean;
  /** null: aún peleando · "envio": esperando al servidor. */
  end: null | "envio" | "error" | { win: boolean; report: Report };
}

/** Lo que llevaba la batalla que se estaba dirigiendo, por si se cierra o se recarga la página. */
interface Kept { id: string; k: number; o: Order[] }
export function kept(id: string): Kept | null {
  try {
    const x = JSON.parse(saved.get("pelea") || "null") as Kept | null;
    return x && x.id === id && Number.isInteger(x.k) && Array.isArray(x.o) ? x : null;
  } catch {
    return null;
  }
}
const keep = (f: Fight): void => saved.set("pelea", JSON.stringify({ id: f.ticket!.id, k: f.scene.b.k, o: f.scene.b.orders } satisfies Kept));

export const city = new CityScene();
export const map = new MapScene();

class Nav {
  scene: "city" | "map" | "battle" = "city";
  panel: Panel | null = null;
  private stack: Panel[] = [];
  fight: Fight | null = null;
  /** Encargo que la guía está señalando porque se pidió ayuda. */
  guided = "";
  /** Yesca está hablando del encargo actual. */
  talk = false;
  /** Despertó o cambió de etapa: se celebra a pantalla completa. */
  party: number | null = null;
  gains: { id: number; bag: Cost; it: Items } | null = null;
  private gid = 0;
  private subs = new Set<() => void>();

  sub(fn: () => void): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
  poke(): void {
    hintAt = 0;
    for (const f of [...this.subs]) f();
  }
  go(s: "city" | "map"): void {
    if (this.scene === s) return;
    this.scene = s;
    this.shut();
    stage.set(s === "city" ? city : map);
    snd.music(s === "city" ? "ciudad" : "mapa");
    this.poke();
  }
  open(p: Panel, push = false): void {
    if (push && this.panel) this.stack.push(this.panel);
    else if (!push) this.stack = [];
    this.panel = p;
    this.talk = false;
    this.mark();
    this.poke();
  }
  get deep(): boolean {
    return this.stack.length > 0;
  }
  back(): void {
    const p = this.stack.pop();
    if (!p) return this.close();
    this.panel = p;
    this.mark();
    this.poke();
  }
  private shut(): void {
    this.panel = null;
    this.stack = [];
    this.mark();
  }
  close(): void {
    this.shut();
    this.poke();
  }
  private mark(): void {
    const p = this.panel;
    city.open = p?.k === "edificio" ? p.b : null;
    map.sel = p?.k === "sitio" || p?.k === "marcha" ? [p.q, p.r] : null;
  }
  building(b: BuildingId, more: { tab?: number; u?: TroopId; id?: KnowId } = {}): void {
    this.go("city");
    city.focus(b);
    this.open({ k: "edificio", b, ...more });
  }
  /** Tocar un edificio: si la guía lo señala, se abre justo en lo que toca hacer. */
  visit(b: BuildingId): void {
    const h = hint();
    const p = leads(h) && !h!.done && h!.b === b && h!.panel?.k === "edificio" ? h!.panel : null;
    this.building(b, p ? { ...(p.tab === undefined ? {} : { tab: p.tab }), ...(p.u ? { u: p.u } : {}), ...(p.id ? { id: p.id } : {}) } : {});
  }
  site(q: number, r: number): void {
    this.go("map");
    map.focus(q, r);
    this.open({ k: "sitio", q, r });
  }
  /** Va a la ciudad de alguien, por su número o por su nombre completo. */
  async meet(who: { uid?: string; name?: string }): Promise<void> {
    const { city: c } = await app.op("seek", who);
    if (!c) return;
    map.put(c);
    this.site(c.q, c.r);
  }
  prize(bag: Cost, it: Items = {}): void {
    const id = ++this.gid;
    this.gains = { id, bag, it };
    this.poke();
    setTimeout(() => {
      if (this.gains?.id !== id) return;
      this.gains = null;
      this.poke();
    }, 2600);
  }

  /* ------------------------------------------------------------------ batallas */

  private stageFight(cfg: BattleCfg, title: string, place: Place, ticket: Ticket | null, orders: Order[] | null): void {
    const scene = new BattleScene(cfg, place, orders);
    const from = this.scene === "map" ? "map" : "city";
    scene.onSound = (s, v) => snd.battle(s, v);
    this.shut();
    this.talk = false;
    const f: Fight = { scene, title, ticket, from, key: Math.random().toString(36).slice(2), wait: false, back: false, end: null };
    this.fight = f;
    this.scene = "battle";
    stage.set(scene);
    snd.music("batalla");
    scene.onAim = () => this.poke();
    if (ticket) scene.onStep = () => keep(f);
    scene.onEnd = () => {
      snd.music(null);
      setTimeout(() => void this.settle(), ticket ? 1500 : 900);
      this.poke();
    };
    this.poke();
  }
  start(t: Ticket): void {
    const had = t.begun === undefined ? null : kept(t.id);
    if (t.begun !== undefined && !had) return app.toast("Esa batalla ya se está peleando en otra pantalla. Síguela ahí o deja que peleen solos.", "bad");
    this.stageFight(t.cfg, t.title, placeOf(t), t, null);
    if (!had) return;
    const f = this.fight!;
    f.back = true;
    f.scene.resume(had.k, had.o);
    // ya había terminado y solo faltaba avisar
    if (f.scene.b.over) f.scene.ready = false;
  }
  /** «Comenzar»: la salida la da el servidor, y desde ahí la batalla ya no regresa al principio. */
  async begin(): Promise<void> {
    const f = this.fight;
    if (!f?.ticket || f.wait) return;
    if (!f.back) {
      const id = f.ticket.id;
      // se guarda antes de pedirla: si la respuesta se pierde y se recarga la página, todavía se puede dirigir
      const first = !kept(id);
      if (first) keep(f);
      f.wait = true;
      this.poke();
      const r = await app.op("go", { id, i: f.key });
      f.wait = false;
      if (this.fight !== f) return;
      if (r.err) {
        if (app.down) return this.poke();
        if (first) saved.set("pelea", "");
        return this.leaveFight();
      }
    }
    f.scene.ready = false;
    f.scene.b.auto = false;
    this.poke();
  }
  watch(cfg: BattleCfg, orders: Order[], title: string, place: Place): void {
    this.stageFight(cfg, title, place, null, orders);
  }
  /** Manda lo que se peleó y espera el resultado oficial. */
  async settle(): Promise<void> {
    const f = this.fight;
    if (!f || !f.ticket) return this.poke();
    f.end = "envio";
    this.poke();
    const r = await app.op("fight", { id: f.ticket.id, orders: f.scene.b.orders }, true);
    if (this.fight !== f) return;
    if (r.report) {
      saved.set("pelea", "");
      f.end = { win: !!r.win, report: r.report };
      snd.play(r.win ? "victoria" : "derrota");
    } else {
      f.end = "error";
      if (r.err) app.toast(r.err, "bad");
    }
    this.poke();
  }
  leaveFight(): void {
    const f = this.fight;
    this.fight = null;
    this.scene = f?.from ?? "city";
    stage.set(this.scene === "map" ? map : city);
    snd.music(this.scene === "map" ? "mapa" : "ciudad");
    map.stale();
    this.poke();
  }
}

const placeOf = (t: Ticket): Place => {
  if (t.k !== "marcha") return "puerta";
  const m = app.s?.marches.find((x) => x.id === t.id);
  return m ? placeAt(m.to[0], m.to[1]) : "campamento";
};
export function placeAt(q: number, r: number): Place {
  const s = app.s ? siteAt(app.s.world.seed, q, r) : null;
  return s?.k === "camp" ? "campamento" : s?.k === "nacar" || s?.k === "galeon" ? "garganta" : "cumbre";
}

/* ------------------------------------------------------------------------ guía */

export interface Hint { q: Quest; n: number; done: boolean; scene: "city" | "map" | ""; b?: BuildingId; /** Edificios que hay que subir antes. */ path?: BuildingId[]; btn: string; u?: TroopId; id?: KnowId; cell?: [number, number]; panel?: Panel; note?: string }
let hintAt = 0;
let hintNow: Hint | null = null;

/** Sitios al alcance, del más cercano al más lejano. */
export function near(ok: (s: Site) => boolean): Site[] {
  const s = app.s!;
  const c = s.city;
  let d = reachOf(c);
  for (const l of c.lit) d = Math.max(d, dist(s.me.q, s.me.r, l.q, l.r) + LIT_REACH);
  return sitesIn(s.world.seed, s.me.q, s.me.r, d)
    .filter((x) => ok(x) && inReach(c, s.me.q, s.me.r, x.q, x.r))
    .sort((a, b) => dist(s.me.q, s.me.r, a.q, a.r) - dist(s.me.q, s.me.r, b.q, b.r));
}
export const isDown = (s: Site): boolean => (map.sites.get(key(s.q, s.r))?.down ?? 0) > app.now();

/** El edificio que más conviene subir: el más atrasado que se pueda pagar. */
export function nextBuild(c: City): BuildingId | undefined {
  const ok = (b: BuildingId): number => Number(canPay(c.bag, buildCost(b, c.b[b] + 1)));
  return BUILDING_IDS.filter((b) => !buildBlock(c, b)).sort((a, b) => ok(b) - ok(a) || c.b[a] - c.b[b])[0];
}
function pathTo(c: City, b: BuildingId): BuildingId[] {
  const l: BuildingId[] = [];
  for (let x = buildBefore(c, b); x && !l.includes(x); x = buildBefore(c, x)) l.push(x);
  return l;
}
function find(c: City, q: Quest): Omit<Hint, "q" | "n" | "done"> {
  const [k, x = ""] = q.go.split(":") as [string, string?];
  const s = app.s!;
  switch (k) {
    case "nido": {
      const g = q.goal;
      return { scene: "city", b: "nido", btn: g.k === "hatch" ? "despertar" : g.k === "line" ? "linaje" : "comer", panel: { k: "edificio", b: "nido", tab: 0 } };
    }
    case "b": {
      const b = x as BuildingId;
      const on = c.builds.some((j) => j.b === b);
      return { scene: "city", b, path: pathTo(c, b), btn: on ? "terminar" : "construir", panel: { k: "edificio", b, tab: c.b[b] ? 1 : 0 } };
    }
    case "tropa": {
      const g = q.goal;
      const on = c.train.some((j) => j.u === x && g.k === "have" && (c.troops[j.u] ?? 0) + j.n - j.got >= g.n);
      return { scene: "city", b: "cuartel", path: c.b.cuartel < TROOPS[x as TroopId].cuartel ? ["cuartel", ...pathTo(c, "cuartel")] : [], btn: on ? "terminar" : "entrenar", u: x as TroopId, panel: { k: "edificio", b: "cuartel", tab: 0, u: x as TroopId } };
    }
    case "know": {
      const on = c.study?.id === x;
      return { scene: "city", b: "academia", btn: on ? "terminar" : "investigar", id: x as KnowId, panel: { k: "edificio", b: "academia", tab: 0, id: x as KnowId } };
    }
    case "puerta":
      return { scene: "", btn: "puerta", panel: { k: "puerta" } };
    case "marea":
      return { scene: "", btn: "marea", panel: { k: "marea" } };
    case "cordada":
      return { scene: "", btn: "cordada", panel: { k: "cordada" } };
    case "nacar":
      return { scene: "map", btn: "atacar", cell: [0, 0], panel: { k: "nacar" } };
    case "timon":
      return { scene: "", btn: "timon", panel: { k: "timon", tab: 0 } };
    case "cofre":
      return { scene: "", btn: "cofre", panel: { k: "timon", tab: 1 } };
    case "vela": {
      // junto a lo que esté en marcha; si no hay nada, primero hay que poner algo a trabajar
      const j = [...c.builds].sort((x, y) => y.t1 - x.t1)[0];
      if (j) return { scene: "city", b: j.b, btn: "vela", panel: { k: "edificio", b: j.b, tab: 1 } };
      if (c.study) return { scene: "city", b: "academia", btn: "vela", panel: { k: "edificio", b: "academia", tab: 0 } };
      if (c.train.length) return { scene: "city", b: "cuartel", btn: "vela", panel: { k: "edificio", b: "cuartel", tab: 0 } };
      const b = nextBuild(c);
      return { scene: "city", btn: "construir", note: "Pon algo en obra y enciende la vela a su lado.", ...(b ? { b, panel: { k: "edificio", b, tab: 1 } as Panel } : {}) };
    }
    case "scout": {
      const v = [...map.cities.values()].filter((y) => y.uid !== s.me.uid).sort((a, b) => dist(s.me.q, s.me.r, a.q, a.r) - dist(s.me.q, s.me.r, b.q, b.r))[0];
      return { scene: "map", btn: "halcon", ...(v ? { cell: [v.q, v.r] as [number, number], panel: { k: "sitio", q: v.q, r: v.r } as Panel } : { note: "Toca cualquier ciudad vecina en el mapa." }) };
    }
    default: {
      const l = Number(x) || 1;
      const t = k === "camp"
        ? near((y) => y.k === "camp" && y.l === l && !isDown(y))[0] ?? near((y) => y.k === "camp" && y.l > l && !isDown(y))[0]
        : k === "beacon"
          ? near((y) => y.k === "fogaril" && !map.sites.get(key(y.q, y.r))?.own)[0]
          : k === "ruin"
            ? near((y) => y.k === "ruina" && !c.ruins.includes(key(y.q, y.r)))[0]
            : near((y) => y.k === "senorio" && !isDown(y))[0];
      if (!t) return { scene: "map", btn: "atacar", note: "Todavía no lo alcanza tu luz. Haz crecer a tu dragona o enciende un fogaril más cerca." };
      return { scene: "map", btn: "atacar", cell: [t.q, t.r], panel: { k: "sitio", q: t.q, r: t.r } };
    }
  }
}
/** Qué toca hacer ahora y dónde. */
export function hint(): Hint | null {
  const s = app.s;
  if (!s) return null;
  const t = performance.now();
  if (hintAt && t - hintAt < 400) return hintNow;
  hintAt = t;
  const c = s.city;
  const q = QUESTS[c.quest];
  hintNow = q ? { q, n: c.quest, done: questDone(c, q), ...find(c, q) } : null;
  return hintNow;
}
/** La guía lleva de la mano en los primeros encargos; después solo si se le pide. */
export const leads = (h: Hint | null): boolean => !!h && (h.n < 10 || nav.guided === h.q.id);
export function follow(): void {
  const h = hint();
  if (!h) return;
  nav.guided = h.q.id;
  nav.talk = false;
  if (h.note) app.toast(h.note);
  if (h.scene) nav.go(h.scene);
  if (h.b) city.focus(h.b);
  if (h.cell) map.focus(...h.cell);
  // las primeras veces se enseña a tocar el edificio; después se abre directo
  if (h.panel && !(h.b && h.n > 0 && h.n < 5 && h.scene === "city")) nav.open(h.panel);
  else nav.close();
}
export const nav = new Nav();
// cualquier cambio de la partida puede cumplir el encargo: la guía se vuelve a calcular
app.sub(() => void (hintAt = 0));
