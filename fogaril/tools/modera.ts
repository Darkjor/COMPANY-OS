/**
 * Moderar la charla y las cuentas, desde la terminal y con la llave de la base:
 *
 *   DATABASE_URL=… node tools/modera.ts                             lo reportado en 30 días, primero lo que más gente señaló
 *   DATABASE_URL=… node tools/modera.ts quien "Nombre"              su ficha: mundo, última visita, reportes y si está callado
 *   DATABASE_URL=… node tools/modera.ts calla "Nombre" 24           no puede escribir en 24 horas
 *   DATABASE_URL=… node tools/modera.ts perdona "Nombre"            vuelve a escribir y se olvidan sus reportes
 *   DATABASE_URL=… node tools/modera.ts renombra "Nombre" "Nuevo"   para un nombre ofensivo
 *   DATABASE_URL=… node tools/modera.ts borra "Nombre" --seguro     cierra sus sesiones y borra su cuenta y su ciudad
 *   DATABASE_URL=… node tools/modera.ts fallos                      lo que ha tronado en el navegador de la gente (con «limpia» se vacía)
 *
 * Aunque nadie corra esto, la charla se cuida sola: un mensaje que señalan tres personas distintas se quita y su autor calla una hora.
 */
import { fileURLToPath } from "node:url";
import { rename, type Oops } from "../src/server/api.ts";
import { Game, type CityDoc, type Flag } from "../src/server/game.ts";
import type { Store } from "../src/server/store.ts";

const HOUR = 3_600_000;
const day = (t: number): string => new Date(t).toISOString().slice(0, 16).replace("T", " ");

/** Los mensajes reportados, juntos: qué se dijo, quién y cuántas personas lo señalaron. */
export async function reportados(store: Store): Promise<{ w: string; uid: string; who: string; text: string; at: number; by: string[] }[]> {
  const l = await store.look("modera", (t) => t.find<Flag>("mod", { desc: true, limit: 2000 }));
  const m = new Map<string, { w: string; uid: string; who: string; text: string; at: number; by: string[] }>();
  for (const x of l) {
    const had = m.get(x.b);
    if (had) had.by.push(x.d.byName);
    else m.set(x.b, { w: x.w, uid: x.d.uid, who: x.d.who, text: x.d.text, at: x.d.at, by: [x.d.byName] });
  }
  return [...m.values()].sort((a, b) => b.by.length - a.by.length || b.at - a.at);
}
/** Trabaja con la ciudad de alguien, con el turno de su mundo. */
export async function con<T>(store: Store, name: string, fn: (g: Game, d: CityDoc) => Promise<T>, now = Date.now()): Promise<T> {
  const uid = await store.look("modera", async (t) => (await t.get("nam", name.trim().toLowerCase()))?.a);
  const w = uid ? await store.look("modera", async (t) => (await t.get("acc", uid))?.b) : undefined;
  if (!uid || !w) throw new Error(`No hay nadie que se llame «${name}».`);
  return store.tx(`mundo:${w}`, async (t) => {
    const g = await Game.open(t, w, now);
    const d = await g.city(uid);
    if (!d) throw new Error("Esa cuenta ya no tiene ciudad.");
    const out = await fn(g, d);
    await g.flush();
    return out;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Falta DATABASE_URL: la dirección de la base del juego.");
    process.exit(2);
  }
  const { default: postgres } = await import("postgres");
  const { PgStore } = await import("../src/server/pg.ts");
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => undefined });
  const store = new PgStore(sql);
  const [what = "", name = "", more = ""] = process.argv.slice(2);
  try {
    if (!what) {
      const l = await reportados(store);
      if (!l.length) console.log("Nadie ha reportado nada en 30 días.");
      for (const x of l.slice(0, 100)) console.log(`${String(x.by.length).padStart(3)}  ${x.who} (${x.w})  ${day(x.at)}  «${x.text}»  — ${x.by.slice(0, 5).join(", ")}`);
    } else if (what === "fallos") {
      if (name === "limpia") await store.tx("fallos", (t) => t.purge("err", { w: "" }));
      const l = (await store.look("fallos", (t) => t.find<Oops>("err", { w: "", limit: 300 }))).map((x) => x.d).sort((a, b) => b.n - a.n);
      if (!l.length) console.log("Nada ha tronado en 30 días.");
      for (const x of l) console.log(`${String(x.n).padStart(4)}  ${day(x.t1)}  ${x.m}\n      ${x.at || "sin lugar"}\n      ${x.ua} · reglas ${x.v || "?"}`);
    } else if (what === "quien") {
      const l = await reportados(store);
      await con(store, name, async (g, d) => {
        console.log(`${d.name}${d.tag ? ` [${d.tag}]` : ""} · mundo ${g.W.id} (${d.q}, ${d.r}) · Fortaleza ${d.c.b.fortaleza} · última visita ${day(d.seen)}`);
        console.log((d.hush ?? 0) > g.now ? `Callado hasta ${day(d.hush!)}` : "Puede escribir");
        for (const x of l.filter((y) => y.uid === d.uid)) console.log(`  ${x.by.length} reportes  ${day(x.at)}  «${x.text}»`);
      });
    } else if (what === "calla") {
      const h = Number(more) || 24;
      await con(store, name, async (g, d) => {
        d.hush = g.now + h * HOUR;
        g.mark(d);
      });
      console.log(`${name} no puede escribir en ${h} horas.`);
    } else if (what === "perdona") {
      await con(store, name, async (g, d) => {
        delete d.hush;
        g.mark(d);
        for (const x of await g.t.find("mod", { w: g.W.id, a: d.uid, limit: 500 })) await g.t.del("mod", x.id);
      });
      console.log(`${name} puede volver a escribir.`);
    } else if (what === "renombra") {
      await con(store, name, (g, d) => rename(g, d, more));
      console.log(`${name} ahora se llama ${more}.`);
    } else if (what === "borra") {
      if (more !== "--seguro") throw new Error(`Esto borra para siempre la cuenta y la ciudad de «${name}». Si es lo que quieres, repite con --seguro.`);
      await con(store, name, (g, d) => g.erase(d));
      console.log(`La cuenta de ${name} ya no existe.`);
    } else throw new Error(`No conozco la orden «${what}». Abre tools/modera.ts: arriba están todas.`);
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}
