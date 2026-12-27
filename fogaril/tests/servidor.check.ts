import { describe, expect, it, vi } from "vitest";
import { Battle } from "../src/core/battle.ts";
import { armyCount, HOUR, MIN } from "../src/core/data.ts";
import { dist } from "../src/core/hex.ts";
import type { Report } from "../src/core/net.ts";
import { siteAt, sitesIn, WORLD_MAX } from "../src/core/world.ts";
import { handle, httpHandler, soften, rename, type Env } from "../src/server/api.ts";
import type { CityDoc, World } from "../src/server/game.ts";
import { cuentas } from "../tools/cuentas.ts";
import { con, gente, reportados } from "../tools/modera.ts";
import { call, dump, mesa, play, Player, type R } from "./mesa.ts";

describe("entrar", () => {
  it("cada quien recibe su ciudad en un lugar distinto del mismo mundo", async () => {
    const l = await Promise.all(Array.from({ length: 9 }, () => new Player().join()));
    expect(new Set(l.map((p) => `${p.s.me.q},${p.s.me.r}`)).size).toBe(9);
    expect(new Set(l.map((p) => p.s.world.id)).size).toBe(1);
    expect(new Set(l.map((p) => p.s.me.name)).size).toBe(9);
  });
  it("sin llave no hay entrada", async () => {
    expect((await call({ op: "sync", k: "m1.x.y" })).auth).toBe(true);
    const p = await new Player().join();
    const [w, , t] = p.k.split(".");
    const q = await new Player().join();
    expect((await call({ op: "sync", k: `${w}.${q.s.me.uid}.${t}` })).auth).toBe(true);
    expect((await call({ op: "sync", k: null })).auth).toBe(true);
    expect((await call([])).err).toBeTruthy();
  });
  it("la cuenta se protege, se recupera y se borra", async () => {
    const p = await new Player().join();
    expect((await p.do("name", { name: "Brisa del Norte" })).err).toBeUndefined();
    expect(p.s.me.name).toBe("Brisa del Norte");
    const code = (await p.do("protect", { pass: "secreto1" })).code as string;
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect((await call({ op: "login", name: "brisa del norte", pass: "otra" })).err).toMatch(/no coinciden/);
    const k = (await call({ op: "login", name: "brisa del norte", pass: "secreto1" })).k;
    expect((await call({ op: "sync", k })).state.me.uid).toBe(p.s.me.uid);
    expect((await call({ op: "rescue", name: "Brisa del Norte", code: "MALO", pass: "nueva123" })).err).toBeTruthy();
    const k2 = (await call({ op: "rescue", name: "Brisa del Norte", code: code.toLowerCase(), pass: "nueva123" })).k;
    expect((await call({ op: "sync", k })).auth).toBe(true);
    expect((await call({ op: "sync", k: k2 })).state.me.name).toBe("Brisa del Norte");
    const q = await new Player().join();
    expect((await q.do("name", { name: "BRISA DEL NORTE" })).err).toMatch(/ya lo tiene/);
    expect((await call({ op: "erase", k: k2 })).bye).toBe(true);
    expect((await call({ op: "sync", k: k2 })).auth).toBe(true);
    expect((await q.do("name", { name: "Brisa del Norte" })).err).toBeUndefined();
  });
  it("nadie guarda contraseñas ni llaves a la vista", async () => {
    const p = await new Player().join();
    await p.do("protect", { pass: "miclavesecreta" });
    const all = await dump();
    expect(all).not.toContain("miclavesecreta");
    expect(all).not.toContain(p.k);
  });
});

describe("invitar y encontrarse", () => {
  const link = (p: Player): string => `${p.s.world.id}.${p.s.me.uid}`;
  it("quien abre tu enlace llega a tu mundo, te enteras y ve tu Cordada hasta arriba", async () => {
    const a = await new Player().join();
    await a.cheat((c) => Object.assign(c.bag, { com: 9000, mad: 9000 }));
    await a.do("corNew", { name: "Cuerda chica", tag: "CH" });
    const rich = await new Player().join();
    await rich.cheat((c) => {
      Object.assign(c.bag, { com: 9000, mad: 9000 });
      c.b.fortaleza = 9;
    });
    await rich.do("corNew", { name: "Los poderosos", tag: "PO" });
    // aunque el mundo ya no reciba gente nueva, a quien viene invitado sí le toca un lugar
    await mesa.store.tx("cuentas", async (t) => {
      const w = (await t.get<World>("wld", a.s.world.id))!;
      await t.put("wld", { ...w, a: "lleno" });
    });
    const b = await new Player().join(link(a));
    expect(b.s.world.id).toBe(a.s.world.id);
    expect(b.msg).toBe("");
    const note = await a.last();
    expect(note).toMatchObject({ k: "nota", title: "Alguien vino por ti", at: [b.s.me.q, b.s.me.r] });
    const l = (await b.do("cors")).cors as { name: string; inv?: string }[];
    expect(l.map((x) => x.name)).toEqual(["Cuerda chica", "Los poderosos"]);
    expect(l[0]!.inv).toBe(a.s.me.name);
    expect(((await rich.do("cors")).cors as { inv?: string }[]).every((x) => !x.inv)).toBe(true);
  });
  it("si ya no cabe nadie o el enlace no sirve, se llega a un mundo abierto", async () => {
    const a = await new Player().join();
    await mesa.store.tx("cuentas", async (t) => {
      const w = (await t.get<World>("wld", a.s.world.id))!;
      await t.put("wld", { ...w, a: "lleno", d: { ...w.d, next: WORLD_MAX } });
    });
    const b = await new Player().join(link(a));
    expect(b.s.world.id).not.toBe(a.s.world.id);
    expect(b.msg).toMatch(/ya está lleno/);
    for (const bad of ["m1.nadie-asi", "m999.abcdefgh1234", "x", "m1.", `${a.s.world.id}.bot-${a.s.world.id}-3`]) expect((await new Player().join(bad)).s.me.uid).toBeTruthy();
  });
  it("se encuentra a alguien por su nombre o por su número, solo en el mismo mundo", async () => {
    const a = await new Player().join();
    const b = await new Player().join();
    await b.do("name", { name: "Ámbar del Risco" });
    const x = await a.do("seek", { name: "ámbar DEL risco" });
    expect(x.city).toMatchObject({ uid: b.s.me.uid, name: "Ámbar del Risco", q: b.s.me.q, r: b.s.me.r });
    expect((await a.do("seek", { uid: b.s.me.uid })).city).toMatchObject({ uid: b.s.me.uid });
    expect((await a.do("seek", { name: "Nadie Así" })).err).toMatch(/Nadie se llama/);
    expect((await a.do("seek", {})).err).toBeTruthy();
    await mesa.store.tx("cuentas", async (t) => {
      const w = (await t.get<World>("wld", a.s.world.id))!;
      await t.put("wld", { ...w, a: "lleno" });
    });
    const far = await new Player().join();
    expect((await far.do("seek", { name: "Ámbar del Risco" })).err).toMatch(/Nadie se llama/);
  });
});

describe("campamentos", () => {
  it("50 arqueros traen el botín completos; 49 no vuelven", async () => {
    const p = await new Player().join();
    await p.cheat((c) => (c.troops = { arquero: 99 }));
    const s = p.near("camp", 1);
    expect((await p.do("send", { ...s, army: { arquero: 50 } })).err).toBeUndefined();
    expect(p.s.city.troops.arquero).toBe(49);
    expect(p.s.city.away).toBe(50);
    mesa.now += 3 * MIN;
    await p.do("sync");
    let r = await p.last();
    expect([r.k, r.dead]).toEqual(["win", {}]);
    expect(p.s.city.troops.arquero).toBe(99);
    expect(p.s.city.away).toBe(0);
    expect(r.loot!.com).toBeGreaterThan(50);
    expect((await p.do("send", { ...s, army: { arquero: 49 } })).err).toMatch(/ya no queda nadie/);
    mesa.now += 10 * MIN;
    await p.do("send", { ...s, army: { arquero: 49 } });
    mesa.now += 3 * MIN;
    await p.do("sync");
    r = await p.last();
    expect([r.k, r.dead]).toEqual(["lose", { arquero: 49 }]);
    expect(p.s.city.troops.arquero).toBe(50);
    expect(p.s.city.away).toBe(0);
  });
  it("no se puede mandar lo que no se tiene ni llegar más allá de la luz", async () => {
    const p = await new Player().join();
    await p.cheat((c) => (c.troops = { arquero: 60 }));
    const s = p.near("camp", 1);
    expect((await p.do("send", { ...s, army: { arquero: 61 } })).err).toMatch(/No tienes tantos/);
    expect((await p.do("send", { ...s, army: { arquero: -5 } })).err).toBeTruthy();
    expect((await p.do("send", { ...s, army: { porteador: 0, ahogado: 5 } })).err).toBeTruthy();
    expect((await p.do("send", { ...s, army: { arquero: 5 }, dragon: true })).err).toBeTruthy();
    expect((await p.do("send", { q: 0, r: 0, army: {} })).err).toBeTruthy();
    const far = sitesIn(p.s.world.seed, p.s.me.q, p.s.me.r, 16).find((x) => x.k === "camp" && dist(p.s.me.q, p.s.me.r, x.q, x.r) > 14)!;
    expect((await p.do("send", { q: far.q, r: far.r, army: { arquero: 5 } })).err).toMatch(/alcance/);
  });
  it("una batalla dirigida vale lo que hicieron las órdenes", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => (c.troops = { arquero: 45, recluta: 20 }));
    const s = p.near("camp", 1);
    await p.do("send", { ...s, army: { arquero: 45, recluta: 20 }, dragon: true, direct: true });
    mesa.now += 2 * MIN;
    await p.do("sync");
    expect(p.s.ticket?.k).toBe("marcha");
    const orders = play(p.s.ticket!);
    const live = new Battle(p.s.ticket!.cfg, false).run(orders as never);
    const id = p.s.ticket!.id;
    const r = await p.direct(p.s.ticket!, orders);
    expect(r.win).toBe(live.win === 0);
    expect((r.report.sent!.arquero ?? 0) - (r.report.dead!.arquero ?? 0)).toBe(live.survivors(0).arquero);
    // si la respuesta se perdió y el teléfono insiste, recibe el mismo resultado y nada se cuenta dos veces
    const again = (await p.do("fight", { id, orders: [] })) as R & { win: boolean; report: Report };
    expect([again.win, again.report.id, again.report.dead]).toEqual([r.win, r.report.id, r.report.dead]);
    expect((await p.do("reports")).reports).toHaveLength(1);
    expect((await p.do("fight", { id: "otra", orders })).err).toMatch(/ya terminó/);
    const rp = (await p.do("replay", { id: r.report.id })) as unknown as { orders: unknown[]; cfg: unknown };
    expect(rp.orders.length).toBeGreaterThan(0);
    mesa.now += 5 * MIN;
    await p.do("sync");
    expect(p.s.city.dragon.out).toBe(false);
  });
  it("si nadie la dirige a tiempo, se pelea sola", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => (c.troops = { arquero: 60 }));
    await p.do("send", { ...p.near("camp", 1), army: { arquero: 60 }, dragon: true, direct: true });
    mesa.now += 30 * MIN;
    await p.do("sync");
    expect((await p.last()).k).toBe("win");
    expect(p.s.city.troops.arquero).toBe(60);
    expect(p.s.city.dragon.out).toBe(false);
  });
  it("dos personas no arrasan el mismo campamento", async () => {
    const a = await new Player().join();
    const b = await new Player().join();
    for (const p of [a, b]) await p.cheat((c) => ((c.troops = { arquero: 500 }), (c.b.atalaya = 14)));
    const s = sitesIn(a.s.world.seed, a.s.me.q, a.s.me.r, 6).filter((x) => x.k === "camp" && x.l <= 3).sort((x, y) => dist(b.s.me.q, b.s.me.r, x.q, x.r) - dist(b.s.me.q, b.s.me.r, y.q, y.r)).map((x) => ({ q: x.q, r: x.r }))[0]!;
    await a.do("send", { ...s, army: { arquero: 200 } });
    await b.do("send", { ...s, army: { arquero: 200 } });
    mesa.now += 10 * MIN;
    await a.do("sync");
    await b.do("sync");
    const [x, y] = [await a.last(), await b.last()];
    expect([x.k, y.k].sort()).toEqual(["nota", "win"]);
    expect(a.s.city.troops.arquero! + b.s.city.troops.arquero!).toBe(1000);
  });
});

describe("fogariles y Cordadas", () => {
  it("se encienden, dan recursos, se cuidan y cambian de manos", async () => {
    const a = await new Player().join();
    const b = await new Player().join();
    for (const p of [a, b]) await p.cheat((c) => ((c.troops = { arquero: 600, alabardero: 200 }), (c.b.atalaya = 14), (c.b.fortaleza = 6), (c.b.enfermeria = 5)));
    const s = a.near("fogaril", 1);
    await a.do("send", { ...s, army: { arquero: 100 }, stay: true });
    mesa.now += 5 * MIN;
    await a.do("sync");
    expect(a.s.city.lit.length).toBe(1);
    expect(a.s.posts[0]!.army.arquero).toBe(100);
    expect(a.s.city.away).toBe(100);
    expect((await b.do("send", { ...s, army: { arquero: 500 } })).err).toMatch(/Acaban de encenderlo/);
    mesa.now += 3 * HOUR;
    expect((await b.do("send", { ...s, army: { arquero: 500, alabardero: 150 } })).err).toBeUndefined();
    mesa.now += 20 * MIN;
    await b.do("sync");
    await a.do("sync");
    expect((await b.last()).k).toBe("win");
    expect(b.s.city.lit.length).toBe(1);
    expect(a.s.city.lit.length).toBe(0);
    expect(a.s.posts.length).toBe(0);
    expect(a.s.city.away).toBe(0);
    const lost = await a.last();
    expect([lost.k, lost.title, lost.sent, lost.dead]).toEqual(["nota", siteAt(a.s.world.seed, s.q, s.r)!.name, { arquero: 100 }, { arquero: 100 }]);
    expect(lost.text).toMatch(/se quedó con este fogaril/);
    expect(armyCount(lost.hurt ?? {})).toBeGreaterThan(0);
    expect(lost.replay).toBeTruthy();
    await b.do("quench", { q: s.q, r: s.r });
    expect(b.s.city.lit.length).toBe(0);
  });
  it("quien prestó tropa y quien tiene el fogaril se enteran de cómo les fue", async () => {
    const [a, b, c] = await Promise.all(Array.from({ length: 3 }, () => new Player().join()));
    for (const p of [a!, b!, c!]) await p.cheat((x) => ((x.b.fortaleza = 6), (x.b.atalaya = 14), (x.b.muralla = 5), (x.b.enfermeria = 5), (x.shield = 0), Object.assign(x.dragon, { born: true, lvl: 20 }), (x.troops = { arquero: 600, alabardero: 200 }), (x.bag = { com: 9000, mad: 9000, pie: 0, hie: 0, asc: 0 })));
    await a!.do("corNew", { name: "Los Tejos", tag: "TEJ" });
    await b!.do("corJoin", { id: a!.s.cor!.id });
    // un fogaril de A con tropa de B, y alguien que no alcanza
    const s = a!.near("fogaril", 1);
    await a!.do("send", { ...s, army: { arquero: 100 } });
    mesa.now += 10 * MIN;
    await a!.do("sync");
    expect(a!.s.city.lit).toHaveLength(1);
    expect((await b!.do("send", { q: s.q, r: s.r, army: { arquero: 500, alabardero: 100 } })).err).toBeUndefined();
    mesa.now += 3 * HOUR;
    expect((await c!.do("send", { ...s, army: { arquero: 60 } })).err).toBeUndefined();
    mesa.now += 30 * MIN;
    for (const p of [c!, a!, b!]) await p.do("sync");
    expect((await c!.last()).k).toBe("lose");
    for (const p of [a!, b!]) expect((await p.last()).text).toMatch(/la guardia no le dejó/);
    const mine = await b!.last();
    expect(mine.sent).toEqual({ arquero: 500, alabardero: 100 });
    expect(armyCount(b!.s.posts[0]!.army)).toBe(600 - armyCount(mine.dead ?? {}));
    // y ahora en la ciudad de A
    await b!.do("send", { q: a!.s.me.q, r: a!.s.me.r, army: { arquero: 80 } });
    mesa.now += 30 * MIN;
    await b!.do("sync");
    await c!.do("send", { q: a!.s.me.q, r: a!.s.me.r, army: { arquero: 300, alabardero: 150 } });
    mesa.now += 30 * MIN;
    for (const p of [c!, a!, b!]) await p.do("sync");
    const [def, ally] = [await a!.last(), await b!.last()];
    expect(def.k).toBe("def");
    expect(def.ally).toEqual({ arquero: 80 });
    expect(def.sent!.arquero).toBe(a!.s.city.troops.arquero! + (def.dead!.arquero ?? 0));
    expect(ally.title).toBe(`Tu gente con ${a!.s.me.name}`);
    expect(ally.text).toMatch(/entre todos la defendieron/);
    expect(ally.sent).toEqual({ arquero: 80 });
    expect(ally.dead).toEqual(def.allyDead);
    expect(a!.s.posts.filter((x) => !x.mine).map((x) => x.at.join()).sort()).toEqual([`${s.q},${s.r}`, `${a!.s.me.q},${a!.s.me.r}`].sort());
    // si se sueltan de la cuerda, la tropa prestada vuelve de todos lados
    await a!.do("corLeave");
    mesa.now += 30 * MIN;
    await b!.do("sync");
    expect(b!.s.posts).toHaveLength(0);
    expect(b!.s.city.away).toBe(0);
  });
  it("una Cordada se funda, acepta gente, se ayuda y se refuerza", async () => {
    const a = await new Player().join();
    const b = await new Player().join();
    expect((await a.do("corNew", { name: "Los de Arriba", tag: "arr" })).err).toMatch(/cuesta/);
    for (const p of [a, b]) await p.cheat((c) => ((c.bag.com = 50_000), (c.bag.mad = 50_000), (c.bag.pie = 50_000), (c.bag.hie = 50_000), (c.troops = { arquero: 100 }), (c.b.almacen = 6), (c.b.fortaleza = 5), (c.b.granja = 4)));
    expect((await a.do("corNew", { name: "Los de Arriba", tag: "arr" })).err).toBeUndefined();
    expect(a.s.cor!.tag).toBe("ARR");
    await a.do("corEdit", { desc: "Aquí no se suelta la cuerda", open: false });
    expect((await b.do("corJoin", { id: a.s.cor!.id })).msg).toMatch(/solicitud/);
    expect(b.s.cor).toBeNull();
    await a.do("corAnswer", { uid: b.s.me.uid, yes: true });
    await b.do("sync");
    expect(b.s.cor!.id).toBe(a.s.cor!.id);
    await a.cmd({ t: "build", b: "granja" });
    const t1 = a.s.city.builds[0]!.t1;
    expect((await a.do("corAsk", { b: "granja" })).err).toBeUndefined();
    expect((await b.do("corHelp")).helped).toBe(1);
    await a.do("sync");
    expect(a.s.city.builds[0]!.t1).toBeLessThanOrEqual(t1 - MIN);
    await b.do("send", { q: a.s.me.q, r: a.s.me.r, army: { arquero: 40 } });
    mesa.now += 10 * MIN;
    await a.do("sync");
    expect(a.s.posts[0]!.army.arquero).toBe(40);
    await b.do("sync");
    await b.do("recall", { id: b.s.posts[0]!.id });
    mesa.now += 10 * MIN;
    await b.do("sync");
    expect(b.s.city.troops.arquero).toBe(100);
    expect(b.s.city.away).toBe(0);
    await a.do("corLeave");
    await b.do("sync");
    expect(b.s.cor!.role).toBe(2);
  });
});

describe("guerra entre ciudades", () => {
  it("saquea sin pasar de lo escondido, da tregua y avisa a los dos", async () => {
    const a = await new Player().join();
    const b = await new Player().join();
    await a.cheat((c) => ((c.troops = { arquero: 900, alabardero: 300, porteador: 100 }), (c.b.atalaya = 8)));
    await b.cheat((c) => ((c.troops = { recluta: 60 }), (c.bag.com = 9000), Object.assign(c.b, { fortaleza: 9, atalaya: 9, academia: 9, cuartel: 9, nido: 9, casas: 9, granja: 9, mina: 9, cantera: 9 })));
    const at = { q: b.s.me.q, r: b.s.me.r };
    expect((await a.do("send", { ...at, army: { arquero: 100 } })).err).toMatch(/tregua/);
    mesa.now += 49 * HOUR;
    await b.cheat((c) => (c.bag.com = 9000));
    await a.do("send", { kind: "halcon", ...at });
    mesa.now += 5 * MIN;
    await a.do("sync");
    const spy = await a.last();
    expect([spy.k, spy.spy!.troops]).toEqual(["halcon", { recluta: 60 }]);
    // al armar el ataque se recuerda lo que vio el halcón, y solo quien lo mandó puede leerlo
    expect(((await a.do("spied", at)) as unknown as { report: Report }).report.spy!.troops).toEqual({ recluta: 60 });
    expect((await b.do("spied", at)).report).toBeUndefined();
    expect((await a.do("send", { ...at, army: { arquero: 900, alabardero: 300, porteador: 100 } })).err).toBeUndefined();
    await b.do("sync");
    expect(b.s.incoming[0]!.size).toBe(1300);
    mesa.now += 30 * MIN;
    await a.do("sync");
    const r = await a.last();
    expect(r.k).toBe("win");
    expect(r.loot!.com).toBeGreaterThan(1000);
    await b.do("sync");
    expect(b.s.city.shield).toBeGreaterThan(mesa.now);
    expect(b.s.city.troops.recluta).toBeGreaterThanOrEqual(24);
    expect(b.s.city.bag.com).toBeGreaterThan(b.s.city.b.almacen * 1000);
    expect((await b.last()).k).toBe("saqueo");
    expect((await a.do("send", { ...at, army: { arquero: 10 } })).err).toMatch(/tregua/);
  });
  it("las ciudades automáticas se pueden atacar para practicar", async () => {
    const l = await Promise.all(Array.from({ length: 5 }, () => new Player().join()));
    const a = l[4]!;
    const map = (await a.do("map", { q: a.s.me.q, r: a.s.me.r, d: 20 })).map;
    const bot = map.cities.find((c) => c.bot)!;
    expect(bot.fort).toBeGreaterThanOrEqual(2);
    await a.cheat((c) => ((c.troops = { arquero: 4000 }), (c.b.atalaya = 14)));
    expect((await a.do("send", { q: bot.q, r: bot.r, army: { arquero: 4000 } })).err).toBeUndefined();
    mesa.now += HOUR;
    await a.do("sync");
    expect((await a.last()).k).toBe("win");
  });
});

describe("Marea y Nácar", () => {
  it("la puerta enseña a pelear y no mata a nadie", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => (c.troops = { recluta: 30 }));
    const t = (await p.do("home", { w: "puerta", dragon: true })).ticket;
    expect((await p.do("send", { ...p.near("camp", 1), army: { recluta: 5 } })).err).toMatch(/batalla que tienes en curso/);
    const r = await p.direct(t);
    expect(r.win).toBe(true);
    expect(p.s.city.c.gate).toBe(1);
    expect(p.s.city.troops.recluta).toBe(30);
  });
  it("la Marea paga al resistir y descansa entre una y otra", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => ((c.troops = { arquero: 200 }), (c.b.fortaleza = 4), (c.b.muralla = 2)));
    const t = (await p.do("home", { w: "marea", form: "abanico", dragon: true })).ticket;
    await p.direct(t);
    expect(p.s.city.tide.best).toBe(1);
    expect((await p.do("home", { w: "marea" })).err).toMatch(/todavía no/);
  });
  it("la dragona no va sola a ninguna pelea", async () => {
    const p = await new Player().join();
    await p.cmd({ t: "hatch", name: "Ascua" });
    await p.cheat((c) => ((c.c.gate = 1), (c.troops = { arquero: 50, porteador: 5 })));
    expect((await p.do("send", { ...p.near("camp", 1), army: {}, dragon: true })).err).toMatch(/no va sola/);
    expect((await p.do("send", { ...p.near("camp", 1), army: { porteador: 5 }, dragon: true })).err).toMatch(/no va sola/);
    expect((await p.do("send", { q: 0, r: 0, army: {}, dragon: true })).err).toMatch(/dragona sola/);
    expect(p.s.boss.left).toBe(3);
    expect(p.s.marches).toHaveLength(0);
  });
  it("Nácar es de todos: el daño se suma y paga a quien peleó", async () => {
    const a = await new Player().join();
    const b = await new Player().join();
    for (const p of [a, b]) {
      await p.cmd({ t: "hatch", name: "Ascua" });
      await p.cheat((c) => ((c.troops = { arquero: 1500, alabardero: 500 }), (c.b.fortaleza = 8), (c.b.nido = 8), (c.dragon.lvl = 9), (c.quest = 9)));
      expect((await p.do("send", { q: 0, r: 0, army: { arquero: 1500, alabardero: 500 }, dragon: true })).err).toBeUndefined();
    }
    mesa.now += 3 * MIN;
    await a.do("sync");
    await b.do("sync");
    expect((await a.last()).dmg).toBeGreaterThan(1000);
    expect(a.s.boss.awake).toBe(true);
    expect(a.s.boss.hp).toBeLessThan(a.s.boss.max);
    expect(a.s.boss.top.length).toBe(2);
    expect(a.s.boss.left).toBe(2);
    mesa.now += 80 * HOUR;
    await a.do("sync");
    expect(a.s.boss.last).toEqual({ won: false });
    expect((await a.do("reports")).reports.some((r) => r.loot && r.k === "nacar")).toBe(true);
    // b vuelve tres semanas después, con varias vueltas de por medio, y su premio lo espera
    for (let i = 0; i < 7; i++) {
      mesa.now += 3 * 24 * HOUR;
      await a.do("sync");
    }
    await b.do("sync");
    expect((await b.do("reports")).reports.filter((r) => r.loot && r.k === "nacar")).toHaveLength(1);
    expect(siteAt(a.s.world.seed, 0, 0)!.k).toBe("nacar");
  });
});

describe("charla", () => {
  it("llega a todos, se limpia y se puede silenciar", async () => {
    const a = await new Player().join();
    const b = await new Player().join();
    expect((await a.do("say", { ch: "w", text: "Hola\u202e a \u200btodos  " })).chat[0]!.text).toBe("Hola a todos");
    expect((await b.do("chat", { ch: "w" })).chat.length).toBe(1);
    expect((await a.do("say", { ch: "w", text: "otra" })).err).toMatch(/Espera/);
    expect((await a.do("say", { ch: "c", text: "nadie" })).err).toMatch(/ninguna Cordada/);
    await b.do("mute", { uid: a.s.me.uid, on: true });
    expect((await b.do("chat", { ch: "w" })).chat.length).toBe(0);
    expect(soften("eres un pendejo")).toBe("eres un p······");
  });
  it("con la charla abierta solo viaja lo nuevo, y al decir algo se ve también lo que dijeron mientras", async () => {
    const [a, b] = await Promise.all([new Player().join(), new Player().join()]);
    type M = { t: number; text: string }[];
    await a!.do("say", { ch: "w", text: "una" });
    mesa.now += 5_000;
    const had = (await a!.do("say", { ch: "w", text: "dos" })).chat as unknown as M;
    expect(had.map((m) => m.text)).toEqual(["una", "dos"]);
    mesa.now += 5_000;
    expect(((await b!.do("say", { ch: "w", text: "tres", since: 0 })).chat as unknown as M).length).toBe(3);
    mesa.now += 5_000;
    const more = (since: unknown): Promise<string[]> => a!.do("chat", { ch: "w", since }).then((r) => r.chat.map((m) => m.text));
    expect(await more(had.at(-1)!.t)).toEqual(["dos", "tres"]);
    expect(((await a!.do("say", { ch: "w", text: "cuatro", since: had.at(-1)!.t })).chat as unknown as M).map((m) => m.text)).toEqual(["dos", "tres", "cuatro"]);
    // una fecha sin sentido vale por ninguna
    for (const x of [-5, 1e300, "ayer", null, mesa.now + HOUR]) expect((await more(x)).length).toBe(4);
  });
  it("la tabla ordena por poder y no cuenta ciudades automáticas", async () => {
    const l = await Promise.all(Array.from({ length: 6 }, () => new Player().join()));
    await l[3]!.cheat((c) => (c.b.fortaleza = 9));
    // el poder de la tabla se guarda cuando la ciudad cambia o cada pocos minutos
    mesa.now += 4 * MIN;
    await l[3]!.do("sync");
    const r = (await l[0]!.do("rank")).rank as { uid: string; name: string }[];
    expect(r[0]!.uid).toBe(l[3]!.s.me.uid);
    expect(r.length).toBe(6);
  });
  it("con tres reportes de gente que juega, el mensaje se quita y su autor descansa una hora", async () => {
    const [mal, a, b, c, nuevo] = await Promise.all(Array.from({ length: 5 }, () => new Player().join()));
    for (const p of [a!, b!, c!]) await p.cheat((x) => (x.b.fortaleza = 3));
    const id = ((await mal!.do("say", { ch: "w", text: "algo muy feo" })) as unknown as { chat: { id: string }[] }).chat[0]!.id;
    expect((await mal!.do("flag", { id })).err).toMatch(/es tuyo/);
    // repetir el reporte o hacerlo con una cuenta recién creada no cuenta
    for (const p of [a!, a!, a!, b!, nuevo!]) expect((await p.do("flag", { id, text: "invento lo que dijo" })).err).toBeUndefined();
    expect((await a!.do("chat", { ch: "w" })).chat).toHaveLength(1);
    mesa.now += 5_000;
    await c!.do("flag", { id });
    expect((await a!.do("chat", { ch: "w" })).chat).toHaveLength(0);
    expect((await mal!.do("say", { ch: "w", text: "ya no" })).err).toMatch(/No puedes escribir/);
    mesa.now += HOUR + MIN;
    expect((await mal!.do("say", { ch: "w", text: "perdón" })).err).toBeUndefined();
    const saved = await mesa.store.tx("mira", (t) => t.find<{ text: string }>("mod", { w: "m1", b: id }));
    expect(saved.map((x) => x.d.text)).toEqual(Array(4).fill("algo muy feo"));
  });
});

describe("cuidar el mundo", () => {
  it("borrar la cuenta no deja rastro y devuelve la tropa prestada", async () => {
    const [a, b, c] = await Promise.all(Array.from({ length: 3 }, () => new Player().join()));
    for (const p of [a!, b!, c!]) await p.cheat((x) => ((x.b.fortaleza = 5), (x.troops = { arquero: 200 }), (x.bag = { com: 9000, mad: 9000, pie: 0, hie: 0, asc: 0 })));
    await a!.do("corNew", { name: "Los Tejos", tag: "TEJ" });
    await b!.do("corJoin", { id: a!.s.cor!.id });
    await b!.do("send", { kind: "puesto", q: a!.s.me.q, r: a!.s.me.r, army: { arquero: 80 } });
    mesa.now += 30 * MIN;
    await a!.do("say", { ch: "w", text: "me voy" });
    const id = (await c!.do("chat", { ch: "w" })).chat.at(-1) as unknown as { id: string };
    await c!.do("flag", { id: id.id });
    await b!.do("sync");
    expect(b!.s.posts).toHaveLength(1);
    const uid = a!.s.me.uid;
    expect((await a!.do("erase")).bye).toBe(true);
    mesa.now += 60 * MIN;
    await b!.do("sync");
    expect(b!.s.city.troops.arquero).toBe(200);
    expect(b!.s.cor!.role).toBe(2);
    expect(await dump()).not.toContain(uid);
    expect((await a!.do("sync")).auth).toBe(true);
  });
  it("quien modera puede ver, callar, perdonar y renombrar", async () => {
    const [a, b] = await Promise.all(Array.from({ length: 2 }, () => new Player().join()));
    await a!.do("name", { name: "Rufián" });
    const id = ((await a!.do("say", { ch: "w", text: "grosería" })) as unknown as { chat: { id: string }[] }).chat[0]!.id;
    await b!.do("flag", { id });
    expect(await reportados(mesa.store)).toMatchObject([{ who: "Rufián", text: "grosería", by: [b!.s.me.name] }]);
    await con(mesa.store, "rufián", async (g, d) => ((d.hush = mesa.now + HOUR), g.mark(d)), mesa.now);
    mesa.now += 5_000;
    expect((await a!.do("say", { ch: "w", text: "otra" })).err).toMatch(/No puedes escribir/);
    await con(mesa.store, "Rufián", async (g, d) => (delete d.hush, g.mark(d)), mesa.now);
    expect((await a!.do("say", { ch: "w", text: "otra" })).err).toBeUndefined();
    await con(mesa.store, "Rufián", (g, d) => rename(g, d, "Vecino"), mesa.now);
    await a!.do("sync");
    expect(a!.s.me.name).toBe("Vecino");
    await expect(con(mesa.store, "Rufián", async () => 0, mesa.now)).rejects.toThrow(/No hay nadie/);
  });
  it("quien cuida el juego ve cuánta gente llega, vuelve y avanza, sin nombres", async () => {
    const [a, b, c] = await Promise.all(Array.from({ length: 3 }, () => new Player().join()));
    await a!.do("protect", { pass: "secreto1" });
    await a!.cheat((x) => (x.b.fortaleza = 4));
    mesa.now += 26 * HOUR;
    await a!.do("sync");
    await new Player().join();
    const g = await gente(mesa.store, mesa.now);
    expect(g).toMatchObject({ cuentas: 4, conClave: 1, dormidas: 0, nuevas: { hoy: 1, semana: 4 }, vinieron: { hoy: 2, semana: 4, mes: 4 }, fortaleza: { 1: 3, 4: 1 } });
    expect(g.vuelven[0]).toEqual({ dias: 1, de: 3, siguen: 1 });
    expect(g.mundos).toHaveLength(1);
    for (const p of [a!, b!, c!]) expect(JSON.stringify(g)).not.toContain(p.s.me.name);
  });
});

describe("el almacén", () => {
  const row = (id: string, a: string, n: number, d: object = {}): { id: string; w: string; a: string; b: string; n: number; d: object } => ({ id, w: "x", a, b: "b", n, d });
  it("trae solo lo que se le pide, cuenta sin traer y deja fuera lo de alguien", async () => {
    await mesa.store.tx("x", async (t) => {
      await Promise.all([t.put("prb", row("1", "ana", 1, { hi: { lo: [7] }, mem: [{ uid: "u1", role: 1 }, { uid: "u2", role: 2 }], big: "x".repeat(99) })), t.put("prb", row("2", "beto", 2)), t.put("prb", row("3", "caro", 3))]);
    });
    await mesa.store.look("x", async (t) => {
      const pick = { lo: "hi.lo", no: "hi.nada.nada", me: { in: "mem", uid: "u2" }, other: { in: "mem", uid: "u9" } };
      const [one, none, n, rest, last] = await Promise.all([t.get("prb", "1", pick), t.get("prb", "9", pick), t.count("prb", { w: "x", not: "ana" }), t.find("prb", { w: "x", not: "beto", pick: {} }), t.find("prb", { w: "x", desc: true, limit: 1 })]);
      expect(one!.d).toEqual({ lo: [7], me: { uid: "u2", role: 2 } });
      expect(none).toBeNull();
      expect(n).toBe(2);
      expect(rest.map((x) => [x.id, x.n, x.d])).toEqual([["1", 1, {}], ["3", 3, {}]]);
      expect(last).toEqual([row("3", "caro", 3)]);
    });
  });
  it("lo que se pide junto respeta el orden: leer antes de escribir ve lo de antes, y al revés", async () => {
    await mesa.store.tx("x", async (t) => {
      await t.put("prb", row("1", "ana", 1));
      const [old] = await Promise.all([t.get("prb", "1"), t.put("prb", row("1", "ana", 2))]);
      expect(old!.n).toBe(1);
      const [, now, all] = await Promise.all([t.put("prb", row("1", "ana", 3)), t.get("prb", "1"), t.find("prb", { w: "x" })]);
      expect([now!.n, all.length]).toEqual([3, 1]);
      const [n, , after] = await Promise.all([t.count("prb", { w: "x" }), t.purge("prb", { w: "x" }), t.count("prb", { w: "x" })]);
      expect([n, after]).toEqual([1, 0]);
    });
  });
});

const close = (a: string): Promise<void> => mesa.store.tx("cuentas", async (t) => t.put("wld", { ...(await t.get("wld", "m1"))!, a }));
describe("mundos", () => {
  it("cuando uno se llena, la gente sigue entrando al siguiente aunque lleguen todos juntos", async () => {
    const l = [await new Player().join()];
    await mesa.store.tx("mundo:m1", async (t) => {
      const w = (await t.get<World>("wld", "m1"))!;
      w.d.next = WORLD_MAX - 22;
      await t.put("wld", w);
    });
    l.push(...(await Promise.all(Array.from({ length: 40 }, () => new Player().join()))));
    const at = new Set(l.map((p) => `${p.s.world.id}:${p.s.me.q},${p.s.me.r}`));
    expect(at.size).toBe(41);
    expect(new Set(l.map((p) => p.s.world.id))).toEqual(new Set(["m1", "m2"]));
  });
});

describe("cuando alguien deja de venir", () => {
  /** Pasan los días y solo entra quien se pasa: con sus visitas el mundo se va limpiando. */
  const days = async (n: number, who: Player): Promise<void> => {
    for (const end = mesa.now + n * 24 * HOUR; mesa.now < end; ) {
      mesa.now += 4 * HOUR;
      await who.do("sync");
    }
  };
  it("no pierde nada: su lugar se libera y al volver despierta en otra cumbre", async () => {
    const [a, b, c] = [await new Player().join(), await new Player().join(), await new Player().join()];
    for (const p of [a, b]) await p.cheat((x) => ((x.quest = 9), (x.b.fortaleza = 6), (x.b.atalaya = 14), (x.troops = { arquero: 600, alabardero: 200 }), (x.bag = { com: 9000, mad: 9000, pie: 0, hie: 0, asc: 7 })));
    await a.do("corNew", { name: "Los Tejos", tag: "TEJ" });
    await b.do("corJoin", { id: a.s.cor!.id });
    const s = a.near("fogaril", 1);
    await a.do("send", { ...s, army: { arquero: 150 }, stay: true });
    mesa.now += 10 * MIN;
    await a.do("sync");
    expect(a.s.city.lit).toHaveLength(1);
    await b.do("send", { q: a.s.me.q, r: a.s.me.r, army: { arquero: 80 } });
    mesa.now += 30 * MIN;
    await b.do("sync");
    expect(b.s.posts).toHaveLength(1);
    const [home, name] = [[a.s.me.q, a.s.me.r], a.s.me.name];
    const left = [c.s.me.q, c.s.me.r];

    // C apenas empezaba: se duerme a los tres días. A ya tenía ciudad: todavía no
    await days(5, b);
    expect(b.s.world.pop).toBe(2);
    const d = await new Player().join();
    expect([d.s.me.q, d.s.me.r]).toEqual(left);
    expect(d.s.world.id).toBe("m1");

    await days(11, b);
    expect(b.s.world.pop).toBe(1);
    expect(b.s.posts).toHaveLength(0);
    expect(b.s.city.troops.arquero).toBe(600);
    expect(b.s.cor!.role).toBe(2);
    expect((await b.do("reports")).reports.map((r) => r.text)).toContain(`${name} lleva días sin venir. Ahora tú guías la Cordada.`);
    expect((await b.do("seek", { name })).err).toMatch(/duerme/);
    expect(((await b.do("rank")) as unknown as { rank: { name: string }[] }).rank.map((x) => x.name)).toEqual([b.s.me.name]);
    const e = await new Player().join();
    expect([e.s.me.q, e.s.me.r]).toEqual(home);

    // vuelve: todo lo suyo, en otra parte y con tregua. Da igual qué pida primero
    const m = await a.do("map", { q: 0, r: 0, d: 8 });
    expect(m.err).toBeUndefined();
    await a.do("sync");
    expect([a.s.me.q, a.s.me.r]).not.toEqual(home);
    expect(a.s.me.name).toBe(name);
    expect(a.s.city.troops).toEqual({ arquero: 600, alabardero: 200 });
    expect([a.s.city.away, a.s.city.lit.length, a.s.city.b.fortaleza, a.s.city.bag.asc]).toEqual([0, 0, 6, 7]);
    expect(a.s.city.shield).toBeGreaterThan(mesa.now + 23 * HOUR);
    expect(a.s.cor!.role).toBe(1);
    expect((await a.last()).title).toBe("Despertaste en otra cumbre");
    expect((await b.do("seek", { name })).err).toBeUndefined();
    // y ya despierta no se vuelve a mudar
    const now2 = [a.s.me.q, a.s.me.r];
    await a.do("sync");
    expect([a.s.me.q, a.s.me.r]).toEqual(now2);
  });
  it("quien vuelve después de mucho y es la única visita no se manda a dormir a sí mismo", async () => {
    const a = await new Player().join();
    const home = [a.s.me.q, a.s.me.r];
    mesa.now += 30 * 24 * HOUR;
    for (let i = 0; i < 8; i++, mesa.now += 2 * HOUR) await a.do("sync");
    expect([a.s.me.q, a.s.me.r]).toEqual(home);
  });
  it("sin contraseña se borra a los noventa días; con contraseña se queda para siempre", async () => {
    const [a, b, c] = [await new Player().join(), await new Player().join(), await new Player().join()];
    await a.cheat((x) => (x.quest = 9));
    await b.do("name", { name: "Doña Mirlo" });
    await b.do("protect", { pass: "tormenta y brasa" });
    const [ua, name] = [a.s.me.uid, a.s.me.name];
    await days(85, c);
    expect(await dump()).toContain(ua);
    await days(12, c);
    expect(await dump()).not.toContain(ua);
    expect((await a.do("sync")).auth).toBe(true);
    expect((await c.do("name", { name })).err).toBeUndefined();
    await b.do("sync");
    expect(b.s.me.name).toBe("Doña Mirlo");
    expect(b.s.world.pop).toBe(2);
  }, 60_000);
  it("quien entró, no hizo nada y no volvió no deja rastro: así no se puede llenar el mundo de cuentas vacías", async () => {
    const [a, b] = [await new Player().join(), await new Player().join()];
    const uid = a.s.me.uid;
    await days(4, b);
    expect(await dump()).not.toContain(uid);
    expect(b.s.world.pop).toBe(1);
    expect((await a.do("sync")).auth).toBe(true);
  });
  it("un mundo lleno se vuelve a abrir cuando se desocupa", async () => {
    const [a, b] = [await new Player().join(), await new Player().join()];
    await a.cheat((x) => (x.quest = 9));
    await mesa.store.tx("mundo:m1", async (t) => {
      const w = (await t.get<World>("wld", "m1"))!;
      w.d.next = WORLD_MAX;
      await t.put("wld", { ...w, a: "lleno" });
    });
    expect((await new Player().join()).s.world.id).toBe("m2");
    const left = [a.s.me.q, a.s.me.r];
    await days(4, b);
    await close("abierto");
    const c = await new Player().join(`m1.${b.s.me.uid}`);
    expect([c.s.world.id, c.s.me.q, c.s.me.r]).toEqual(["m1", ...left]);
    // y si no queda ni un lugar, a quien vuelve le cede el suyo una ciudad automática
    await mesa.store.tx("mundo:m1", async (t) => {
      const w = (await t.get<World>("wld", "m1"))!;
      w.d.next = 11;
      await t.put("wld", w);
      const bot = (await t.get<CityDoc>("cty", b.s.me.uid))!;
      await t.put("cty", { ...bot, id: "bot-m1-7", a: "63,0", d: { ...bot.d, uid: "bot-m1-7", bot: 0, q: 63, r: 0 } });
      w.d.next = WORLD_MAX;
      await t.put("wld", w);
    });
    await a.do("sync");
    expect([a.s.me.q, a.s.me.r]).toEqual([63, 0]);
    expect((await mesa.store.tx("mundo:m1", (t) => t.get("cty", "bot-m1-7")))).toBeNull();
  });
});

describe("cuando la red falla o alguien abusa", () => {
  it("lo que truena en el navegador de la gente se anota junto, sin saber a quién", async () => {
    const boom = { op: "fallo", m: "x is not a function", at: "at go (assets/index-abc.js:1:200)", v: "r1", ua: "Prueba/1.0" };
    for (let i = 0; i < 3; i++) await call(boom);
    await call({ ...boom, m: "otra cosa" });
    await call({ op: "fallo", m: "" });
    const seen = async (): Promise<{ m: string; n: number }[]> => (await mesa.store.look("x", (t) => t.find<{ m: string; n: number }>("err", { w: "" }))).map((x) => ({ m: x.d.m, n: x.d.n })).sort((a, b) => b.n - a.n);
    expect(await seen()).toEqual([{ m: "x is not a function", n: 3 }, { m: "otra cosa", n: 1 }]);
    // una sola red no puede llenar la lista
    for (let i = 0; i < 15; i++) await handle(mesa.env, { op: "fallo", m: `ruido ${i}` }, "9.9.9.9");
    expect((await seen()).length).toBe(12);
    mesa.now += 31 * 24 * HOUR;
    await call(boom);
    expect(await seen()).toEqual([{ m: "x is not a function", n: 1 }]);
  });
  it("de cada persona se guardan sus últimos sesenta informes y nada más", async () => {
    const [a, b] = [await new Player().join(), await new Player().join()];
    const many = async (uid: string, n: number): Promise<void> => mesa.store.tx("mundo:m1", async (t) => {
      for (let i = 0; i < n; i++) for (const k of ["rep", "rpl"]) await t.put(k, { id: `${uid}-${i}`, w: "m1", a: uid, b: "n", n: mesa.now - (n - i) * 1000, d: { id: `${uid}-${i}`, t: mesa.now, k: "nota", title: "x", text: "" } });
    });
    await many(a.s.me.uid, 90);
    await many(b.s.me.uid, 20);
    await a.do("reports");
    const left = (k: string, uid: string): Promise<number> => mesa.store.look("x", async (t) => (await t.find(k, { w: "m1", a: uid })).length);
    expect([await left("rep", a.s.me.uid), await left("rpl", a.s.me.uid)]).toEqual([60, 60]);
    await b.do("reports");
    expect(await left("rep", b.s.me.uid)).toBe(20);
    // y a los catorce días se van aunque nadie los lea
    mesa.now += 15 * 24 * HOUR;
    await b.do("sync");
    expect(await left("rep", a.s.me.uid)).toBe(0);
  });
  it("quien vigila desde fuera se entera si la base no contesta", async () => {
    const ask = async (e: Env): Promise<[number, boolean]> => {
      const r = await httpHandler(e)(new Request("http://x/api"));
      return [r.status, ((await r.json()) as { ok: boolean }).ok];
    };
    expect(await ask(mesa.env)).toEqual([200, true]);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const down = (): Promise<never> => Promise.reject(new Error("sin base"));
    expect(await ask({ store: { tx: down, look: down } })).toEqual([503, false]);
    expect(quiet).toHaveBeenCalledOnce();
    quiet.mockRestore();
  });
  it("si el teléfono repite una tanda porque se perdió la respuesta, no se cobra dos veces", async () => {
    const p = await new Player().join();
    await p.cheat((c) => ((c.b.cuartel = 1), (c.bag = { com: 5000, mad: 5000, pie: 5000, hie: 5000, asc: 50 })));
    const l = [{ t: "train", u: "recluta", n: 10 }];
    await p.do("cmd", { l, i: "tanda-1" });
    const com = p.s.city.bag.com;
    await p.do("cmd", { l, i: "tanda-1" });
    expect(p.s.city.train).toHaveLength(1);
    expect(p.s.city.bag.com).toBe(com);
    await p.do("cmd", { l, i: "tanda-2" });
    expect(p.s.city.train).toHaveLength(2);
  });
  it("nadie le gasta su límite a otra persona usando su número público", async () => {
    const p = await new Player().join();
    for (let i = 0; i < 260; i++) await call({ op: "sync", k: `m1.${p.s.me.uid}.falsa` });
    expect((await p.do("sync")).err).toBeUndefined();
  });
  it("dos personas de mundos distintos no se quedan con el mismo nombre", async () => {
    const a = await new Player().join();
    await close("lleno");
    const b = await new Player().join();
    expect(b.s.world.id).toBe("m2");
    const r = await Promise.all([a.do("name", { name: "Tormenta" }), b.do("name", { name: "tormenta" })]);
    expect(r.filter((x) => x.err)).toHaveLength(1);
    expect([a.s.me.name, b.s.me.name].filter((x) => /^tormenta$/i.test(x))).toHaveLength(1);
  });
  it("muchas órdenes a la vez en el mismo mundo no se pisan", async () => {
    const p = await new Player().join();
    await p.cheat((c) => ((c.b.cuartel = 1), (c.b.casas = 9), (c.bag = { com: 1e5, mad: 1e5, pie: 1e5, hie: 1e5, asc: 50 })));
    await Promise.all(Array.from({ length: 4 }, (_, i) => p.do("cmd", { l: [{ t: "train", u: "recluta", n: 5 }], i: `x${i}` })));
    await p.do("sync");
    expect(p.s.city.train).toHaveLength(4);
  });
});
