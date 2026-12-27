/**
 * Almacén de documentos con transacciones. El mismo juego corre sobre memoria (pruebas, práctica en el navegador) o
 * sobre Postgres. Cada documento tiene unas pocas columnas para buscar (w, a, b, n) y el resto va en JSON.
 */
export interface Row<T = unknown> { id: string; w: string; a: string; b: string; n: number; d: T }
/**
 * Lo único que se trae de cada documento: nombre → camino, como «c.b.fortaleza», o el elemento de una lista que es de cierta persona.
 * Lo que no se va a usar no viaja desde la base. La fila llega sin sus columnas w, a y b.
 */
export type Only = Record<string, string | { in: string; uid: string }>;
export interface Find {
  w?: string; a?: string | string[]; /** Todo menos lo que tenga esto en la columna a. */ not?: string; b?: string | string[]; min?: number; max?: number; desc?: boolean; limit?: number;
  pick?: Only;
}
export interface Tx {
  get<T>(k: string, id: string, pick?: Only): Promise<Row<T> | null>;
  put<T>(k: string, r: Row<T>): Promise<void>;
  del(k: string, id: string): Promise<void>;
  find<T>(k: string, f: Find): Promise<Row<T>[]>;
  /** Cuántos cumplen, sin traer ninguno. */
  count(k: string, f: Omit<Find, "desc" | "limit" | "pick">): Promise<number>;
  /** Borra de un golpe todo lo que cumple, sin traerlo. */
  purge(k: string, f: Omit<Find, "desc" | "limit">): Promise<void>;
  /** Aparta un id que debe ser único en todos los mundos (los nombres). Falso si ya es de otra persona (columna a). */
  claim<T>(k: string, r: Row<T>): Promise<boolean>;
}
export interface Store {
  /** Ejecuta fn a solas para ese candado; si falla, no queda nada escrito. */
  tx<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T>;
  /** Solo mirar: una foto fija y coherente. No hace fila si el almacén sabe tomarla; escribir ahí es un error. */
  look<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T>;
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const inside = (d: unknown, path: string): unknown => path.split(".").reduce<unknown>((x, y) => (x as Record<string, unknown> | null | undefined)?.[y], d);
const picked = <T>(r: Row<T>, p: Only): Row<T> => ({
  ...r, w: "", a: "", b: "",
  d: Object.fromEntries(Object.entries(p).map(([k, x]) => [k, typeof x === "string" ? inside(r.d, x) : (inside(r.d, x.in) as { uid: string }[] | undefined)?.find((y) => y.uid === x.uid)])) as T,
});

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
  look<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T> {
    return this.tx(lock, fn);
  }
  async tx<T>(lock: string, fn: (t: Tx) => Promise<T>): Promise<T> {
    const prev = this.locks.get(lock) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(async () => {
      const w = new Map<string, Row | null>();
      const mine: [string, string][] = [];
      const kind = (k: string): Map<string, Row> => {
        let m = this.data.get(k);
        if (!m) this.data.set(k, (m = new Map()));
        return m;
      };
      /** Lo guardado más lo que esta transacción ya escribió, sin copiarlo. */
      const seek = (k: string, f: Find): Row[] => {
        const all = new Map(kind(k));
        for (const [key, r] of w) {
          const i = key.indexOf("\n");
          if (key.slice(0, i) !== k) continue;
          if (r) all.set(r.id, r);
          else all.delete(key.slice(i + 1));
        }
        const set = (x: string | string[] | undefined): Set<string> | null => (x === undefined ? null : new Set(Array.isArray(x) ? x : [x]));
        const [as, bs] = [set(f.a), set(f.b)];
        const out = [...all.values()].filter((r) => (f.w === undefined || r.w === f.w) && (!as || as.has(r.a)) && (f.not === undefined || r.a !== f.not) && (!bs || bs.has(r.b)) && (f.min === undefined || r.n >= f.min) && (f.max === undefined || r.n <= f.max));
        out.sort((x, y) => (f.desc ? y.n - x.n : x.n - y.n) || (x.id < y.id ? -1 : 1));
        return out.slice(0, f.limit ?? 500);
      };
      const t: Tx = {
        get: async <U>(k: string, id: string, pick?: Only) => {
          const o = w.get(`${k}\n${id}`);
          const r = o === undefined ? kind(k).get(id) : o;
          return r ? (copy(pick ? picked(r, pick) : r) as Row<U>) : null;
        },
        put: async (k, r) => void w.set(`${k}\n${r.id}`, copy(r) as Row),
        del: async (k, id) => void w.set(`${k}\n${id}`, null),
        claim: async (k, r) => {
          const had = w.get(`${k}\n${r.id}`) ?? kind(k).get(r.id);
          if (had && had.a !== r.a) return false;
          // se escribe ya, sin esperar el final: así lo ven los demás mundos
          if (!kind(k).has(r.id)) mine.push([k, r.id]);
          kind(k).set(r.id, copy(r) as Row);
          w.set(`${k}\n${r.id}`, copy(r) as Row);
          return true;
        },
        find: async <U>(k: string, f: Find) => {
          const l = seek(k, f);
          return copy(f.pick ? l.map((r) => picked(r, f.pick!)) : l) as Row<U>[];
        },
        count: async (k, f) => seek(k, { ...f, limit: Infinity }).length,
        purge: async (k, f) => {
          for (const r of seek(k, { ...f, limit: Infinity })) w.set(`${k}\n${r.id}`, null);
        },
      };
      let v: T;
      try {
        v = await fn(t);
      } catch (e) {
        for (const [k, id] of mine) kind(k).delete(id);
        throw e;
      }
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
