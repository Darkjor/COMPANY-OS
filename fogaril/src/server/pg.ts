/** Almacén sobre Postgres. Un candado por mundo mantiene el orden aunque haya varios servidores. */
import type { Find, Row, Store, Tx } from "./store.ts";

interface Sql {
  (s: TemplateStringsArray, ...v: unknown[]): Promise<Record<string, unknown>[]>;
  unsafe(q: string, v?: unknown[]): Promise<Record<string, unknown>[]>;
  begin<T>(fn: (t: Sql) => Promise<T>): Promise<T>;
}
const row = <T>(x: Record<string, unknown>): Row<T> => ({ id: x.id as string, w: x.w as string, a: x.a as string, b: x.b as string, n: Number(x.n), d: (typeof x.d === "string" ? JSON.parse(x.d) : x.d) as T });

export class PgStore implements Store {
  private sql: Sql;
  constructor(sql: unknown) {
    this.sql = sql as Sql;
  }
  async tx<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T> {
    return this.sql.begin(async (q) => {
      await q.unsafe("select pg_advisory_xact_lock(hashtextextended($1, 77))", [lock]);
      const t: Tx = {
        get: async <U>(k: string, id: string) => {
          const r = await q.unsafe("select id, w, a, b, n, d from fogaril.docs where k = $1 and id = $2", [k, id]);
          return r[0] ? row<U>(r[0]) : null;
        },
        put: async (k, r) => {
          await q.unsafe(
            "insert into fogaril.docs (k, id, w, a, b, n, d) values ($1, $2, $3, $4, $5, $6, $7::text::jsonb) on conflict (k, id) do update set w = excluded.w, a = excluded.a, b = excluded.b, n = excluded.n, d = excluded.d",
            [k, r.id, r.w, r.a, r.b, Math.round(r.n), JSON.stringify(r.d)],
          );
        },
        del: async (k, id) => {
          await q.unsafe("delete from fogaril.docs where k = $1 and id = $2", [k, id]);
        },
        find: async <U>(k: string, f: Find) => {
          const v: unknown[] = [k];
          let where = "k = $1";
          const add = (s: string, x: unknown): void => {
            v.push(x);
            where += ` and ${s.replace("?", `$${v.length}`)}`;
          };
          if (f.w !== undefined) add("w = ?", f.w);
          if (Array.isArray(f.a)) add("a = any(?::text[])", f.a);
          else if (f.a !== undefined) add("a = ?", f.a);
          if (f.b !== undefined) add("b = ?", f.b);
          if (f.min !== undefined) add("n >= ?", Math.round(f.min));
          if (f.max !== undefined) add("n <= ?", Math.round(f.max));
          v.push(f.limit ?? 500);
          const r = await q.unsafe(`select id, w, a, b, n, d from fogaril.docs where ${where} order by n ${f.desc ? "desc" : "asc"}, id limit $${v.length}`, v);
          return r.map((x) => row<U>(x));
        },
      };
      return fn(t);
    });
  }
}
