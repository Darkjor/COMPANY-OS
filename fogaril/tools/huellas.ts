/** Huellas que se calculan solas al construir: la de las reglas (src/core) y la de cada imagen (public/arte). Nadie tiene que acordarse de subir un número. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const at = (p: string): string => join(dirname(fileURLToPath(import.meta.url)), "..", p);

/**
 * El navegador y el servidor pelean la misma batalla por separado, así que deben jugar con las mismas reglas. Si las huellas no son
 * iguales, quien tiene la pestaña abierta desde antes de una actualización ve el aviso de recargar.
 */
export function reglas(): string {
  const h = createHash("sha256");
  const dir = at("src/core/");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts")).sort()) h.update(f).update(readFileSync(dir + f, "utf8").replace(/\r\n/g, "\n"));
  return h.digest("hex").slice(0, 10);
}
/** Cada imagen lleva su huella en la dirección: el navegador la guarda para siempre y solo vuelve a bajar la que cambió. */
export function arte(): Record<string, string> {
  const out: Record<string, string> = {};
  const dir = at("public/arte/");
  for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()) {
    if (f.endsWith(".webp")) out[f.replace(/\\/g, "/").slice(0, -5)] = createHash("sha256").update(readFileSync(dir + f)).digest("hex").slice(0, 6);
  }
  return out;
}
