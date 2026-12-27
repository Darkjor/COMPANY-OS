/**
 * Almacén de documentos con transacciones. El mismo juego corre sobre memoria (pruebas, práctica en el navegador) o
 * sobre Postgres. Cada documento tiene unas pocas columnas para buscar (w, a, b, n) y el resto va en JSON.
 */
export interface Row<T = unknown> { id: string; w: string; a: string; b: string; n: number; d: T }
export interface Find { w?: string; a?: string | string[]; b?: string; min?: number; max?: number; desc?: boolean; limit?: number }
export interface Tx {
  get<T>(k: string, id: string): Promise<Row<T> | null>;
  put<T>(k: string, r: Row<T>): Promise<void>;
  del(k: string, id: string): Promise<void>;
  find<T>(k: string, f: Find): Promise<Row<T>[]>;
}
export interface Store {
  /** Ejecuta fn a solas para ese candado; si falla, no queda nada escrito. */
  tx<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T>;
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export class MemStore implements Store {
  data = new Map<string, Map<string, Row>>();
  private locks = new Map<string, Promise<unknown>>();
  onSave: (() => void) | null = null;

  dump(): string {
    return JSON.stringify([...this.data].map(([k, m]) => [k, [...m.values()]]));
  }
  load(s: string): void {
    this.data = new Map((JSON.parse(s) as [string, Row[]][]).map(([k, l]) => [k, new Map(l.map((r) => [r.id, r]))]));
  }
  async tx<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T> {
    const prev = this.locks.get(lock) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(async () => {
      const w = new Map<string, Row | null>();
      const kind = (k: string): Map<string, Row> => {
        let m = this.data.get(k);
        if (!m) this.data.set(k, (m = new Map()));
        return m;
      };
      const t: Tx = {
        get: async <U>(k: string, id: string) => {
          const o = w.get(`${k}\n${id}`);
          const r = o === undefined ? kind(k).get(id) : o;
          return r ? (copy(r) as Row<U>) : null;
        },
        put: async (k, r) => void w.set(`${k}\n${r.id}`, copy(r) as Row),
        del: async (k, id) => void w.set(`${k}\n${id}`, null),
        find: async <U>(k: string, f: Find) => {
          const all = new Map(kind(k));
          for (const [key, r] of w) {
            const i = key.indexOf("\n");
            if (key.slice(0, i) !== k) continue;
            if (r) all.set(r.id, r);
            else all.delete(key.slice(i + 1));
          }
          const as = f.a === undefined ? null : Array.isArray(f.a) ? new Set(f.a) : new Set([f.a]);
          const out = [...all.values()].filter((r) => (f.w === undefined || r.w === f.w) && (!as || as.has(r.a)) && (f.b === undefined || r.b === f.b) && (f.min === undefined || r.n >= f.min) && (f.max === undefined || r.n <= f.max));
          out.sort((x, y) => (f.desc ? y.n - x.n : x.n - y.n) || (x.id < y.id ? -1 : 1));
          return copy(out.slice(0, f.limit ?? 500)) as Row<U>[];
        },
      };
      const v = await fn(t);
      for (const [key, r] of w) {
        const i = key.indexOf("\n");
        if (r) kind(key.slice(0, i)).set(r.id, r);
        else kind(key.slice(0, i)).delete(key.slice(i + 1));
      }
      if (w.size) this.onSave?.();
      return v;
    });
    this.locks.set(lock, run);
    try {
      return await run;
    } finally {
      if (this.locks.get(lock) === run) this.locks.delete(lock);
    }
  }
}
