import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Battle } from "../src/core/battle.ts";
import { BUILDING_IDS, HOUR, KNOW_IDS, LINES, MIN, TROOP_IDS } from "../src/core/data.ts";
import type { Ticket } from "../src/core/net.ts";
import { BOON_IDS, ITEM_IDS, VELA_IDS } from "../src/core/premios.ts";
import type { CityCmd } from "../src/core/types.ts";
import { handle } from "../src/server/api.ts";
import type { CityDoc, MarchDoc, TicketDoc, World } from "../src/server/game.ts";
import { cuentas } from "../tools/cuentas.ts";
import { call, dump, mesa, patch, PG, play, Player, type Fought } from "./mesa.ts";

/* Lo que intentaría quien quiere hacer trampa, y lo que pasa cuando algo de adentro sale mal. */

const all = async <T,>(k: string): Promise<T[]> => mesa.store.look("x", async (t) => (await t.find<T>(k, { limit: 500 })).map((x) => x.d));
const BROKE = /rompió/;

describe("órdenes torcidas", () => {
  // lo que un programa puede mandar y una pantalla no
  const ODD = ["constructor", "__proto__", "toString", "hasOwnProperty", "length", "", null, 5, -1, {}, [], ["granja"], ["arquero"], "arquero ", "nacar", "ahogado", "asc", 0.5, "1e9", true];
  const NUM = [-1, 0, 0.5, 1e308, -1e308, "5", "0x10", null, {}, [7], true, "NaN"];
  const every: unknown[] = [];
  for (const x of ODD) {
    every.push({ t: x }, { t: "build", b: x }, { t: "study", id: x }, { t: "line", id: x }, { t: "daily", i: x }, { t: "hatch", name: x }, { t: "dragonName", name: x }, { t: "use", id: x });
    for (const n of NUM) every.push({ t: "train", u: x, n }, { t: "dismiss", u: x, n }, { t: "rush", k: "train", u: x, n }, { t: "stop", k: "train", u: x, n, i: n }, { t: "rush", k: x, b: x, id: x, u: x, n }, { t: "stop", k: x, b: x, id: x, u: x, n }, { t: "burn", v: x, x: n, k: "build", b: "granja" }, { t: "burn", v: "v5", x: n, k: x, b: x, id: x, u: x, n });
  }
  for (const n of NUM) for (const u of ["arquero", "recluta"]) every.push({ t: "train", u, n }, { t: "dismiss", u, n }, { t: "daily", i: n });
  for (const n of NUM) for (const v of VELA_IDS) every.push({ t: "burn", v, x: n, k: "build", b: "granja" }, { t: "burn", v, x: n, k: "train", u: "arquero", n });

  it("ninguna crea algo de la nada ni hace tronar al servidor", async () => {
    const p = await new Player().join();
    const l = PG ? every.filter((_, i) => i % 9 === 4) : every;
    const bad: string[] = [];
    for (const c of l) {
      mesa.now += 5000;
      await patch<CityDoc>("cty", p.s.me.uid, ({ c: x }) => {
        Object.assign(x, { bag: { com: 9000, mad: 9000, pie: 9000, hie: 9000, asc: 900 }, troops: { arquero: 50, recluta: 20 }, hurt: { arquero: 5 }, it: { v5: 2, llave: 1, filo: 1 }, boon: {}, builds: [{ b: "granja", l: 7, t0: mesa.now, t1: mesa.now + 9 * HOUR }], train: [], study: null, heal: null, know: {} });
        for (const b of BUILDING_IDS) x.b[b] = 6;
        Object.assign(x.dragon, { born: true, lvl: 6, line: null, name: "Ascua" });
      });
      const r = await p.do("cmd", { l: [c] });
      const x = p.s.city;
      const no = (why: string): void => void bad.push(`${why}: ${JSON.stringify(c)} → ${r.err ?? "aceptada"}`);
      if (BROKE.test(r.err ?? "")) no("tronó");
      if (Object.values(x.bag).some((v) => !(v >= 0 && v <= 20_000))) no("recursos");
      if ([...Object.entries(x.troops), ...Object.entries(x.hurt)].some(([u, v]) => !TROOP_IDS.includes(u as never) || !Number.isInteger(v) || v! < 0 || v! > 50)) no("tropa");
      if (x.dragon.line !== null && !LINES[x.dragon.line]) no("linaje");
      if (typeof x.dragon.name !== "string" || !x.dragon.name) no("nombre");
      if (Object.keys(x.b).length !== BUILDING_IDS.length || Object.values(x.b).some((v) => !Number.isInteger(v))) no("edificios");
      if (x.builds.some((j) => !BUILDING_IDS.includes(j.b) || !(j.t1 > j.t0) || !Number.isInteger(j.l))) no("obra");
      if (x.train.some((j) => !TROOP_IDS.includes(j.u) || !(j.per > 0) || !(j.n > 0) || !Number.isInteger(j.n))) no("tanda");
      if (Object.entries(x.it).some(([k, n]) => !ITEM_IDS.includes(k as never) || !Number.isInteger(n) || !(n! > 0 && n! <= 2)) || Object.keys(x.it).length > 3) no("lo guardado");
      if (Object.keys(x.boon).some((k) => !BOON_IDS.includes(k as never))) no("mejoras");
      if (x.builds.some((j) => j.b === "granja" && j.t1 < mesa.now + 8 * HOUR)) no("la obra acabó antes de tiempo");
      if (x.study && (!KNOW_IDS.includes(x.study.id) || !(x.study.t1 > x.study.t0))) no("estudio");
    }
    expect(bad).toEqual([]);
    expect(await all("err")).toEqual([]);
  });
  it("lo mismo con las marchas, el mapa y todo lo demás", async () => {
    const p = await new Player().join();
    await p.cheat((c) => ((c.troops = { arquero: 90, porteador: 20 }), (c.b.fortaleza = 6), (c.b.atalaya = 8), (c.c.gate = 1)));
    const camp = p.near("camp", 1);
    const said: string[] = [];
    const go = async (op: string, b: object): Promise<void> => {
      mesa.now += 5000;
      const r = await p.do(op, b);
      if (BROKE.test(r.err ?? "") || r.auth) said.push(`${op} ${JSON.stringify(b)} → ${r.err}`);
    };
    for (const x of ODD) {
      for (const f of ["q", "r", "army", "form", "kind", "direct", "dragon", "stay"]) await go("send", { ...camp, army: { arquero: 1 }, [f]: x });
      for (const u of ["arquero", "constructor", "__proto__"]) await go("send", { ...camp, army: JSON.parse(`{"${u}":${JSON.stringify(x)}}`) });
      for (const op of ["recall", "go", "fight", "replay", "corJoin", "corLeave", "corHelp", "cor", "flag"]) await go(op, { id: x, i: x, orders: x, on: x });
      for (const op of ["map", "spied", "quench"]) await go(op, { q: x, r: x, d: x });
      for (const op of ["spin", "chest", "face"]) await go(op, { i: x, n: x });
      for (const op of ["home", "seek", "say", "mute", "corNew", "corEdit", "corAnswer", "corRole", "corAsk", "name", "chat"]) await go(op, { w: x, name: x, text: x, uid: x, on: x, tag: x, desc: x, open: x, b: x, ch: x, since: x, role: x, yes: x, form: x });
      await go("cmd", { l: x, i: x });
      await go(String(x), {});
    }
    expect(said).toEqual([]);
    expect(await all("err")).toEqual([]);
    mesa.now += HOUR;
    await p.do("sync");
    // nadie de más ni de menos: quien salió volvió o cayó peleando
    const c = p.s.city;
    expect(c.away).toBe(0);
    expect(Object.keys(c.troops).every((u) => u === "arquero" || u === "porteador")).toBe(true);
    expect(c.troops.arquero).toBeLessThanOrEqual(90);
  }, 60_000);
  it("las órdenes de una batalla también se limpian", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => (c.troops = { recluta: 40 }));
    const t = (await p.do("home", { w: "puerta", dragon: true })).ticket;
    await p.do("go", { id: t.id, i: "a" });
    mesa.now += 5 * MIN;
    const orders = [null, 5, "x", [], { k: -5, s: "aliento", x: 1, y: 0 }, { k: 1e308, s: "aliento", x: 1, y: 0 }, { k: 3, s: "constructor", x: 0, y: 0 }, { k: 4, s: ["aliento"], x: {}, y: null }, ...Array.from({ length: 5000 }, (_, i) => ({ k: i, s: "aliento", x: 1e308, y: -1e308 }))];
    const r = (await p.do("fight", { id: t.id, orders })) as Fought;
    expect(r.err).toBeUndefined();
    const rp = (await p.do("replay", { id: r.report.id })) as unknown as { orders: { s: string }[] };
    expect(rp.orders.every((o) => o.s === "aliento")).toBe(true);
    expect(rp.orders.length).toBeLessThan(200);
  });
});

describe("lo de otra persona no se toca", () => {
  it("ni sus marchas, ni sus batallas, ni sus repeticiones", async () => {
    const [a, b] = [await new Player().join(), await new Player().join()];
    for (const p of [a, b]) {
      await p.cmd({ t: "hatch", name: "Ascua" });
      await p.cheat((c) => ((c.troops = { arquero: 80 }), (c.c.gate = 1)));
    }
    await a.do("send", { ...a.near("camp", 1), army: { arquero: 60 }, dragon: true, direct: true });
    const id = a.s.marches[0]!.id;
    expect((await b.do("recall", { id })).err).toBeTruthy();
    mesa.now += 2 * MIN;
    await a.do("sync");
    const t = a.s.ticket!;
    expect(t.id).toBe(id);
    expect((await b.do("go", { id, i: "x" })).err).toMatch(/ya terminó/);
    expect((await b.do("fight", { id, orders: [] })).err).toMatch(/ya terminó/);
    const r = await a.direct(t);
    expect(r.win).toBe(true);
    expect((await b.do("replay", { id: r.report.id })).err).toBeTruthy();
    expect(b.s.marches).toHaveLength(0);
    // ni con la llave de otra persona a medias
    const [w, , key] = b.k.split(".");
    expect((await call({ op: "sync", k: `${w}.${a.s.me.uid}.${key}` })).auth).toBe(true);
  });
});

describe("una batalla se pelea una sola vez", () => {
  const ready = async (): Promise<[Player, Ticket]> => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => ((c.troops = { arquero: 45, recluta: 20 }), (c.c.gate = 1)));
    await p.do("send", { ...p.near("camp", 1), army: { arquero: 45, recluta: 20 }, dragon: true, direct: true });
    mesa.now += 2 * MIN;
    await p.do("sync");
    return [p, p.s.ticket!];
  };
  it("no se pueden mandar órdenes sin haberla empezado, ni antes de que pasara el tiempo de verlas", async () => {
    const [p, t] = await ready();
    const orders = play(t);
    const secs = new Battle(t.cfg, false).run(orders).k * 50;
    expect((await p.do("fight", { id: t.id, orders })).err).toMatch(/antes de tiempo/);
    await p.do("go", { id: t.id, i: "mía" });
    expect((await p.do("fight", { id: t.id, orders })).err).toMatch(/antes de tiempo/);
    // y rechazarlas no cambia nada: la batalla sigue ahí
    expect(p.s.ticket?.id).toBe(t.id);
    mesa.now += secs;
    expect((await p.do("fight", { id: t.id, orders })).err).toBeUndefined();
    expect(p.s.ticket).toBeNull();
  });
  it("recargar la página no la regresa al principio", async () => {
    const [p, t] = await ready();
    expect(t.begun).toBeUndefined();
    await p.do("go", { id: t.id, i: "mía" });
    const [begun, until] = [mesa.now, p.s.ticket!.until];
    expect(p.s.ticket!.begun).toBe(begun);
    expect(until).toBe(mesa.now + 10 * MIN);
    mesa.now += MIN;
    // la misma pantalla puede repetir el aviso si se perdió la respuesta, pero no gana tiempo con eso
    expect((await p.do("go", { id: t.id, i: "mía" })).err).toBeUndefined();
    expect([p.s.ticket!.begun, p.s.ticket!.until]).toEqual([begun, until]);
    expect((await p.do("go", { id: t.id, i: "otra" })).err).toMatch(/otra pantalla/);
    // quien la dejó a medias siempre puede soltarla
    expect((await p.do("fight", { id: t.id })).err).toBeUndefined();
    expect(p.s.ticket).toBeNull();
  });
  it("si se empezó y nadie la terminó, se pelea sola y todos vuelven", async () => {
    const [p, t] = await ready();
    // al borde de los diez minutos que se le espera, y aun así tiene sus diez para pelearla
    mesa.now += 8 * MIN;
    expect((await p.do("go", { id: t.id, i: "mía" })).err).toBeUndefined();
    mesa.now += 5 * MIN;
    await p.do("sync");
    expect(p.s.ticket?.id).toBe(t.id);
    mesa.now += 15 * MIN;
    await p.do("sync");
    expect(p.s.ticket).toBeNull();
    expect([p.s.city.away, p.s.city.dragon.out]).toEqual([0, false]);
  });
  it("lo mismo con las que se pelean en casa", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => ((c.troops = { arquero: 200 }), (c.b.fortaleza = 4), (c.b.muralla = 2)));
    const t = (await p.do("home", { w: "marea", dragon: true })).ticket;
    expect((await p.do("fight", { id: t.id, orders: play(t) })).err).toMatch(/antes de tiempo/);
    expect(p.s.city.tide.best).toBe(0);
    expect((await p.direct(t)).win).toBe(true);
    expect(p.s.city.tide.best).toBe(1);
  });
  it("quien dirige no espera de más para volver a casa", async () => {
    const [p, t] = await ready();
    const m = p.s.marches[0]!;
    const way = 2 * MIN;
    await p.direct(t);
    const back = p.s.marches[0]!;
    expect(back.t1 - back.t0).toBeLessThanOrEqual(way);
    expect(m.st).toBe("wait");
  });
  it("si Nácar se hundió mientras esperaban, ese golpe no le cae a la siguiente", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => ((c.troops = { arquero: 1500, alabardero: 500 }), (c.b.fortaleza = 8), (c.b.nido = 8), (c.dragon.lvl = 9), (c.c.gate = 1)));
    await p.do("send", { q: 0, r: 0, army: { arquero: 1500, alabardero: 500 }, dragon: true, direct: true });
    expect(p.s.boss.left).toBe(2);
    await patch<World>("wld", p.s.world.id, (w) => (w.boss.t1 = mesa.now + 8 * MIN));
    mesa.now += 5 * MIN;
    await p.do("sync");
    const t = p.s.ticket!;
    await p.do("go", { id: t.id, i: "mía" });
    mesa.now += 4 * MIN;
    const r = (await p.do("fight", { id: t.id, orders: play(t) })) as Fought;
    expect(r.err).toBeUndefined();
    expect(r.report.text).toMatch(/Ese intento no cuenta/);
    expect([p.s.boss.left, p.s.boss.mine, p.s.boss.hp]).toEqual([3, 0, p.s.boss.max]);
    mesa.now += 5 * MIN;
    await p.do("sync");
    expect(p.s.city.troops).toEqual({ arquero: 1500, alabardero: 500 });
  });
});

describe("si algo de adentro se rompe, el mundo sigue", () => {
  let quiet: { mockRestore(): void };
  beforeAll(() => void (quiet = vi.spyOn(console, "error").mockImplementation(() => undefined)));
  afterAll(() => quiet.mockRestore());

  it("una marcha rota se aparta, la tropa vuelve y los demás ni se enteran", async () => {
    const [a, b] = [await new Player().join(), await new Player().join()];
    await a.cmd({ t: "hatch", name: "Ascua" });
    await a.cheat((c) => ((c.troops = { arquero: 90 }), (c.b.fortaleza = 6)));
    const breaks: ((m: MarchDoc) => void)[] = [
      (m) => (m.side = null as never),
      (m) => (m.to = null as never),
      (m) => (m.side!.army = null as never),
      (m) => (m.side!.mods = null as never),
    ];
    for (const [i, fn] of breaks.entries()) {
      expect((await a.do("send", { ...a.near("camp", 1), army: { arquero: 60 }, dragon: true })).err).toBeUndefined();
      await patch<MarchDoc>("mar", a.s.marches[0]!.id, fn);
      mesa.now += 10 * MIN;
      // el primero que llega es otra persona: ella juega como si nada
      expect((await b.do("sync")).err).toBeUndefined();
      expect((await a.do("sync")).err).toBeUndefined();
      expect([i, a.s.city.troops.arquero, a.s.city.away, a.s.city.dragon.out, a.s.marches.length]).toEqual([i, 90, 0, false, 0]);
      expect((await a.last()).text).toMatch(/Volvió completo/);
    }
    // y queda apuntado, con todo lo que hace falta para averiguar qué pasó
    expect((await all<{ why: string }>("bad")).length).toBe(breaks.length);
    expect((await all<{ m: string }>("err")).some((x) => /Se apartó mar/.test(x.m))).toBe(true);
    // borrar la cuenta se lleva también eso
    await a.do("erase");
    expect(await all("bad")).toEqual([]);
  });
  it("una batalla rota en casa se suelta sin perder a nadie", async () => {
    const [a, b] = [await new Player().join(), await new Player().join()];
    await a.cmd({ t: "hatch", name: "Ascua" });
    await a.cheat((c) => ((c.troops = { arquero: 200 }), (c.b.fortaleza = 4)));
    const t = (await a.do("home", { w: "marea", dragon: true })).ticket;
    await patch<TicketDoc>("fgt", t.id, (f) => (f.cfg.sides = null as never));
    mesa.now += 11 * MIN;
    expect((await b.do("sync")).err).toBeUndefined();
    expect((await a.do("sync")).err).toBeUndefined();
    expect([a.s.ticket, a.s.city.troops.arquero, a.s.city.dragon.out]).toEqual([null, 200, false]);
    // la Marea no le cobró la espera
    expect((await a.do("home", { w: "marea", dragon: true })).err).toBeUndefined();
    await a.do("fight", { id: a.s.ticket!.id });
  });
  it("una ciudad rota solo afecta a su dueño: ni el mapa, ni la tabla, ni quien la ataca", async () => {
    const [a, b, c] = [await new Player().join(), await new Player().join(), await new Player().join()];
    for (const p of [a, b]) await p.cheat((x) => ((x.quest = 9), (x.troops = { arquero: 400 }), (x.b.fortaleza = 6), (x.b.atalaya = 14), (x.shield = 0)));
    expect((await b.do("send", { q: a.s.me.q, r: a.s.me.r, army: { arquero: 300 } })).err).toBeUndefined();
    let whole: CityDoc | null = null;
    await patch<CityDoc>("cty", a.s.me.uid, (d) => {
      whole = structuredClone(d);
      delete (d.c as { hurt?: unknown }).hurt;
      d.c.bag.com = null as never;
    });
    mesa.now += HOUR;
    for (const p of [c, b]) {
      expect((await p.do("sync")).err).toBeUndefined();
      expect((await p.do("map", { q: a.s.me.q, r: a.s.me.r, d: 6 })).map.cities.some((x) => x.uid === a.s.me.uid)).toBe(true);
      expect((await p.do("rank")).err).toBeUndefined();
    }
    expect([b.s.city.troops.arquero, b.s.city.away]).toEqual([400, 0]);
    expect((await a.do("sync")).err).toMatch(BROKE);
    // aunque pasen los días y toque dormirla, los demás siguen
    for (let i = 0; i < 8; i++) {
      mesa.now += 3 * 24 * HOUR;
      expect((await c.do("sync")).err).toBeUndefined();
    }
    await patch<CityDoc>("cty", a.s.me.uid, (d) => Object.assign(d, whole!));
    expect((await a.do("sync")).err).toBeUndefined();
  });
  it("si es la base la que falla, no se le echa la culpa a nadie", async () => {
    const a = await new Player().join();
    await a.cheat((c) => (c.troops = { arquero: 60 }));
    await a.do("send", { ...a.near("camp", 1), army: { arquero: 60 } });
    mesa.now += 10 * MIN;
    const real = mesa.env.store;
    mesa.env.store = {
      look: (l, fn) => real.look(l, fn),
      tx: (l, fn) => real.tx(l, (t) => fn({ ...t, put: async (k, r) => (k === "rep" ? Promise.reject(Object.assign(new Error("se cortó"), { code: "CONNECTION_CLOSED" })) : t.put(k, r)) })),
    };
    expect((await a.do("sync")).err).toMatch(BROKE);
    mesa.env.store = real;
    expect(await all("bad")).toEqual([]);
    expect(await all("err")).toEqual([]);
    await a.do("sync");
    expect((await a.last()).k).toBe("win");
  });
});

describe("abusar cansa a quien abusa", () => {
  it("cambiarse de nombre y proteger la cuenta tienen tope", async () => {
    const p = await new Player().join();
    const said = new Set<string>();
    for (let i = 0; i < 12; i++) said.add((await p.do("name", { name: `Nombre ${i}` })).err ?? "bien");
    expect([...said].some((x) => x !== "bien")).toBe(true);
    let n = 0;
    for (let i = 0; i < 8; i++) if (!(await p.do("protect", { pass: "clave123" })).err) n++;
    expect(n).toBe(6);
  }, 60_000);
  it("una sola red no puede abrir cuentas sin fin", async () => {
    let n = 0;
    for (let i = 0; i < 340 && !PG; i++, mesa.now += 30_000) if (!((await handle(mesa.env, { op: "guest" }, "7.7.7.7")) as { err?: string }).err) n++;
    if (!PG) expect(n).toBe(300);
  }, 60_000);
});

describe("a lo loco", () => {
  /** Azar con semilla: si algo falla, se repite igual. */
  const dice = (seed: number) => (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  it.each(PG ? [1] : [1, 2, 3, 4])("seis personas hacen de todo en desorden y las cuentas siempre cuadran (%i)", async (seed) => {
    const rnd = dice(seed);
    const any = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)]!;
    const ps = await Promise.all(Array.from({ length: 6 }, () => new Player().join()));
    for (const p of ps) {
      await p.cmd({ t: "hatch", name: "Ascua" });
      await p.cheat((c) => {
        for (const b of BUILDING_IDS) c.b[b] = 9;
        Object.assign(c, { quest: 9, shield: 0, troops: { arquero: 900, alabardero: 300, caballero: 80, porteador: 60 }, bag: { com: 9e5, mad: 9e5, pie: 9e5, hie: 9e5, asc: 900 } });
        c.c.gate = 1;
        c.dragon.lvl = 7;
        c.it = { llave: 30, tregua: 4, filo: 3 };
      });
    }
    const errs: string[] = [];
    for (let i = 0; i < (PG ? 260 : 700); i++) {
      const p = any(ps);
      const o = any(ps);
      mesa.now += Math.floor(rnd() * 3 * MIN);
      const c = p.s.city;
      const cmd: CityCmd[] = [
        { t: "build", b: any(BUILDING_IDS) }, { t: "train", u: any(TROOP_IDS), n: Math.floor(rnd() * 90) }, { t: "study", id: any(KNOW_IDS) }, { t: "heal" }, { t: "feed" }, { t: "quest" }, { t: "daily", i: Math.floor(rnd() * 3) },
        { t: "dismiss", u: any(TROOP_IDS), n: Math.floor(rnd() * 20) }, { t: "hide", on: rnd() < 0.3 }, { t: "line", id: any(["brasa", "basalto", "tormenta"] as const) },
        { t: "use", id: any([...BOON_IDS, "tregua"] as const) },
        ...(c.builds[0] ? [{ t: "burn", v: any(VELA_IDS), x: 1 + Math.floor(rnd() * 3), k: "build", b: c.builds[0].b } as const, { t: "rush", k: "build", b: c.builds[0].b } as const, { t: "stop", k: "build", b: c.builds[0].b } as const] : []),
        ...(c.train[0] ? [{ t: "burn", v: any(VELA_IDS), x: 1, k: "train", u: c.train[0].u, n: c.train[0].n } as const, { t: "rush", k: "train", u: c.train[0].u, n: c.train[0].n } as const, { t: "stop", k: "train", i: 0, u: c.train[0].u, n: c.train[0].n } as const] : []),
      ];
      const army = { arquero: Math.floor(rnd() * 400), alabardero: Math.floor(rnd() * 120), porteador: Math.floor(rnd() * 20) };
      const [op, b] = any<[string, object]>([
        ["cmd", { l: [any(cmd), any(cmd), any(cmd)] }], ["cmd", { l: [any(cmd), any(cmd)] }],
        ["send", { ...p.near(any(["camp", "fogaril"])), army, dragon: rnd() < 0.5, direct: rnd() < 0.5, stay: rnd() < 0.5, form: any(["muro", "cuna", "abanico"]) }],
        ["send", { ...p.near("camp"), army, dragon: rnd() < 0.5, direct: rnd() < 0.5 }],
        ["send", { q: o.s.me.q, r: o.s.me.r, army, dragon: rnd() < 0.3, kind: any(["", "halcon"]) }],
        ["send", { q: 0, r: 0, army, dragon: true, direct: rnd() < 0.5 }],
        ["recall", { id: any(p.s.marches)?.id ?? any(p.s.posts)?.id ?? "x" }],
        ["home", { w: "marea", form: "muro", dragon: rnd() < 0.7 }],
        ["go", { id: p.s.ticket?.id ?? "x", i: any(["a", "b"]) }], ["fight", { id: p.s.ticket?.id ?? "x", ...(rnd() < 0.5 && p.s.ticket ? { orders: play(p.s.ticket) } : {}) }],
        ["quench", { q: c.lit[0]?.q ?? 1, r: c.lit[0]?.r ?? 1 }],
        ["corNew", { name: `Cuerda ${i}`, tag: `T${i}` }], ["corJoin", { id: o.s.cor?.id ?? "x" }], ["corLeave", {}], ["corEdit", { desc: "a", open: true }], ["corHelp", {}], ["corAsk", { b: c.builds[0]?.b }], ["corRole", { uid: o.s.me.uid, role: any([0, 1, 2]) }],
        ["spin", {}], ["chest", { i: any([`c${i}`, "igual"]), n: any([1, 1, 3]) }],
        ["name", { name: `Gente ${i}` }], ["face", { n: i % 10 }], ["say", { ch: any(["w", "c"]), text: `hola ${i}` }], ["reports", {}], ["rank", {}], ["map", { q: p.s.me.q, r: p.s.me.r, d: 9 }],
      ]);
      const r = await p.do(op, b);
      if (BROKE.test(r.err ?? "") || r.auth) errs.push(`${i} ${op} ${JSON.stringify(b)} → ${r.err}`);
      if (i % 25 === 24) {
        const { mal } = await cuentas(mesa.store, ps[0]!.s.world.id);
        if (mal.length) errs.push(`${i} (${op}): ${mal.join(" · ")}`);
      }
      if (errs.length) break;
    }
    expect(errs).toEqual([]);
    expect(await all("err")).toEqual([]);
    // cuando todo termina, todos están en casa
    mesa.now += 3 * HOUR;
    for (const p of ps) await p.do("sync");
    for (const p of ps) expect([p.s.marches.length, p.s.ticket, p.s.city.dragon.out]).toEqual([0, null, false]);
    void dump;
  }, 90_000);
});
