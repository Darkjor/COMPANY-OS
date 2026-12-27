/**
 * Copia de seguridad del juego entero, desde la terminal y con la llave de la base:
 *
 *   DATABASE_URL=… node tools/respaldo.ts guarda [archivo]              todo en un archivo comprimido, tal como estaba en un instante
 *   node tools/respaldo.ts revisa <archivo>                             qué trae un archivo y si está completo; no toca la base
 *   DATABASE_URL=… node tools/respaldo.ts regresa <archivo>             lo mete en una base vacía
 *   DATABASE_URL=… node tools/respaldo.ts regresa <archivo> --encima    borra lo que haya y deja lo del archivo
 *
 * El plan gratis de Supabase no hace copias: hay que correrlo seguido. El archivo trae los datos de la gente, así que se guarda
 * en privado y nunca en el repo (.gitignore ya lo aparta). Se puede guardar con el juego andando; para regresar, mejor detenerlo.
 */
import { once } from "node:events";
import { createReadStream, createWriteStream, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGunzip, createGzip } from "node:zlib";
import type { Sql } from "postgres";

type Doc = [k: string, id: string, w: string, a: string, b: string, n: number, d: unknown];
export interface Carga { cuando: string; total: number; ciudades: number }

/** Escribe todo a un archivo. Se arma aparte y se renombra al final: si algo falla, no queda una copia a medias con buen nombre. */
export async function guarda(sql: Sql, file: string): Promise<Carga> {
  const out = resolve(file);
  mkdirSync(dirname(out), { recursive: true });
  const part = `${out}.parte`;
  const gz = createGzip();
  const done = pipeline(gz, createWriteStream(part, { mode: 0o600 }));
  const put = async (s: string): Promise<void> => {
    if (!gz.write(`${s}\n`)) await once(gz, "drain");
  };
  const c: Carga = { cuando: new Date().toISOString(), total: 0, ciudades: 0 };
  try {
    await put(JSON.stringify({ fogaril: 1, cuando: c.cuando }));
    await sql.begin("isolation level repeatable read read only", async (q) => {
      const rows = q.unsafe<{ k: string; id: string; w: string; a: string; b: string; n: string; d: string }[]>("select k, id, w, a, b, n::text as n, d::text as d from fogaril.docs order by k, id");
      for await (const l of rows.cursor(300)) for (const x of l) {
        c.total++;
        if (x.k === "cty") c.ciudades++;
        // el documento ya viene escrito como texto: se copia tal cual
        await put(`[${[x.k, x.id, x.w, x.a, x.b].map((s) => JSON.stringify(s)).join(",")},${x.n},${x.d}]`);
      }
    });
    await put(JSON.stringify({ fin: c.total }));
    gz.end();
    await done;
  } catch (e) {
    gz.destroy();
    await done.catch(() => undefined);
    rmSync(part, { force: true });
    throw e;
  }
  renameSync(part, out);
  return c;
}

/** Recorre un archivo renglón por renglón y truena si no está completo. */
export async function lee(file: string, each: (d: Doc) => void | Promise<void> = () => undefined): Promise<Carga> {
  const c: Carga = { cuando: "", total: 0, ciudades: 0 };
  let end = -1;
  const src = createReadStream(file);
  const gun = src.pipe(createGunzip());
  src.on("error", (e) => gun.destroy(e));
  try {
    for await (const s of createInterface({ input: gun, crlfDelay: Infinity })) {
      if (!s) continue;
      const x = JSON.parse(s) as Doc | { fogaril?: number; cuando?: string; fin?: number };
      if (Array.isArray(x)) {
        c.total++;
        if (x[0] === "cty") c.ciudades++;
        await each(x);
      } else if (x.fogaril === 1) c.cuando = x.cuando ?? "";
      else if (typeof x.fin === "number") end = x.fin;
    }
  } catch (e) {
    throw new Error(`No pude leer ${file}: ${(e as Error).message}`);
  }
  if (!c.cuando) throw new Error(`${file} no es una copia de Fogaril.`);
  if (end !== c.total) throw new Error(`${file} está incompleto: trae ${c.total} documentos${end < 0 ? " y le falta el final" : ` de ${end}`}.`);
  return c;
}

/** Deja la base como estaba en el archivo. Todo o nada: si algo falla a la mitad, la base queda como antes. */
export async function regresa(sql: Sql, file: string, over = false): Promise<Carga> {
  await lee(file); // primero se comprueba que el archivo esté completo
  return sql.begin(async (q) => {
    await q.unsafe("lock table fogaril.docs in access exclusive mode");
    const [had] = await q.unsafe<{ n: number }[]>("select count(*)::int as n from fogaril.docs");
    if (had!.n && !over) throw new Error(`Esa base ya tiene ${had!.n} documentos. Si quieres cambiarlos por los del archivo, repite con --encima.`);
    if (had!.n) await q.unsafe("delete from fogaril.docs");
    let l: Doc[] = [];
    const push = async (): Promise<void> => {
      if (!l.length) return;
      const col = (i: number): string[] => l.map((x) => (i === 6 ? JSON.stringify(x[6]) : String(x[i])));
      await q.unsafe("insert into fogaril.docs (k, id, w, a, b, n, d) select k, id, w, a, b, n::bigint, d::jsonb from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[]) as x (k, id, w, a, b, n, d)", [0, 1, 2, 3, 4, 5, 6].map(col));
      l = [];
    };
    const c = await lee(file, async (d) => {
      l.push(d);
      if (l.length >= 200) await push();
    });
    await push();
    return c;
  }) as Promise<Carga>;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [what = "", file = "", more = ""] = process.argv.slice(2);
  const say = (c: Carga): string => `${c.total} documentos, ${c.ciudades} ciudades`;
  const url = process.env.DATABASE_URL;
  try {
    if (what === "revisa" && file) {
      const c = await lee(file);
      console.log(`Completo: ${say(c)}. Se guardó el ${c.cuando.slice(0, 16).replace("T", " ")} (hora universal).`);
    } else if (what === "guarda" || (what === "regresa" && file)) {
      if (!url) throw new Error("Falta DATABASE_URL: la dirección de la base del juego.");
      const { abre } = await import("../src/server/pg.ts");
      const sql = abre(url, 1);
      try {
        if (what === "guarda") {
          const out = file || `respaldos/fogaril-${new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "")}.jsonl.gz`;
          const c = await guarda(sql, out);
          console.log(`${out}: ${say(c)}, ${(statSync(out).size / 1024).toFixed(0)} kB. Guárdalo en privado: trae los datos de la gente.`);
        } else console.log(`Listo, la base quedó con ${say(await regresa(sql, file, more === "--encima"))}.`);
      } finally {
        await sql.end();
      }
    } else throw new Error("Órdenes: guarda [archivo] · revisa <archivo> · regresa <archivo> [--encima]");
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  }
}
