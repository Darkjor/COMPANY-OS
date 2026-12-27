/** Almacén sobre Postgres. Un candado por mundo mantiene el orden aunque haya varios servidores. */
import postgres from "postgres";
import type { Find, Only, Row, Store, Tx } from "./store.ts";

type Rec = Record<string, unknown>;
interface Sql {
  unsafe(q: string, v?: unknown[]): Promise<Rec[]>;
  begin<T>(fn: (t: Sql) => Promise<T>): Promise<T>;
  begin<T>(how: string, fn: (t: Sql) => Promise<T>): Promise<T>;
}
/**
 * Abre la base. Lo que viaja va cifrado siempre que la base sepa hacerlo, aunque la dirección no lo pida. La conexión se
 * queda abierta un minuto sin uso: la gente se pone al día cada 25 segundos, y volver a conectar cuesta más que preguntar.
 */
export const abre = (url: string, max: number): postgres.Sql => postgres(url, { max, prepare: false, idle_timeout: 60, onnotice: () => undefined, ...(/[?&]ssl(mode)?=/.test(url) ? {} : { ssl: "prefer" as const }) });

const row = <T>(x: Rec): Row<T> => ({ id: x.id as string, w: x.w as string, a: x.a as string, b: x.b as string, n: Number(x.n), d: (typeof x.d === "string" ? JSON.parse(x.d) : x.d) as T });
const COLS = "id, w, a, b, n, d";
const PUT = "insert into fogaril.docs (k, id, w, a, b, n, d) values ($1, $2, $3, $4, $5, $6, $7::text::jsonb) on conflict (k, id) do update set w = excluded.w, a = excluded.a, b = excluded.b, n = excluded.n, d = excluded.d";
const all = <T>(k: string, r: Row<T>): unknown[] => [k, r.id, r.w, r.a, r.b, Math.round(r.n), JSON.stringify(r.d)];

/** Las condiciones de una búsqueda, listas para un select o un delete. */
function match(k: string, f: Find): { where: string; v: unknown[] } {
  const v: unknown[] = [k];
  let where = "k = $1";
  const add = (s: string, x: unknown): void => {
    v.push(x);
    where += ` and ${s.replace("?", `$${v.length}`)}`;
  };
  if (f.w !== undefined) add("w = ?", f.w);
  for (const c of ["a", "b"] as const) {
    const x = f[c];
    if (x !== undefined) add(Array.isArray(x) ? `${c} = any(?::text[])` : `${c} = ?`, x);
  }
  if (f.not !== undefined) add("a <> ?", f.not);
  if (f.min !== undefined) add("n >= ?", Math.round(f.min));
  if (f.max !== undefined) add("n <= ?", Math.round(f.max));
  return { where, v };
}

/** Lo que se trae de cada documento. Los nombres y caminos los pone el código, nunca quien pide; aun así se revisan. */
function cols(p?: Only): string {
  if (!p) return COLS;
  const l = Object.entries(p).map(([k, x]) => {
    const [path, uid] = typeof x === "string" ? [x, "x"] : [x.in, x.uid];
    if (!/^\w+$/.test(k) || !/^[\w.]+$/.test(path) || !/^\w+$/.test(uid)) throw new Error(`Camino mal escrito: ${path}`);
    return `'${k}', ${typeof x === "string" ? `d #> '{${path.replaceAll(".", ",")}}'` : `jsonb_path_query_first(d, '$.${path}[*] ? (@.uid == "${uid}")')`}`;
  });
  return `id, '' as w, '' as a, '' as b, n, jsonb_strip_nulls(jsonb_build_object(${l.join(", ")})) as d`;
}

interface Wait { q: string; v: unknown[]; ok: (r: Rec[]) => void; no: (e: unknown) => void }
/**
 * Las lecturas que se piden juntas (Promise.all) salen en una sola consulta: un viaje en lugar de diez, y un encabezado en lugar de diez.
 * Antes de escribir sale lo que ya se había pedido leer: así nadie lee lo que todavía no debía estar.
 */
function over(q: Sql): Tx {
  let wait: Wait[] = [];
  const go = (): void => {
    const l = wait;
    wait = [];
    if (!l.length) return;
    const v: unknown[] = [];
    const parts = l.map((x, i) => {
      const from = v.length;
      v.push(...x.v);
      return `(select ${i} as i, x.* from (${x.q.replace(/\$(\d+)/g, (_, n: string) => `$${Number(n) + from}`)}) x)`;
    });
    q.unsafe(parts.join(" union all "), v).then(
      (r) => {
        const out = l.map((): Rec[] => []);
        for (const x of r) out[x.i as number]!.push(x);
        l.forEach((x, i) => x.ok(out[i]!));
      },
      (e: unknown) => l.forEach((x) => x.no(e)),
    );
  };
  const read = (s: string, v: unknown[]): Promise<Rec[]> => new Promise((ok, no) => {
    if (!wait.length) queueMicrotask(go);
    wait.push({ q: s, v, ok, no });
  });
  const write = (s: string, v: unknown[]): Promise<Rec[]> => {
    go();
    // la consulta no sale hasta que alguien la espera: se espera aquí mismo para que nada pedido después se le adelante
    return q.unsafe(s, v).then((r) => r);
  };
  return {
    get: async <U>(k: string, id: string, pick?: Only) => {
      const r = await read(`select ${cols(pick)} from fogaril.docs where k = $1 and id = $2`, [k, id]);
      return r[0] ? row<U>(r[0]) : null;
    },
    put: async (k, r) => void (await write(PUT, all(k, r))),
    del: async (k, id) => void (await write("delete from fogaril.docs where k = $1 and id = $2", [k, id])),
    claim: async (k, r) => (await write(`${PUT} where fogaril.docs.a = excluded.a returning id`, all(k, r))).length > 0,
    find: async <U>(k: string, f: Find) => {
      const { where, v } = match(k, f);
      v.push(f.limit ?? 500);
      const r = await read(`select ${cols(f.pick)} from fogaril.docs where ${where} order by n ${f.desc ? "desc" : "asc"}, id limit $${v.length}`, v);
      return r.map((x) => row<U>(x));
    },
    count: async (k, f) => {
      const { where, v } = match(k, f);
      return Number((await read(`select '' as id, '' as w, '' as a, '' as b, count(*) as n, null::jsonb as d from fogaril.docs where ${where}`, v))[0]!.n);
    },
    purge: async (k, f) => {
      const { where, v } = match(k, f);
      await write(`delete from fogaril.docs where ${where}`, v);
    },
  };
}

export class PgStore implements Store {
  private sql: Sql;
  constructor(sql: unknown) {
    this.sql = sql as Sql;
  }
  async tx<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T> {
    return this.sql.begin(async (q) => {
      // el candado sale primero y no se espera: Postgres atiende en orden, así que lo que sigue ya se lee con el turno ganado
      const turn = q.unsafe("select pg_advisory_xact_lock(hashtextextended($1, 77))", [lock]).then(() => undefined);
      const [v] = await Promise.all([fn(over(q)), turn]);
      return v;
    });
  }
  /** Una foto de la base en un instante: no espera al candado ni estorba a quien escribe. */
  async look<T>(_lock: string, fn: (t: Tx) => Promise<T>): Promise<T> {
    return this.sql.begin("isolation level repeatable read read only", (q) => fn(over(q)));
  }
}
