/** Estado del juego en el navegador: habla con el servidor, adelanta lo que se puede y se corrige con la respuesta. */
import type { Order } from "../core/battle.ts";
import { advance, applyCity } from "../core/city.ts";
import type { Prize } from "../core/premios.ts";
import type { CityView, CorRow, CorView, MapView, Msg, RankRow, Report, State, Ticket } from "../core/net.ts";
import { GameError, type BuildingId, type City, type CityCmd, type CityEvent, type KnowId } from "../core/types.ts";

type Reply = {
  err?: string; auth?: boolean; state?: State; k?: string; ev?: CityEvent[]; map?: MapView; ticket?: Ticket; report?: Report; win?: boolean; reports?: Report[];
  chat?: Msg[]; rank?: RankRow[]; cors?: CorRow[]; cor?: CorView | null; msg?: string; helped?: number; code?: string; bye?: boolean; march?: string; cfg?: Ticket["cfg"]; orders?: Order[]; city?: CityView; spin?: { i: number; got: Prize; again: boolean }; got?: Prize[]; v?: string;
};
type Send = (b: Record<string, unknown>) => Promise<Reply>;

const API = (import.meta.env.VITE_API as string | undefined) ?? "/api";
/** Huella de las reglas con que se construyó esta página (tools/huellas.ts). */
declare const __REGLAS__: string;
const RULES = typeof __REGLAS__ === "string" ? __REGLAS__ : "";
export const saved = {
  get(k: string): string {
    try {
      return localStorage.getItem(`fogaril.${k}`) ?? "";
    } catch {
      return "";
    }
  },
  set(k: string, v: string): void {
    try {
      if (v) localStorage.setItem(`fogaril.${k}`, v);
      else localStorage.removeItem(`fogaril.${k}`);
    } catch {
      /* sin almacenamiento: la partida dura lo que la pestaña */
    }
  },
};

const remote: Send = async (b) => {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 15_000);
  try {
    const r = await fetch(API, { method: "POST", body: JSON.stringify(b), signal: c.signal });
    if (!r.ok && r.status >= 500) throw new Error(String(r.status));
    const x = (await r.json()) as Reply;
    if (x.v && RULES && x.v !== RULES) app.outdated(x.v);
    return x;
  } finally {
    clearTimeout(t);
  }
};
async function openLocal(): Promise<Send> {
  const [{ handle }, { MemStore }] = await Promise.all([import("../server/api.ts"), import("../server/store.ts")]);
  const store = new MemStore();
  const old = saved.get("practica");
  if (old) {
    try {
      store.load(old);
    } catch {
      saved.set("practica", "");
    }
  }
  let t = 0;
  store.onSave = () => {
    clearTimeout(t);
    t = window.setTimeout(() => saved.set("practica", store.dump()), 800);
  };
  addEventListener("pagehide", () => saved.set("practica", store.dump()));
  return async (b) => (await handle({ store, local: true }, b)) as Reply;
}

/** Sin tocar nada este rato, se da por hecho que nadie está mirando. */
const IDLE = 90_000;
export type Toast = { id: number; text: string; kind: "ok" | "bad" | "gold" };

class App {
  s: State | null = null;
  local = false;
  /** La red no responde. */
  down = false;
  toasts: Toast[] = [];
  /** El servidor ya juega con otras reglas: hay que recargar. Trae la huella nueva. */
  old = "";
  private told = new Set<string>();
  private send: Send = remote;
  private k = "";
  private off = 0;
  private subs = new Set<() => void>();
  private queue: CityCmd[] = [];
  private sending: Promise<void> | null = null;
  private timer = 0;
  private touched = Date.now();
  private tid = 0;
  onEvents: ((e: CityEvent[]) => void) | null = null;
  onAuth: (() => void) | null = null;
  onNews: ((n: NonNullable<State["news"]>) => void) | null = null;
  /** Lo que ya se anunció: niveles que no bajan nunca y el último informe. */
  private known: { uid: string; b: City["b"]; know: City["know"]; lvl: number; news: string } | null = null;

  now(): number {
    return Date.now() + this.off;
  }
  sub(fn: () => void): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
  poke(): void {
    for (const f of [...this.subs]) f();
  }
  toast(text: string, kind: Toast["kind"] = "ok"): void {
    const id = ++this.tid;
    this.toasts = [...this.toasts.filter((t) => t.text !== text).slice(-2), { id, text, kind }];
    this.poke();
    setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.poke();
    }, kind === "bad" ? 4200 : 3200);
  }

  /** Salió una versión nueva mientras esta página estaba abierta. Si ya se recargó por ella y sigue distinta, no se insiste. */
  outdated(v: string): void {
    if (this.old || saved.get("version") === v) return;
    this.old = v;
    this.poke();
  }
  reload(): void {
    saved.set("version", this.old);
    location.reload();
  }
  /** Si algo truena aquí, el servidor se entera de qué y dónde, nunca de a quién. Como mucho tres cosas por visita. */
  oops(e: unknown, text = ""): void {
    const x = e as { message?: string; stack?: string } | null;
    const m = String(x?.message ?? text ?? "").slice(0, 300);
    if (!m || this.local || API === "local" || this.told.size >= 3 || this.told.has(m) || /ResizeObserver|Script error/.test(m)) return;
    this.told.add(m);
    const at = (x?.stack ?? "").split("\n").filter((l) => /:\d+:\d+/.test(l)).slice(0, 4).map((l) => l.trim().replace(/https?:\/\/[^/]+\//, "")).join(" | ");
    void remote({ op: "fallo", m, at, v: RULES, ua: navigator.userAgent }).catch(() => undefined);
  }

  /** Hay servidor en línea. */
  async online(): Promise<boolean> {
    if (API === "local") return false;
    try {
      return !!((await remote({ op: "ping" })) as { ok?: boolean }).ok;
    } catch {
      return false;
    }
  }
  /** El enlace de quien te invitó («mundo.persona»), guardado hasta que entres. */
  get con(): string {
    return saved.get("con");
  }
  /** Se lee una vez y se quita de la dirección, para que no viaje si se comparte la página. */
  readLink(): void {
    const c = new URLSearchParams(location.search).get("con") ?? "";
    if (!c) return;
    if (/^m\d+\.[a-z0-9]{8,40}$/.test(c)) saved.set("con", c);
    history.replaceState(null, "", location.pathname + location.hash);
  }
  /** El enlace para que alguien llegue a este mismo mundo. */
  link(): string {
    return this.s ? `${location.origin}${location.pathname}?con=${this.s.world.id}.${this.s.me.uid}` : "";
  }
  async resume(): Promise<boolean> {
    const k = saved.get("llave");
    if (k) {
      this.k = k;
      this.send = remote;
      const r = await this.raw({ op: "sync" }).catch(() => null);
      if (r?.state) return this.start(r.state);
      if (r?.auth) saved.set("llave", "");
      if (!r) return false;
    }
    const p = saved.get("llave-practica");
    if (p) {
      try {
        this.send = await openLocal();
      } catch {
        // el trozo de la práctica no bajó: se queda guardada y se intenta en la siguiente visita
        return false;
      }
      this.local = true;
      this.k = p;
      const r = await this.raw({ op: "sync" }).catch(() => null);
      if (r?.state) return this.start(r.state);
      saved.set("llave-practica", "");
      this.local = false;
    }
    return false;
  }
  async guest(local: boolean, wish: { name?: string; face?: number } = {}): Promise<string> {
    this.local = local;
    try {
      this.send = local ? await openLocal() : remote;
    } catch {
      return "No se pudo abrir la práctica. Recarga la página.";
    }
    try {
      const r = await this.send({ op: "guest", ...wish, ...(local ? {} : { con: this.con }) });
      if (!r.k || !r.state) return r.err ?? "No se pudo crear la partida.";
      this.k = r.k;
      saved.set(local ? "llave-practica" : "llave", r.k);
      if (!local) saved.set("con", "");
      this.start(r.state);
      if (r.msg) this.toast(r.msg);
      return "";
    } catch {
      return "No hay conexión con el servidor. Revisa tu internet.";
    }
  }
  async login(name: string, pass: string, code = ""): Promise<string> {
    this.local = false;
    this.send = remote;
    try {
      const r = await remote(code ? { op: "rescue", name, pass, code } : { op: "login", name, pass });
      if (!r.k) return r.err ?? "No se pudo entrar.";
      this.k = r.k;
      saved.set("llave", r.k);
      const s = await this.raw({ op: "sync" });
      if (!s.state) return s.err ?? "No se pudo entrar.";
      this.start(s.state);
      return "";
    } catch {
      return "No hay conexión con el servidor. Revisa tu internet.";
    }
  }
  private start(s: State): boolean {
    this.take(s);
    // quien ya tiene ciudad no se muda por abrir un enlace
    if (!this.local && this.con) {
      if (!this.con.startsWith(`${s.world.id}.`)) this.toast("Ese enlace es de otro mundo. Tu ciudad sigue en este.");
      saved.set("con", "");
    }
    this.plan();
    return true;
  }
  leave(): void {
    clearTimeout(this.timer);
    saved.set(this.local ? "llave-practica" : "llave", "");
    if (this.local) saved.set("practica", "");
    this.s = null;
    this.known = null;
    this.k = "";
    this.queue = [];
    this.poke();
  }

  private raw(b: Record<string, unknown>): Promise<Reply> {
    return this.send({ ...b, k: this.k });
  }
  private take(s: State): void {
    this.off = s.now - Date.now();
    this.down = false;
    this.s = s;
    // lo que aún no se manda se vuelve a aplicar encima
    for (const c of this.queue) {
      try {
        applyCity(s.city, c, this.now());
      } catch {
        /* el servidor decidirá */
      }
    }
    this.announce();
    this.poke();
  }
  /** Avisa de lo que terminó, sin importar si lo vio primero el navegador o el servidor. */
  private announce(more: CityEvent[] = []): void {
    const s = this.s;
    if (!s) return;
    const c = s.city;
    const w = this.known;
    const lvl = c.dragon.born ? c.dragon.lvl : 0;
    if (!w || w.uid !== s.me.uid) {
      this.known = { uid: s.me.uid, b: { ...c.b }, know: { ...c.know }, lvl, news: s.news?.id ?? "" };
      return;
    }
    const ev: CityEvent[] = more.filter((e) => e.k === "trained" || e.k === "healed" || e.k === "got" || e.k === "items");
    for (const k in c.b) {
      const b = k as BuildingId;
      if (c.b[b] <= w.b[b]) continue;
      w.b[b] = c.b[b];
      ev.push({ k: "built", b, l: c.b[b] });
    }
    for (const k in c.know) {
      const id = k as KnowId;
      if ((c.know[id] ?? 0) <= (w.know[id] ?? 0)) continue;
      w.know[id] = c.know[id]!;
      ev.push({ k: "studied", id, l: c.know[id]! });
    }
    if (lvl > w.lvl) {
      w.lvl = lvl;
      ev.push({ k: "dragonUp", l: lvl });
    }
    if (ev.length) this.onEvents?.(ev);
    if (s.news && s.news.id !== w.news) {
      w.news = s.news.id;
      this.onNews?.(s.news);
    }
  }
  /** Cualquier orden que no sea de la ciudad. Avisa sola de los errores. */
  async op(op: string, b: Record<string, unknown> = {}, quiet = false): Promise<Reply> {
    await this.sending;
    try {
      const r = await this.raw({ ...b, op });
      if (r.auth) {
        this.leave();
        this.onAuth?.();
      }
      if (r.state) this.take(r.state);
      if (r.err && !quiet) this.toast(r.err, "bad");
      this.plan();
      return r;
    } catch {
      this.down = true;
      if (!quiet) this.toast("Se perdió la conexión. Reintentando…", "bad");
      this.poke();
      this.plan();
      return { err: "sin conexión" };
    }
  }
  /** Orden de ciudad: se ve al instante y luego la confirma el servidor. */
  do(cmd: CityCmd): boolean {
    if (!this.s) return false;
    try {
      const c = structuredClone(this.s.city);
      const ev = applyCity(c, cmd, this.now());
      this.s.city = c;
      this.queue.push(cmd);
      this.announce(ev);
      this.poke();
      void this.flush();
      return true;
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      this.toast(e.message, "bad");
      return false;
    }
  }
  private flush(): Promise<void> {
    this.sending ??= (async () => {
      let tries = 0;
      // cada tanda lleva su número y no cambia mientras se insiste: si solo se perdió la respuesta, el servidor no la repite
      let lot: { l: CityCmd[]; i: string } | null = null;
      while (this.queue.length && this.s) {
        lot ??= { l: this.queue.slice(0, 12), i: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` };
        try {
          const r = await this.raw({ op: "cmd", ...lot });
          this.queue.splice(0, lot.l.length);
          lot = null;
          if (r.auth) {
            this.leave();
            this.onAuth?.();
            break;
          }
          if (r.err) {
            this.queue = [];
            this.toast(r.err, "bad");
          }
          if (r.state) this.take(r.state);
          tries = 0;
        } catch {
          this.down = true;
          this.poke();
          await new Promise((f) => setTimeout(f, Math.min(15_000, 1000 * 2 ** tries++)));
        }
      }
      this.sending = null;
      this.plan();
    })();
    return this.sending;
  }
  /** Avanza el reloj local de la ciudad. */
  tick(): void {
    if (!this.s) return;
    this.announce(advance(this.s.city, this.now()));
  }
  city(): City {
    return this.s!.city;
  }

  /** Nadie ha tocado nada en un rato, o la pestaña está detrás de otra. */
  idle(): boolean {
    return document.hidden || Date.now() - this.touched > IDLE;
  }
  /** Alguien tocó la pantalla. Si llevaba rato quieta, se pone al día de inmediato. */
  stir(): void {
    const idle = Date.now() - this.touched > IDLE;
    this.touched = Date.now();
    if (idle) this.wake();
  }
  /** Próxima puesta al día: cuando algo llegue, o cada tanto. Con la pestaña abierta y nadie jugando se pregunta menos: ahorra batería y servidor. */
  private plan(): void {
    clearTimeout(this.timer);
    if (!this.s) return;
    const n = this.now();
    let next = this.down ? 6000 : document.hidden ? 180_000 : this.local ? 20_000 : this.idle() ? 45_000 : this.s.incoming.length || this.s.ticket ? 15_000 : 25_000;
    for (const m of this.s.marches) if (m.t1 > n) next = Math.min(next, m.t1 - n + 350);
    for (const m of this.s.incoming) if (m.t1 > n) next = Math.min(next, m.t1 - n + 350);
    this.timer = window.setTimeout(() => void this.op("sync", {}, true), Math.max(400, next));
  }
  wake(): void {
    if (this.s) void this.op("sync", {}, true);
  }
}
export const app = new App();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) app.wake();
});
for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => app.stir(), true);
