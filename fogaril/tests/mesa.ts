import { afterAll, afterEach, beforeEach, expect } from "vitest";
import { Battle, type Order } from "../src/core/battle.ts";
import { dist } from "../src/core/hex.ts";
import type { MapView, Report, State, Ticket } from "../src/core/net.ts";
import type { City, CityCmd } from "../src/core/types.ts";
import { sitesIn } from "../src/core/world.ts";
import { handle, type Env } from "../src/server/api.ts";
import type { CityDoc } from "../src/server/game.ts";
import { PgStore } from "../src/server/pg.ts";
import { MemStore, type Store } from "../src/server/store.ts";
import { cuentas } from "../tools/cuentas.ts";

/* Lo que comparten las pruebas del servidor: un mundo limpio en cada una, un reloj que se adelanta a mano y gente que juega. */

/* Con DATABASE_URL las mismas pruebas corren sobre Postgres de verdad (una base solo para pruebas: se vacía en cada una). */
export const PG = process.env.DATABASE_URL ?? "";
export const sql = PG ? (await import("postgres")).default(PG, { max: 6, prepare: false, onnotice: () => undefined }) : null;
if (PG && !/prueba/.test(PG)) throw new Error("La base de pruebas debe llevar «prueba» en el nombre, para no vaciar una de verdad.");

const START = 1_800_000_000_000;
export const mesa = { now: START, store: null as unknown as Store, env: null as unknown as Env };
export type R = { err?: string; auth?: boolean; state: State; k: string; map: MapView; ticket: Ticket; reports: Report[]; chat: { text: string; uid: string }[]; [x: string]: unknown };
export type Fought = R & { win: boolean; report: Report };
let ip = 0;
export const call = async (b: object): Promise<R> => (await handle(mesa.env, b, `10.0.0.${ip++}`)) as R;

/** Órdenes de alguien que sí está mirando: un aliento cada dos segundos. */
export const play = (t: Ticket): Order[] => {
  const b = new Battle(t.cfg, false);
  while (!b.over) {
    if (b.k % 20 === 5) b.order("aliento", 0, 6, 1, 0);
    b.step();
  }
  return b.orders;
};

export class Player {
  k = "";
  s!: State;
  msg = "";
  async join(con?: string): Promise<this> {
    const r = await call({ op: "guest", con });
    expect(r.err).toBeUndefined();
    this.msg = (r.msg as string) ?? "";
    this.k = r.k;
    this.s = r.state;
    return this;
  }
  async do(op: string, b: object = {}): Promise<R> {
    const r = await call({ op, k: this.k, ...b });
    if (r.state) this.s = r.state;
    return r;
  }
  cmd(...l: CityCmd[]): Promise<R> {
    return this.do("cmd", { l });
  }
  /** Atajo de prueba: toca la ciudad guardada. */
  async cheat(fn: (c: City, d: CityDoc) => void): Promise<void> {
    await patch<CityDoc>("cty", this.s.me.uid, (d) => fn(d.c, d));
    await this.do("sync");
  }
  near(k: string, l?: number): { q: number; r: number; l: number } {
    const x = sitesIn(this.s.world.seed, this.s.me.q, this.s.me.r, 6).filter((y) => y.k === k && (l === undefined || y.l === l)).sort((a, b) => dist(this.s.me.q, this.s.me.r, a.q, a.r) - dist(this.s.me.q, this.s.me.r, b.q, b.r))[0];
    expect(x).toBeDefined();
    return { q: x!.q, r: x!.r, l: x!.l };
  }
  async last(): Promise<Report> {
    return (await this.do("reports")).reports[0]!;
  }
  /** Dirige como se dirige de verdad: avisa que empieza, deja pasar lo que dura la pelea y manda sus órdenes. */
  async direct(t: Ticket, orders = play(t)): Promise<Fought> {
    expect((await this.do("go", { id: t.id, i: "pantalla" })).err).toBeUndefined();
    mesa.now += new Battle(t.cfg, false).run(orders).k * 50;
    return (await this.do("fight", { id: t.id, orders })) as Fought;
  }
}
/** Atajo de prueba: toca un documento cualquiera de la base. */
export const patch = <T,>(k: string, id: string, fn: (d: T) => void): Promise<void> => mesa.store.tx("trampa", async (t) => {
  const r = (await t.get<T>(k, id))!;
  fn(r.d);
  await t.put(k, r);
});
/** Todo lo que hay guardado, de corrido. */
export const dump = async (): Promise<string> => (mesa.store instanceof MemStore ? mesa.store.dump() : JSON.stringify(await sql!`select * from fogaril.docs`));

beforeEach(async () => {
  mesa.now = START;
  if (sql) await sql`truncate fogaril.docs`;
  mesa.store = sql ? new PgStore(sql) : new MemStore();
  mesa.env = { store: mesa.store, now: () => mesa.now };
});
// después de cada prueba, el mundo entero tiene que cuadrar
afterEach(async () => {
  for (const w of await mesa.store.tx("cuentas", (t) => t.find("wld", {}))) expect((await cuentas(mesa.store, w.id)).mal).toEqual([]);
});
afterAll(async () => void (await sql?.end()));
