/** Lo que comparten las revisiones en un navegador de verdad. */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";

/** Dibuja sin tarjeta gráfica. */
export const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

export function playwright(): { chromium: { launch(o: object): Promise<Browser> } } {
  for (const from of [fileURLToPath(new URL("../package.json", import.meta.url)), "/"]) {
    try {
      return createRequire(from)("playwright") as never;
    } catch {
      /* se prueba el siguiente lugar */
    }
  }
  console.error("Falta Playwright en esta máquina. Instálalo fuera del juego: npm i -g playwright && npx playwright install chromium");
  process.exit(2);
}

/** Busca un botón por lo que dice y lo toca como un dedo: por su lugar en la pantalla. Devuelve qué estorba, si algo. */
export async function press(p: Page, touch: boolean, sel: string, text = ""): Promise<string> {
  const r = await p.evaluate(([sel, text]) => {
    const e = [...document.querySelectorAll(sel!)].find((x) => x.getBoundingClientRect().width > 0 && (!text || (x.querySelector("b")?.textContent ?? x.textContent ?? "").trim().startsWith(text)));
    if (!e) return null;
    e.scrollIntoView({ block: "nearest" });
    const b = e.getBoundingClientRect();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    const top = document.elementFromPoint(x, y);
    return { x, y, by: top && (e.contains(top) || top.contains(e)) ? "" : `tapado por ${top?.className || top?.tagName || "nada: está fuera de la pantalla"}` };
  }, [sel, text]);
  if (!r) return "no está";
  if (r.by) return r.by;
  await (touch ? p.touchscreen.tap(r.x, r.y) : p.mouse.click(r.x, r.y));
  return "";
}
