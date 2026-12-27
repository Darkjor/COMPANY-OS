/** Lo que comparten las revisiones en un navegador de verdad. */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";

type Motor = "chromium" | "firefox" | "webkit";
/**
 * Con qué navegador se revisa. MOTOR=firefox o MOTOR=webkit (el de Safari) usan los de Playwright: npx playwright install firefox webkit.
 * Con NAVEGADOR=<ruta>, un Firefox cualquiera que ya esté en la máquina; sin pantalla, se corre con xvfb-run delante.
 */
export const MOTOR = (process.env.MOTOR || "chromium") as Motor;
/** Solo Chromium sabe hacerse pasar por teléfono: en los demás el tamaño es el mismo, pero se toca con el ratón. */
export const phone = (touch: boolean): { hasTouch?: boolean; isMobile?: boolean } => (MOTOR === "chromium" ? { hasTouch: touch, isMobile: touch } : {});
export const tap = (p: Page, touch: boolean, x: number, y: number): Promise<void> => (touch && MOTOR === "chromium" ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));

export function launch(): Promise<Browser> {
  const p = playwright()[MOTOR];
  // sin tarjeta gráfica, que dibuje el procesador
  if (MOTOR === "chromium") return p.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  if (MOTOR === "webkit") return p.launch({});
  const exe = process.env.NAVEGADOR;
  return p.launch({ ...(exe ? { channel: "moz-firefox", executablePath: exe, headless: false } : {}), firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disabled": false } });
}

export function playwright(): Record<Motor, { launch(o: object): Promise<Browser> }> {
  for (const from of [fileURLToPath(new URL("../package.json", import.meta.url)), "/"]) {
    try {
      return createRequire(from)("playwright") as never;
    } catch {
      /* se prueba el siguiente lugar */
    }
  }
  console.error(`Falta Playwright en esta máquina. Instálalo fuera del juego: npm i -g playwright && npx playwright install ${MOTOR}`);
  process.exit(2);
}

/** Busca un botón por lo que dice, espera a que deje de moverse y lo toca como un dedo: por su lugar en la pantalla. Devuelve qué estorba, si algo. */
export async function press(p: Page, touch: boolean, sel: string, text = ""): Promise<string> {
  const r = await p.evaluate(async ([sel, text]) => {
    const e = [...document.querySelectorAll(sel!)].find((x) => x.getBoundingClientRect().width > 0 && (!text || (x.querySelector("b")?.textContent ?? x.textContent ?? "").trim().startsWith(text)));
    if (!e) return null;
    e.scrollIntoView({ block: "nearest" });
    let b = e.getBoundingClientRect();
    // una hoja que todavía va subiendo no se alcanza a tocar
    for (let k = 0; k < 40; k++) {
      await new Promise((f) => (requestAnimationFrame(f), setTimeout(f, 90)));
      const c = e.getBoundingClientRect();
      const still = Math.abs(c.x - b.x) + Math.abs(c.y - b.y) < 0.5;
      b = c;
      if (still) break;
    }
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    const top = document.elementFromPoint(x, y);
    return { x, y, by: top && (e.contains(top) || top.contains(e)) ? "" : `tapado por ${top?.className || top?.tagName || "nada: está fuera de la pantalla"}` };
  }, [sel, text]);
  if (!r) return "no está";
  if (r.by) return r.by;
  await tap(p, touch, r.x, r.y);
  return "";
}
