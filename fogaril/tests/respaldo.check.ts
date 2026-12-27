import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { guarda, lee, regresa } from "../tools/respaldo.ts";
import { PG, Player, sql } from "./mesa.ts";

/* Solo sobre Postgres: DATABASE_URL=postgres://…/prueba npx vitest run tests/respaldo.check.ts */
describe.skipIf(!PG)("la copia de seguridad", () => {
  const dir = mkdtempSync(join(tmpdir(), "fogaril-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const todo = async (): Promise<string> => JSON.stringify(await sql!`select k, id, w, a, b, n::text as n, d from fogaril.docs order by k, id`);
  const gente = async (n: number): Promise<Player[]> => {
    const l: Player[] = [];
    for (let i = 0; i < n; i++) l.push(await new Player().join());
    await l[0]!.do("say", { text: "Dijo \"sube\" \\ y subió 🐉 'sin' $1" });
    return l;
  };
  it("guarda todo y lo regresa idéntico, y la gente entra con su misma llave", async () => {
    const [ana] = await gente(12);
    const f = join(dir, "a.jsonl.gz");
    const antes = await todo();
    const c = await guarda(sql!, f);
    expect(c.ciudades).toBeGreaterThanOrEqual(12); // las de la gente y las del propio mundo
    expect(antes).toContain("🐉");
    expect(c.total).toBeGreaterThan(24);
    expect(await lee(f)).toEqual(c);
    await sql!`delete from fogaril.docs`;
    expect((await ana!.do("sync")).err).toBeDefined();
    expect(await regresa(sql!, f)).toEqual(c);
    expect(await todo()).toBe(antes);
    expect((await ana!.do("sync")).err).toBeUndefined();
    expect(ana!.s.me.uid).toBeTruthy();
  });
  it("no pisa una base con gente, salvo que se pida", async () => {
    await gente(2);
    const f = join(dir, "b.jsonl.gz");
    await guarda(sql!, f);
    const antes = await todo();
    await gente(1);
    const luego = await todo();
    await expect(regresa(sql!, f)).rejects.toThrow("--encima");
    expect(await todo()).toBe(luego);
    await regresa(sql!, f, true);
    expect(await todo()).toBe(antes);
  });
  it("un archivo cortado o ajeno no entra, y la base queda como estaba", async () => {
    await gente(3);
    const f = join(dir, "c.jsonl.gz");
    await guarda(sql!, f);
    const antes = await todo();
    const b = readFileSync(f);
    writeFileSync(f, b.subarray(0, b.length - 60));
    await expect(regresa(sql!, f, true)).rejects.toThrow();
    writeFileSync(f, "hola");
    await expect(regresa(sql!, f, true)).rejects.toThrow("No pude leer");
    await expect(regresa(sql!, join(dir, "no-existe.gz"), true)).rejects.toThrow("No pude leer");
    expect(await todo()).toBe(antes);
  });
});
