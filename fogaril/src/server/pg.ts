/** Almacén sobre Postgres. Un candado por mundo mantiene el orden aunque haya varios servidores. */
import type { Find, Row, Store, Tx } from "./store.ts";

interface Sql {
  unsafe(q: string, v?: unknown[]): Promise<Record<string, unknown>[]>;
  begin<T>(fn: (t: Sql) => Promise<T>): Promise<T>;
  begin<T>(how: string, fn: (t: Sql) => Promise<T>): Promise<T>;
}
const row = <T>(x: Record<string, unknown>): Row<T> => ({ id: x.id as string, w: x.w as string, a: x.a as string, b: x.b as string, n: Number(x.n), d: (typeof x.d === "string" ? JSON.parse(x.d) : x.d) as T });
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
  if (f.min !== undefined) add("n >= ?", Math.round(f.min));
  if (f.max !== undefined) add("n <= ?", Math.round(f.max));
  return { where, v };
}

/** Lo que se trae de cada documento. Los nombres y caminos los pone el código, nunca quien pide; aun así se revisan. */
function cols(p: Find["pick"]): string {
  if (!p) return COLS;
  const l = Object.entries(p).map(([k, path]) => {
    if (!/^\w+$/.test(k) || !/^[\w.]+$/.test(path)) throw new Error(`Camino mal escrito: ${path}`);
    return `'${k}', d #> '{${path.replaceAll(".", ",")}}'`;
  });
  return `id, w, a, b, n, jsonb_strip_nulls(jsonb_build_object(${l.join(", ")})) as d`;
}

/** Las consultas que se piden juntas (Promise.all) viajan juntas: con la base lejos, eso es lo que más tiempo ahorra. */
const over = (q: Sql): Tx => ({
  get: async <U>(k: string, id: string) => {
    const r = await q.unsafe(`select ${COLS} from fogaril.docs where k = $1 and id = $2`, [k, id]);
    return r[0] ? row<U>(r[0]) : null;
  },
  put: async (k, r) => void (await q.unsafe(PUT, all(k, r))),
  del: async (k, id) => void (await q.unsafe("delete from fogaril.docs where k = $1 and id = $2", [k, id])),
  claim: async (k, r) => (await q.unsafe(`${PUT} where fogaril.docs.a = excluded.a returning id`, all(k, r))).length > 0,
  find: async <U>(k: string, f: Find) => {
    const { where, v } = match(k, f);
    v.push(f.limit ?? 500);
    const r = await q.unsafe(`select ${cols(f.pick)} from fogaril.docs where ${where} order by n ${f.desc ? "desc" : "asc"}, id limit $${v.length}`, v);
    return r.map((x) => row<U>(x));
  },
  purge: async (k, f) => {
    const { where, v } = match(k, f);
    await q.unsafe(`delete from fogaril.docs where ${where}`, v);
  },
});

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
