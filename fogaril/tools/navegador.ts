/**
 * Juega la primera sesión en un navegador de verdad, a varios tamaños, y revisa lo que las pruebas de lógica no pueden ver:
 * que la ciudad se vea, que cada botón esté en pantalla y sin nada encima, que ningún texto se corte y que no haya errores.
 *
 *   npm run navegador                     construye y revisa teléfono, teléfono acostado, tableta y computadora
 *   node tools/navegador.ts --fotos dir   además guarda una foto de cada pantalla nueva
 *   node tools/navegador.ts --solo pc     un solo tamaño: tel, acostado, tableta o pc
 *   node tools/navegador.ts --tam 932x430 un tamaño cualquiera
 *   MOTOR=firefox node tools/navegador.ts en Firefox, o con MOTOR=webkit en el motor de Safari
 *
 * Usa el Playwright que haya en la máquina (no es dependencia del juego). Levanta su propio servidor en memoria y lo apaga.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";
import { launch, phone, press, tap } from "./pagina.ts";

const arg = (n: string): string => {
  const i = process.argv.indexOf(n);
  return i > 0 ? (process.argv[i + 1] ?? "") : "";
};
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const FOTOS = arg("--fotos");
const SECS = Number(arg("--segundos") || 70);
const PORT = Number(arg("--puerto") || 8790 + (process.pid % 100));
const SIZES = [
  { id: "tel", w: 390, h: 844, touch: true },
  { id: "acostado", w: 844, h: 390, touch: true },
  { id: "tableta", w: 820, h: 1180, touch: true },
  { id: "pc", w: 1440, h: 900, touch: false },
].filter((s) => !arg("--solo") || arg("--solo").split(",").includes(s.id));
// un tamaño cualquiera: --tam 932x430
const TAM = arg("--tam").split("x").map(Number);
if (TAM.length === 2) SIZES.splice(0, SIZES.length, { id: arg("--tam"), w: TAM[0]!, h: TAM[1]!, touch: TAM[1]! < 900 && TAM[0]! < 1200 });

/** Lo que se ve y qué botón enciende la guía. Corre dentro de la página. */
function look() {
  const q = (x: string): Element | null => document.querySelector(x);
  // un letrero que pasa por debajo de la barra se esconde a propósito
  const vis = (e: Element): boolean => e.getBoundingClientRect().width > 0 && !(e as HTMLButtonElement).disabled && !e.classList.contains("tapado");
  const pick = [".velo", ".final", ".pelea", ".hoja", ".espera", ".yesca", "body"].map((r) => [...document.querySelectorAll(`${r} .guia`)].filter(vis)).find((l) => l.length)?.[0];
  const where = (e: Element): { x: number; y: number; text: string; bad: string } => {
    const r = e.getBoundingClientRect();
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const top = document.elementFromPoint(x, y);
    const off = r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
    const cov = !(top && (e.contains(top) || top.contains(e)));
    return { x, y, text: (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 40), bad: off ? "fuera de la pantalla" : cov ? `tapado por ${top?.className || top?.tagName}` : "" };
  };
  // un texto cortado: sus letras se salen de la caja que las esconde, de la pantalla o de su botón
  const cut: string[] = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const g = document.createRange();
  while (w.nextNode()) {
    const e = w.currentNode.parentElement;
    if (!e || !w.currentNode.textContent?.trim() || !vis(e) || e.closest(".letrero, .oculto, script, style")) continue;
    if (getComputedStyle(e).textOverflow === "ellipsis") continue;
    g.selectNodeContents(w.currentNode);
    const r = g.getBoundingClientRect();
    if (!r.width) continue;
    let box = { left: 0, right: innerWidth };
    for (let x: Element | null = e; x; x = x.parentElement) {
      const o = getComputedStyle(x).overflowX;
      if (o === "auto" || o === "scroll") break;
      if (o === "hidden" || o === "clip") {
        box = x.getBoundingClientRect();
        break;
      }
    }
    // las insignias se asoman de su botón a propósito
    const k = getComputedStyle(e).position === "absolute" ? null : e.closest("button")?.getBoundingClientRect();
    if (r.left < box.left - 1.5 || r.right > box.right + 1.5 || (k && (r.bottom > k.bottom + 3 || r.right > k.right + 1.5))) cut.push(w.currentNode.textContent.trim().slice(0, 40));
  }
  // con letra de menos de 16 px, el iPhone acerca la página entera al tocar un campo
  for (const e of document.querySelectorAll("input:not([type=range]), textarea, select")) if (vis(e) && parseFloat(getComputedStyle(e).fontSize) < 16) cut.push(`campo con letra chica: ${e.getAttribute("aria-label") ?? e.className}`);
  const main = [...document.querySelectorAll(".hoja .pie .btn, .hoja footer .btn, .final .btn, .velo .btn")].filter(vis).map(where).filter((x) => x.bad.startsWith("fuera"));
  return {
    velo: q(".velo h2")?.textContent ?? "", hoja: q(".hoja h2")?.textContent ?? "", final: q(".final h2")?.textContent ?? "",
    pelea: !!q(".pelea"), aim: !!q(".poder[aria-pressed=true]"), talk: !!q(".yesca"), quest: q(".encargo b")?.textContent ?? "",
    // una hoja a medio entrar todavía no está en su lugar
    moving: document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().iterations !== Infinity),
    hit: pick ? where(pick) : null, cut, main, wide: document.documentElement.scrollWidth > innerWidth + 1,
  };
}
/** Qué tan variada es la parte central de una foto: un velo liso de niebla da casi cero. */
async function detail(p: Page): Promise<number> {
  const png = (await p.screenshot({ type: "png" })).toString("base64");
  return p.evaluate(async (src) => {
    const i = new Image();
    i.src = `data:image/png;base64,${src}`;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 160;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(i, i.width * 0.2, i.height * 0.3, i.width * 0.6, i.height * 0.35, 0, 0, 160, 160);
    const d = x.getImageData(0, 0, 160, 160).data;
    let e = 0;
    for (let y = 0; y < 160; y++) for (let k = 1; k < 160; k++) {
      const o = (y * 160 + k) * 4;
      e += Math.abs(d[o]! - d[o - 4]!) + Math.abs(d[o + 1]! - d[o - 3]!) + Math.abs(d[o + 2]! - d[o - 2]!);
    }
    return e / (160 * 159 * 3);
  }, png);
}

async function session(b: Browser, s: (typeof SIZES)[number], sheets: boolean): Promise<string[]> {
  const bad = new Set<string>();
  const c = await b.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, ...phone(s.touch) });
  // sin tarjeta gráfica cada cuadro cuesta mucho: con el ahorro de batería la revisión alcanza a jugar
  await c.addInitScript(() => void (location.protocol === "http:" && localStorage.setItem("fogaril.ahorro", "1")));
  const p = await c.newPage();
  p.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !/GPU stall|WebGL-/.test(m.text())) bad.add(`consola: ${m.text().slice(0, 200)}`);
  });
  p.on("pageerror", (e) => bad.add(`error: ${e.stack?.slice(0, 300)}`));
  p.on("response", (r) => {
    if (r.status() >= 400) bad.add(`${r.status()} ${r.url()}`);
  });
  let n = 0;
  const seen = new Set<string>();
  const photo = async (t: string): Promise<void> => {
    if (!FOTOS || seen.has(t)) return;
    seen.add(t);
    const dir = `${FOTOS}/${s.id}${sheets ? "-hojas" : ""}`;
    mkdirSync(dir, { recursive: true });
    await p.screenshot({ path: `${dir}/${String(++n).padStart(2, "0")}-${t.replace(/[^\p{L}\d-]+/gu, "_").slice(0, 50)}.png` });
  };
  const t0 = Date.now();
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForSelector(".portada", { timeout: 20_000 });
  await photo("portada");
  if (sheets) {
    const why = await press(p, s.touch, ".portada .enlace");
    if (why) bad.add(`«Privacidad y reglas» en la portada: ${why}`);
    await p.waitForTimeout(400);
    const v = await p.evaluate(look);
    if (!v.velo) bad.add("no abrió la hoja de privacidad desde la portada");
    for (const x of v.cut) bad.add(`texto cortado «${x}» en privacidad`);
    for (const x of v.main) bad.add(`botón «${x.text}» ${x.bad} en privacidad`);
    await photo("privacidad");
    const no = await press(p, s.touch, ".velo .btn");
    if (no) bad.add(`«Entendido» en privacidad: ${no}`);
    await p.waitForTimeout(300);
  }
  await p.getByRole("button", { name: "Jugar" }).first().click();
  await p.waitForSelector(".subida", { timeout: 20_000 });
  await p.waitForTimeout(700);
  if (sheets) {
    // quién sube la montaña: los ocho se pueden tocar, y nada se corta
    for (let i = 0; i < 8; i++) {
      const why = await press(p, s.touch, `.gente button:nth-child(${i + 1})`);
      if (why) bad.add(`personaje ${i + 1}: ${why}`);
      await p.waitForTimeout(120);
    }
    const v = await p.evaluate(look);
    for (const x of v.cut) bad.add(`texto cortado «${x}» al escoger personaje`);
    for (const x of v.main) bad.add(`botón «${x.text}» ${x.bad} al escoger personaje`);
    await photo("personaje");
  }
  const up = await press(p, s.touch, ".subida .btn.rojo");
  if (up) bad.add(`«Subir la montaña»: ${up}`);
  await p.waitForSelector(".velo", { timeout: 20_000 });
  if (sheets) {
    await tour(p, s.touch, bad, photo);
    console.log(`${s.id.padEnd(9)} ${s.w}×${s.h}  hojas del menú y mapa  ${((Date.now() - t0) / 1000).toFixed(0)} s  ${bad.size ? `${bad.size} fallas` : "bien"}`);
    await c.close();
    return [...bad].map((x) => `${s.id}: ${x}`);
  }
  const quests = new Set<string>();
  let idle = 0;
  let wait = 0;
  let won = false;
  let fast = false;
  let city = 0;
  while (Date.now() - t0 < SECS * 1000 && quests.size < 9) {
    const v = await p.evaluate(look);
    if (v.moving && ++wait < 12) {
      await p.waitForTimeout(90);
      continue;
    }
    wait = 0;
    const at = v.velo ? `velo ${v.velo}` : v.final ? `final ${v.final}` : v.pelea ? "pelea" : v.hoja ? `hoja ${v.hoja}` : v.talk ? `yesca ${v.quest}` : `ciudad ${v.quest}`;
    if (v.quest) quests.add(v.quest);
    if (v.final === "Victoria") won = true;
    if (v.wide) bad.add(`se desborda a lo ancho en ${at}`);
    for (const x of v.cut) bad.add(`texto cortado «${x}» en ${at}`);
    for (const x of v.main) bad.add(`botón «${x.text}» ${x.bad} en ${at}`);
    await photo(at);
    if (!v.velo && !v.hoja && !v.pelea && !v.talk && !city) {
      await p.waitForTimeout(500);
      city = await detail(p);
      if (city < 4) bad.add(`la ciudad no se ve: detalle ${city.toFixed(1)}, lo normal pasa de 5`);
    }
    if (v.aim) {
      const [x0, y0, x1, y1] = s.w > s.h ? [s.w * 0.6, s.h * 0.42, s.w * 0.66, s.h * 0.55] : [s.w / 2, s.h * 0.34, s.w / 2 + 40, s.h * 0.44];
      await p.mouse.move(x0, y0);
      await p.mouse.down();
      await p.mouse.move(x1, y1, { steps: 4 });
      await p.mouse.up();
      await p.waitForTimeout(700);
      await photo("aliento");
      continue;
    }
    if (v.pelea && !v.final && !fast) {
      fast = true;
      await p.locator('.pelea [aria-label="Velocidad"]').click({ timeout: 4000 }).catch(() => undefined);
      continue;
    }
    if (!v.hit) {
      await p.waitForTimeout(400);
      if (v.hoja && ++idle > 4) {
        idle = 0;
        await p.locator(".hoja [aria-label=Cerrar]").first().click({ timeout: 1500 }).catch(() => undefined);
      }
      continue;
    }
    idle = 0;
    if (v.hit.bad) bad.add(`la guía señala «${v.hit.text}» ${v.hit.bad} en ${at}`);
    await tap(p, s.touch, v.hit.x, v.hit.y);
    await p.waitForTimeout(380);
  }
  if (quests.size < 7) bad.add(`la guía solo llegó a ${quests.size} encargos: ${[...quests].join(", ")}`);
  if (!won) bad.add("no se ganó la primera batalla");
  console.log(`${s.id.padEnd(9)} ${s.w}×${s.h}  ${quests.size} encargos  detalle de la ciudad ${city.toFixed(1)}  ${((Date.now() - t0) / 1000).toFixed(0)} s  ${bad.size ? `${bad.size} fallas` : "bien"}`);
  await c.close();
  return [...bad].map((x) => `${s.id}: ${x}`);
}
/** Todas las hojas del menú, tocándolas como cualquiera. */
async function tour(p: Page, touch: boolean, bad: Set<string>, photo: (t: string) => Promise<void>): Promise<void> {
  /** Cierra lo que haya encima hasta que la barra quede libre. */
  const clear = async (): Promise<void> => {
    for (let i = 0, free = 0; i < 60 && free < 2; i++) {
      free = (await press(p, touch, ".velo .btn, .final .btn, .hoja [aria-label=Cerrar], .yesca .btn.claro")) === "no está" ? free + 1 : 0;
      await p.waitForTimeout(150);
    }
  };
  const open = async (t: string): Promise<boolean> => {
    const why = await press(p, touch, ".abajo button", t);
    if (why) bad.add(`«${t}» de la barra: ${why}`);
    return !why;
  };
  const check = async (t: string): Promise<void> => {
    let v = await p.evaluate(look);
    for (let i = 0; i < 25 && (v.moving || !v.hoja); i++) {
      await p.waitForTimeout(100);
      v = await p.evaluate(look);
    }
    if (!v.hoja) bad.add(`no abrió ${t}`);
    for (const x of v.cut) bad.add(`texto cortado «${x}» en ${t}`);
    for (const x of v.main) bad.add(`botón «${x.text}» ${x.bad} en ${t}`);
    await photo(`hoja ${t}`);
  };
  for (const t of ["Dragona", "Ejército", "Cordada"]) {
    await clear();
    if (await open(t)) await check(t);
  }
  await clear();
  if (!(await open("Más"))) return;
  await p.waitForTimeout(500);
  const items = await p.locator(".hoja .renglon b").allTextContents();
  if (items.length < 6) bad.add(`el menú Más solo trae ${items.length} renglones`);
  // un clic lento, de los de verdad: baja, espera más de un latido y sube
  await clear();
  const slow = await p.evaluate(() => {
    const r = [...document.querySelectorAll(".abajo button")].find((x) => x.textContent?.includes("Ejército"))?.getBoundingClientRect();
    return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  });
  if (slow) {
    await p.mouse.move(slow[0]!, slow[1]!);
    await p.mouse.down();
    await p.waitForTimeout(750);
    await p.mouse.up();
    await p.waitForTimeout(300);
    if (!(await p.evaluate(look)).hoja) bad.add("un clic lento en «Ejército» se pierde");
  }
  for (const t of items) {
    await clear();
    await open("Más");
    await p.waitForTimeout(500);
    const why = await press(p, touch, ".hoja .renglon", t);
    if (why) bad.add(`«${t}» en Más: ${why}`);
    await p.waitForTimeout(200);
    await check(t);
    if (t !== "Ajustes") continue;
    const no = await press(p, touch, ".hoja .btn", "Privacidad");
    if (no) bad.add(`«Privacidad y reglas» en Ajustes: ${no}`);
    await p.waitForTimeout(300);
    await check("Privacidad y reglas");
  }
  await clear();
  if (await open("Mapa")) {
    await p.waitForTimeout(1200);
    const d = await detail(p);
    if (d < 2) bad.add(`el mapa no se ve: detalle ${d.toFixed(1)}`);
    await photo("mapa");
  }
}

if (!existsSync(`${ROOT}dist/index.html`)) {
  console.error("Falta construir el juego: npm run build");
  process.exit(2);
}
const srv = spawn(process.execPath, ["src/server/node.ts"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATABASE_URL: "", DATA_FILE: "" }, stdio: ["ignore", "pipe", "inherit"] });
let code = 1;
try {
  await new Promise<void>((ok, no) => {
    srv.stdout.once("data", () => ok());
    srv.once("exit", () => no(new Error("el servidor no arrancó")));
  });
  const b = await launch();
  // de tres en tres: más a la vez y los cuadros no alcanzan ni para tocar un botón
  const jobs = SIZES.flatMap((s) => [false, true].map((x) => () => session(b, s, x).catch((e: Error) => [`${s.id}: se detuvo: ${e.message.split("\n")[0]}`])));
  const out: string[] = [];
  await Promise.all([0, 1, 2].map(async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) out.push(...(await j()));
  }));
  await b.close();
  for (const x of out) console.log(`  ✗ ${x}`);
  code = out.length ? 1 : 0;
} finally {
  srv.kill();
}
process.exit(code);
