/** Las cuentas de un mundo: todo lo que siempre debe cuadrar entre documentos. Devuelve lo que no cuadra; si está sano, nada. Solo lee. */
import { armyRoom, own } from "../src/core/data.ts";
import { key } from "../src/core/hex.ts";
import { BOON_MAX, BOONS, ITEMS } from "../src/core/premios.ts";
import { spotOf } from "../src/core/world.ts";
import type { CityDoc, Cordada, MarchDoc, PostDoc, SiteDoc, TicketDoc, World } from "../src/server/game.ts";
import type { Store } from "../src/server/store.ts";

const ALL = 100_000;
export async function cuentas(store: Store, w: string): Promise<{ mal: string[]; gente: number; marchas: number; guardias: number; fogariles: number; cordadas: number }> {
  return store.tx(`mundo:${w}`, async (t) => {
    const mal: string[] = [];
    const W = (await t.get<World>("wld", w))!.d;
    const cities = (await t.find<CityDoc>("cty", { w, limit: ALL })).map((x) => x.d);
    const mar = (await t.find<MarchDoc>("mar", { w, limit: ALL })).map((x) => x.d);
    const pst = (await t.find<PostDoc>("pst", { w, limit: ALL })).map((x) => x.d);
    const sit = (await t.find<SiteDoc>("sit", { w, limit: ALL })).map((x) => x.d);
    const fgt = (await t.find<TicketDoc>("fgt", { w, limit: ALL })).map((x) => x.d);
    const cor = (await t.find<Cordada>("cor", { w, limit: ALL })).map((x) => x.d);
    const by = new Map(cities.map((d) => [d.uid, d]));
    const people = cities.filter((d) => d.bot === undefined);
    const at = new Set<string>();
    const awake = people.filter((d) => d.off === undefined).length;
    if (W.pop !== awake) mal.push(`el mundo dice ${W.pop} personas y hay ${awake}`);
    for (const d of cities) {
      const c = d.c;
      const who = d.name;
      if (d.off === undefined && at.has(key(d.q, d.r))) mal.push(`dos ciudades en ${d.q},${d.r}`);
      if (d.off !== undefined && c.lit.length) mal.push(`${who} duerme y todavía tiene fogariles`);
      at.add(key(d.q, d.r));
      for (const [r, n] of Object.entries(c.bag)) if (!(n >= 0) || !Number.isFinite(n)) mal.push(`${who}: ${r} = ${n}`);
      for (const [k, a] of [["tropa", c.troops], ["heridos", c.hurt]] as const) for (const [u, n] of Object.entries(a)) if (!(n! >= 0) || !Number.isInteger(n)) mal.push(`${who}: ${k} ${u} = ${n}`);
      for (const [k, n] of Object.entries(c.it)) if (!own(ITEMS, k) || !(n! > 0) || !Number.isInteger(n)) mal.push(`${who}: guarda ${k} = ${n}`);
      for (const [k, z] of Object.entries(c.boon)) if (!own(BOONS, k) || !(z! >= 0 && z! <= c.t + BOON_MAX)) mal.push(`${who}: ${k} encendida hasta ${z}`);
      if (d.bot !== undefined) continue;
      const m = mar.filter((x) => x.uid === d.uid);
      const p = pst.filter((x) => x.uid === d.uid);
      const away = m.reduce((s, x) => s + x.rm, 0) + p.reduce((s, x) => s + armyRoom(x.army), 0);
      if (away !== c.away) mal.push(`${who}: dice tener ${c.away} lugares fuera y son ${away}`);
      if (m.some((x) => x.war && x.st === "go" && x.t1 > c.war)) mal.push(`${who}: ataca a otra persona y podría pedir tregua`);
      const fly = m.some((x) => x.dragon) || fgt.some((x) => x.uid === d.uid && x.dragon);
      if (c.dragon.out && !fly) mal.push(`${who}: su dragona salió y no va con nadie`);
      if (!c.dragon.out && m.some((x) => x.dragon)) mal.push(`${who}: su dragona está en casa y también en camino`);
      for (const l of c.lit) if (sit.find((s) => s.q === l.q && s.r === l.r)?.own !== d.uid) mal.push(`${who}: cree tener el fogaril ${l.q},${l.r} y no es suyo`);
      if (d.cid && !cor.find((x) => x.id === d.cid)?.mem.some((x) => x.uid === d.uid)) mal.push(`${who}: cree estar en una Cordada que no lo tiene`);
    }
    for (const n of W.free ?? []) if (n >= W.next || at.has(key(spotOf(n)!.q, spotOf(n)!.r))) mal.push(`el lugar ${n} se da por libre y está ocupado`);
    if (new Set(W.free).size !== (W.free ?? []).length) mal.push("hay lugares libres repetidos");
    for (const x of [...mar, ...pst, ...fgt]) if (!by.has(x.uid)) mal.push(`tropa de nadie: ${x.uid}`);
    for (const s of sit) if (s.own && !by.get(s.own)?.c.lit.some((l) => l.q === s.q && l.r === s.r)) mal.push(`el fogaril ${s.q},${s.r} dice ser de ${s.ownName} y su ciudad no lo sabe`);
    for (const x of cor) {
      if (!x.mem.length) mal.push(`la Cordada ${x.name} está vacía`);
      if (x.mem.length && !x.mem.some((m) => m.role === 2)) mal.push(`la Cordada ${x.name} no tiene Guía`);
      for (const m of x.mem) if (by.get(m.uid)?.cid !== x.id) mal.push(`la Cordada ${x.name} cuenta a ${m.name} y esa ciudad no está en ella`);
    }
    return { mal, gente: people.length, marchas: mar.length, guardias: pst.length, fogariles: sit.filter((s) => s.own).length, cordadas: cor.length };
  });
}
