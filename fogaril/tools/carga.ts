/**
 * Prueba de carga: cientos de personas simuladas en el mismo servidor, todas a la vez.
 *
 *   node tools/carga.ts                                    100 personas, 40 segundos, en memoria
 *   node tools/carga.ts --gente 200 --espera 500           200 personas, cada una pide algo cada medio segundo
 *   DATABASE_URL=postgres://…/prueba node tools/carga.ts   sobre Postgres (la base debe llevar «prueba» en el nombre: se vacía)
 *
 * Cada quien construye, entrena, estudia, ataca campamentos y ciudades, enciende fogariles, charla y sube a Cordadas.
 * El reloj del juego corre más rápido (--prisa, 240 por omisión) para que las marchas lleguen durante la prueba.
 * Al final el reloj salta un día, todos vuelven y se hacen las cuentas (tools/cuentas.ts): nada puede faltar ni sobrar.
 */
import { fork } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { forecast } from "../src/core/battle.ts";
import { buildBlock, know, nextLevel, power, roomMax, roomUsed, studyBlock, trainBlock } from "../src/core/city.ts";
import { armyCount, BUILDING_IDS, buildCost, canPay, crewsAt, HOUR, KNOW_IDS, knowCost, marchMax, TROOPS } from "../src/core/data.ts";
import { dist } from "../src/core/hex.ts";
import type { MapView, State } from "../src/core/net.ts";
import { QUESTS, questDone } from "../src/core/quests.ts";
import type { Army, BuildingId, CityCmd, TroopId } from "../src/core/types.ts";
import { canFly, mySide, siteCfg } from "../src/core/war.ts";
import { inReach, reachOf, sitesIn, type Site } from "../src/core/world.ts";
import { httpHandler } from "../src/server/api.ts";
import { PgStore } from "../src/server/pg.ts";
import { MemStore, type Store } from "../src/server/store.ts";
import { cuentas } from "./cuentas.ts";

const A = process.argv.slice(2);
const opt = (k: string, d: number): number => {
  const i = A.indexOf(`--${k}`);
  return i < 0 ? d : Number(A[i + 1]);
};
const GENTE = opt("gente", 100);
const SECS = opt("segundos", 40);
const WAIT = opt("espera", 1000);
const PRISA = opt("prisa", 240);

/* ------------------------------------------------------------------ el servidor, en su propio proceso */

if (process.env.CARGA_SERVIDOR) {
  const url = process.env.DATABASE_URL;
  let store: Store = new MemStore();
  let asked = 0;
  if (url) {
    if (!/prueba/.test(url)) throw new Error("La base debe llevar «prueba» en el nombre: esta prueba la vacía.");
    const sql = (await import("postgres")).default(url, { max: Number(process.env.DB_POOL ?? 10), prepare: false, onnotice: () => undefined, debug: () => void asked++ });
    await sql`truncate fogaril.docs`;
    store = new PgStore(sql);
  }
  const born = Date.now();
  let jump = 0;
  const now = (): number => born + Math.round((Date.now() - born) * PRISA) + jump;
  const api = httpHandler({ store, now });
  const srv = createServer((req, res) => {
    void (async () => {
      const parts: Buffer[] = [];
      for await (const c of req) parts.push(c as Buffer);
      const r = await api(new Request("http://x/api", { method: "POST", body: Buffer.concat(parts) }), String(req.headers["x-forwarded-for"] ?? ""));
      res.writeHead(r.status, { "content-type": "application/json" });
      res.end(Buffer.from(await r.arrayBuffer()));
    })();
  });
  srv.listen(0, "127.0.0.1", () => process.send!({ port: (srv.address() as { port: number }).port }));
  process.on("message", (m: { salta?: number; cuentas?: boolean }) => {
    void (async () => {
      if (m.salta) return process.send!({ ok: (jump += m.salta) });
      const cpu = process.cpuUsage();
      const mundos: Awaited<ReturnType<typeof cuentas>>[] = [];
      for (const w of await store.tx("cuentas", (t) => t.find("wld", { limit: 50 }))) mundos.push(await cuentas(store, w.id));
      process.send!({ mundos, cpu: (cpu.user + cpu.system) / 1e6, asked, mem: process.memoryUsage().rss / 1e6 });
    })();
  });
} else {
  /* ---------------------------------------------------------------- la gente */

  const env = { ...process.env, CARGA_SERVIDOR: "1" };
  const kid = fork(fileURLToPath(import.meta.url), ["--prisa", String(PRISA)], { env });
  const ask = <T>(m?: object): Promise<T> => new Promise((ok) => {
    kid.once("message", (x) => ok(x as T));
    if (m) kid.send(m);
  });
  const { port } = await ask<{ port: number }>();
  const times: Record<string, number[]> = {};
  const errs = new Map<string, number>();
  const any = <T>(l: readonly T[]): T | undefined => l[Math.floor(Math.random() * l.length)];
  let n = 0;

  class Persona {
    k = "";
    s!: State;
    ip = `10.${n >> 8}.${n++ & 255}.1`;
    async pide(op: string, b: object = {}): Promise<Record<string, unknown> & { err?: string; map?: MapView; ticket?: { id: string } }> {
      const t0 = performance.now();
      const r = await fetch(`http://127.0.0.1:${port}/api`, { method: "POST", headers: { "x-forwarded-for": this.ip }, body: JSON.stringify({ op, ...(this.k ? { k: this.k } : {}), ...b }) });
      const j = (await r.json()) as Record<string, unknown> & { err?: string; state?: State; k?: string };
      (times[op] ??= []).push(performance.now() - t0);
      if (j.state) this.s = j.state;
      if (j.err) errs.set(`${op}: ${j.err}`, (errs.get(`${op}: ${j.err}`) ?? 0) + 1);
      return j;
    }
    /** Lo que haría alguien que sabe jugar: cobra, construye, estudia, entrena. */
    ordenes(): CityCmd[] {
      const c = this.s.city;
      const l: CityCmd[] = [];
      if (!c.dragon.born) return [{ t: "hatch", name: "Ascua" }];
      const q = QUESTS[c.quest];
      if (q && questDone(c, q)) l.push({ t: "quest" });
      if (c.dragon.lvl >= 5 && !c.dragon.line) l.push({ t: "line", id: any(["brasa", "basalto", "tormenta"] as const)! });
      if (c.builds.length < crewsAt(c.b.fortaleza)) {
        const o: BuildingId[] = [...(q?.goal.k === "b" ? [q.goal.b] : []), "fortaleza", ...[...BUILDING_IDS].sort((a, b) => c.b[a] - c.b[b])];
        const b = o.find((x) => !buildBlock(c, x) && canPay(c.bag, buildCost(x, nextLevel(c, x))));
        if (b) l.push({ t: "build", b });
      }
      if (!c.study) {
        const id = KNOW_IDS.find((x) => !studyBlock(c, x) && canPay(c.bag, knowCost(x, know(c, x) + 1)));
        if (id) l.push({ t: "study", id });
      }
      const free = roomMax(c) - roomUsed(c);
      const u: TroopId = trainBlock(c, "arquero") ? "recluta" : any(["arquero", "arquero", "arquero", "porteador", "recluta"] as const)!;
      let k = Math.floor(free / 2 / TROOPS[u].room);
      while (k > 0 && !canPay(c.bag, Object.fromEntries(Object.entries(TROOPS[u].cost).map(([r, x]) => [r, x! * k])))) k = Math.floor(k * 0.6);
      if (k > 0 && c.train.length < 2 && !trainBlock(c, u)) l.push({ t: "train", u, n: k });
      if (Object.keys(c.hurt).length && !c.heal) l.push({ t: "heal" });
      return l;
    }
    async ataca(): Promise<unknown> {
      const { city: c, me, world } = this.s;
      if (this.s.marches.filter((m) => m.kind !== "halcon").length >= marchMax(c.b.fortaleza)) return this.pide("sync");
      const fly = canFly(c);
      const a: Army = {};
      for (const u of ["arquero", "recluta", "alabardero"] as const) if (c.troops[u]) a[u] = Math.max(1, Math.floor(c.troops[u]! * (0.4 + Math.random() * 0.6)));
      if (!armyCount(a)) return this.pide("sync");
      const go = (x: { q: number; r: number }, extra: object = {}): Promise<unknown> => this.pide("send", { q: x.q, r: x.r, army: a, dragon: fly, form: any(["muro", "cuna", "abanico"]), ...extra });
      if (Math.random() < 0.3) {
        const m = (await this.pide("map", { q: me.q, r: me.r, d: 14 })).map;
        const foe = any((m?.cities ?? []).filter((x) => x.uid !== me.uid && !x.shield && dist(x.q, x.r, me.q, me.r) <= reachOf(c) + 10 && (x.bot || x.pow > power(c) * 0.36) && (!x.cid || x.cid !== this.s.cor?.id)));
        if (foe) return go(foe);
      }
      const best = sitesIn(world.seed, me.q, me.r, 10).filter((s: Site) => (s.k === "camp" || s.k === "fogaril" || s.k === "ruina") && inReach(c, me.q, me.r, s.q, s.r));
      for (let i = 0; i < 5; i++) {
        const s = any(best);
        if (!s) break;
        if (s.k === "ruina" ? !c.ruins.includes(`${s.q},${s.r}`) : forecast(siteCfg(world.seed, mySide(c, a, "abanico", fly), s)).win) return go(s, { stay: Math.random() < 0.3 });
      }
      return this.pide("sync");
    }
    async cordada(): Promise<unknown> {
      const x = this.s.cor;
      if (!x) {
        const l = ((await this.pide("cors")) as { cors?: { id: string; open: boolean; n: number }[] }).cors ?? [];
        const to = any(l.filter((y) => y.open && y.n < 28));
        if (to && Math.random() < 0.8) return this.pide("corJoin", { id: to.id });
        return canPay(this.s.city.bag, { com: 5000, mad: 5000 }) ? this.pide("corNew", { name: `Cuerda ${Math.floor(Math.random() * 1e6)}`, tag: `C${Math.floor(Math.random() * 999)}` }).then(() => this.pide("corEdit", { desc: "Subimos", open: true })) : null;
      }
      if (Math.random() < 0.04) return this.pide("corLeave");
      const j = this.s.city.builds[0];
      if (x.asks) return this.pide("corHelp");
      return j ? this.pide("corAsk", { b: j.b }) : this.pide("cor");
    }
    boleto(): State["ticket"] {
      return this.s.ticket;
    }
    async casa(): Promise<unknown> {
      const c = this.s.city;
      if (this.s.ticket) return this.pide("fight", { id: this.s.ticket.id });
      if (!c.c.gate && (c.troops.recluta ?? 0) >= 10) await this.pide("home", { w: "puerta" });
      else if (c.b.fortaleza >= 4 && c.tide.next <= this.s.now && armyCount(c.troops)) await this.pide("home", { w: "marea", form: "muro", dragon: canFly(c) });
      const T = this.boleto();
      return T ? this.pide("fight", { id: T.id }) : null;
    }
    async turno(): Promise<unknown> {
      const l = this.ordenes();
      if (l.length) await this.pide("cmd", { l });
      const p = Math.random();
      if (p < 0.34) return this.ataca();
      if (p < 0.4) return this.casa();
      if (p < 0.46) return this.pide("map", { q: this.s.me.q, r: this.s.me.r, d: 12 });
      if (p < 0.5) return this.pide("say", { ch: this.s.cor && p < 0.48 ? "c" : "w", text: `Hola ${Math.floor(Math.random() * 1e6)}` });
      if (p < 0.53) return this.pide("chat", { ch: "w" });
      if (p < 0.58) return this.cordada();
      if (p < 0.61) return this.pide("reports");
      if (p < 0.63) return this.pide("rank");
      if (p < 0.65 && this.s.marches[0]?.st === "go") return this.pide("recall", { id: this.s.marches[0].id });
      return this.pide("sync");
    }
  }

  const gente = Array.from({ length: GENTE }, () => new Persona());
  const t0 = Date.now();
  for (let i = 0; i < gente.length; i += 20) {
    await Promise.all(gente.slice(i, i + 20).map(async (p) => {
      const r = await p.pide("guest");
      p.k = String(r.k);
    }));
  }
  const born = (Date.now() - t0) / 1000;
  const end = Date.now() + SECS * 1000;
  await Promise.all(gente.map(async (p) => {
    await new Promise((f) => setTimeout(f, Math.random() * WAIT));
    while (Date.now() < end) {
      const t = Date.now();
      await p.turno();
      const rest = WAIT * (0.6 + Math.random() * 0.8) - (Date.now() - t);
      if (rest > 0) await new Promise((f) => setTimeout(f, rest));
    }
  }));
  const total = Object.values(times).reduce((s, l) => s + l.length, 0);
  const during = { ...times };
  const live = structuredClone(during);
  // todos vuelven a casa y se hacen las cuentas
  type Cuenta = { mundos: Awaited<ReturnType<typeof cuentas>>[]; cpu: number; asked: number; mem: number };
  const r1 = await ask<Cuenta>({ cuentas: true });
  await ask({ salta: 24 * HOUR });
  await Promise.all(gente.map((p) => p.pide("sync")));
  await ask({ salta: 24 * HOUR });
  await Promise.all(gente.map((p) => p.pide("sync")));
  const r2 = await ask<Cuenta>({ cuentas: true });
  kid.kill();

  const pct = (l: number[], q: number): string => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))]!.toFixed(0).padStart(5);
  console.log(`${GENTE} personas · ${process.env.DATABASE_URL ? "Postgres" : "memoria"} · llegaron en ${born.toFixed(1)} s · ${total} peticiones, ${(total / SECS).toFixed(0)} por segundo · procesador del servidor ${((r1.cpu / (SECS + born)) * 100).toFixed(0)}%${r1.asked ? ` · ${(r1.asked / total).toFixed(1)} consultas por petición` : ""} · ${r1.mem.toFixed(0)} MB`);
  console.log("orden      veces   mitad  95%   99%  peor (ms)");
  for (const [op, l] of Object.entries(live).sort((a, b) => b[1].length - a[1].length)) console.log(op.padEnd(10), String(l.length).padStart(5), " ", pct(l, 0.5), pct(l, 0.95), pct(l, 0.99), pct(l, 1));
  if (errs.size) console.log("avisos del juego:", [...errs].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([m, k]) => `${k}× ${m}`).join("\n  "));
  let bad = 0;
  for (const [when, r] of [["a media partida", r1], ["dos días después", r2]] as const) {
    for (const m of r.mundos) {
      console.log(`${when}: ${m.gente} personas, ${m.marchas} marchas, ${m.guardias} guardias, ${m.fogariles} fogariles, ${m.cordadas} Cordadas · ${m.mal.length ? `${m.mal.length} cuentas no cuadran` : "todo cuadra"}`);
      for (const x of m.mal.slice(0, 12)) console.log("  ✗", x);
      bad += m.mal.length;
    }
  }
  const broken = [...errs].filter(([m]) => /se rompió/.test(m)).reduce((s, [, k]) => s + k, 0);
  if (broken) console.log(`✗ ${broken} peticiones rompieron el servidor`);
  process.exit(bad || broken ? 1 : 0);
}
