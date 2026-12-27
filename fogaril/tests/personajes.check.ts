import { describe, expect, it } from "vitest";
import { caraOf, CARAS, isCara } from "../src/core/caras.ts";
import type { CorView, Msg, RankRow, Report } from "../src/core/net.ts";
import type { CityDoc } from "../src/server/game.ts";
import { call, dump, mesa, patch, Player } from "./mesa.ts";

/* Escoger quién eres: al llegar, después, y en todos los lugares donde te ven. */

const HOUR = 3_600_000;

describe("la lista", () => {
  it("ocho personajes distintos, con nombre y presentación", () => {
    expect(CARAS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(CARAS.map((x) => x.id)).size).toBe(CARAS.length);
    expect(new Set(CARAS.map((x) => x.name)).size).toBe(CARAS.length);
    for (const c of CARAS) expect(c.text.length).toBeGreaterThan(15);
  });
  it("a quien no ha escogido siempre le toca el mismo, y se reparten todos", () => {
    const l = Array.from({ length: 400 }, (_, i) => caraOf(`persona${i}`));
    expect(l).toEqual(Array.from({ length: 400 }, (_, i) => caraOf(`persona${i}`)));
    expect(new Set(l).size).toBe(8);
    expect(l.every(isCara)).toBe(true);
    expect(caraOf("persona0", null)).toBe(l[0]);
    expect(caraOf("persona0", 99)).toBe(l[0]);
    expect(caraOf("persona0", (l[0]! + 1) % 8)).toBe((l[0]! + 1) % 8);
  });
});

describe("al llegar", () => {
  it("se llega con el nombre y el personaje escogidos", async () => {
    const r = await call({ op: "guest", face: 5, name: "  Marea   Alta " });
    expect(r.err).toBeUndefined();
    expect(r.state.me).toMatchObject({ name: "Marea Alta", face: 5 });
  });
  it("sin escoger nada también se juega", async () => {
    const r = await call({ op: "guest" });
    expect(r.err).toBeUndefined();
    expect(r.state.me.name).toMatch(/^Guarda \d+$/);
    expect(isCara(r.state.me.face)).toBe(true);
    const v = await call({ op: "guest", name: "   " });
    expect(v.state.me.name).toMatch(/^Guarda \d+$/);
  });
  it("un nombre ocupado o malo no deja una cuenta a medias", async () => {
    expect((await call({ op: "guest", name: "Marea Alta" })).err).toBeUndefined();
    const antes = await dump();
    for (const name of ["marea alta", "MAREA ALTA", "ab", "pendejo", "x".repeat(17)]) expect((await call({ op: "guest", name })).err).toBeTruthy();
    expect(await dump()).toBe(antes);
  });
  it("con enlace de invitación, un nombre ocupado se dice y no te manda a otro mundo", async () => {
    const ana = await new Player().join();
    const con = `${ana.s.world.id}.${ana.s.me.uid}`;
    await ana.do("name", { name: "Ana de Arriba" });
    const r = await call({ op: "guest", con, name: "ana de arriba" });
    expect(r.err).toBe("Ese nombre ya lo tiene alguien.");
    expect(r.k).toBeUndefined();
    const ok = await call({ op: "guest", con, name: "Beto", face: 1 });
    expect(ok.state.world.id).toBe(ana.s.world.id);
    expect(ok.state.me).toMatchObject({ name: "Beto", face: 1 });
  });
  it("un personaje inventado se rechaza", async () => {
    const antes = await dump();
    for (const face of [-1, 8, 1.5, "1", null, [1], { a: 1 }, NaN, true, 1e9]) expect((await call({ op: "guest", face })).err).toBe("Ese personaje no existe.");
    expect(await dump()).toBe(antes);
  });
});

describe("después", () => {
  it("se cambia cuando sea y el cambio se queda", async () => {
    const ana = await new Player().join();
    const otra = (ana.s.me.face + 3) % 8;
    expect((await ana.do("face", { n: otra })).err).toBeUndefined();
    expect(ana.s.me.face).toBe(otra);
    await ana.do("sync");
    expect(ana.s.me.face).toBe(otra);
    for (const n of [undefined, null, 8, -1, "2", 0.5, {}, "__proto__"]) expect((await ana.do("face", { n })).err).toBe("Ese personaje no existe.");
    expect(ana.s.me.face).toBe(otra);
  });
  it("no toca nada más que la cara", async () => {
    const ana = await new Player().join();
    const antes = structuredClone(ana.s);
    await ana.do("face", { n: (ana.s.me.face + 1) % 8 });
    expect({ ...ana.s, me: { ...ana.s.me, face: antes.me.face } }).toEqual(antes);
  });
});

describe("dónde se ve", () => {
  it("en la charla, la clasificación, la Cordada, el mapa y al buscar a alguien", async () => {
    const ana = await new Player().join();
    const beto = await new Player().join();
    await ana.do("face", { n: 6 });
    await beto.do("face", { n: 3 });
    const uid = ana.s.me.uid;
    await ana.do("say", { ch: "w", text: "Buenas noches" });
    const chat = (await beto.do("chat", { ch: "w" })).chat as unknown as Msg[];
    expect(chat.find((m) => m.uid === uid)!.face).toBe(6);
    const rank = (await beto.do("rank")).rank as RankRow[];
    expect(rank.find((r) => r.uid === uid)!.face).toBe(6);
    const { map } = await beto.do("map", { q: ana.s.me.q, r: ana.s.me.r, d: 8 });
    expect(map.cities.find((c) => c.uid === uid)!.face).toBe(6);
    expect((await beto.do("seek", { uid })).city).toMatchObject({ uid, face: 6 });

    await ana.cheat((c) => Object.assign(c.bag, { com: 9000, mad: 9000 }));
    expect((await ana.do("corNew", { name: "Los de Arriba", tag: "ARR" })).err).toBeUndefined();
    const id = ana.s.cor!.id;
    await beto.do("corJoin", { id });
    const cara = async (): Promise<Record<string, number | undefined>> => Object.fromEntries(((await beto.do("cor", { id })).cor as CorView).mem.map((m) => [m.uid, m.face]));
    expect(await cara()).toEqual({ [uid]: 6, [beto.s.me.uid]: 3 });
    // al cambiar de personaje, los demás lo ven de inmediato
    await ana.do("face", { n: 0 });
    expect((await cara())[uid]).toBe(0);
    // y lo que ya había dicho se queda como lo dijo
    expect(((await beto.do("chat", { ch: "w" })).chat as unknown as Msg[]).find((m) => m.uid === uid)!.face).toBe(6);
  });
  it("quien pide entrar a una Cordada cerrada enseña la cara", async () => {
    const ana = await new Player().join();
    const beto = await new Player().join();
    await ana.cheat((c) => Object.assign(c.bag, { com: 9000, mad: 9000 }));
    await ana.do("corNew", { name: "Los de Arriba", tag: "ARR" });
    await ana.do("corEdit", { desc: "", open: false });
    await beto.do("face", { n: 7 });
    await beto.do("corJoin", { id: ana.s.cor!.id });
    expect(((await ana.do("cor", {})).cor as CorView).req[0]).toMatchObject({ uid: beto.s.me.uid, face: 7 });
  });
  it("en el aviso de ataque y en los informes entre personas", async () => {
    const ana = await new Player().join();
    const beto = await new Player().join();
    await ana.do("face", { n: 1 });
    await beto.do("face", { n: 4 });
    const lista = (c: CityDoc["c"]): void => {
      c.quest = 9;
      c.shield = 0;
      c.b.fortaleza = 6;
      c.b.cuartel = 6;
      c.b.atalaya = 6;
      c.b.casas = 8;
      c.troops = { arquero: 900 };
    };
    await ana.cheat(lista);
    await beto.cheat((c) => { lista(c); c.troops = { arquero: 700 }; });
    // vecinas de verdad: la prueba no es sobre alcances
    await patch<CityDoc>("cty", ana.s.me.uid, (d) => { d.c.dragon = { ...d.c.dragon, born: true, lvl: 6 }; });
    await ana.do("sync");
    const m = await ana.do("send", { kind: "ciudad", q: beto.s.me.q, r: beto.s.me.r, army: { arquero: 800 } });
    expect(m.err).toBeUndefined();
    await beto.do("sync");
    expect(beto.s.incoming[0]).toMatchObject({ who: ana.s.me.name, face: 1 });
    mesa.now += 6 * HOUR;
    await ana.do("sync");
    await beto.do("sync");
    const de = async (p: Player, k: Report["k"][]): Promise<Report> => (await p.do("reports")).reports.find((r) => k.includes(r.k))!;
    expect((await de(ana, ["win", "lose"])).face).toBe(4);
    expect((await de(beto, ["saqueo", "def"])).face).toBe(1);
  });
  it("las cuentas de antes, sin personaje guardado, siguen teniendo cara en todos lados", async () => {
    const ana = await new Player().join();
    await patch<CityDoc>("cty", ana.s.me.uid, (d) => { delete d.face; });
    await ana.do("sync");
    const n = caraOf(ana.s.me.uid);
    expect(ana.s.me.face).toBe(n);
    expect(((await ana.do("rank")).rank as RankRow[])[0]!.face).toBe(n);
    expect((await ana.do("map", { q: ana.s.me.q, r: ana.s.me.r, d: 6 })).map.cities.find((c) => c.uid === ana.s.me.uid)!.face).toBe(n);
  });
});
