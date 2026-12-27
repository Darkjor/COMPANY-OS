/**
 * Tres personas de verdad en el mismo mundo, cada una en su navegador: teléfono, computadora y tableta. Se invitan, fundan una Cordada,
 * platican, se mandan refuerzos, una ataca a otra y dos le pegan a Nácar. Se toca la pantalla, no la API.
 *
 *   npm run varios                     construye y corre todo
 *   node tools/varios.ts --fotos dir   guarda una foto de cada paso
 *
 * El servidor vive aquí mismo, en memoria: así se puede adelantar el reloj de los viajes y dar tropa sin esperar días.
 */
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "playwright";
import type { CityDoc, MarchDoc } from "../src/server/game.ts";
import { serve } from "../src/server/node.ts";
import { MemStore } from "../src/server/store.ts";
import { cuentas } from "./cuentas.ts";
import { launch, phone, press } from "./pagina.ts";

const i = process.argv.indexOf("--fotos");
const FOTOS = i > 0 ? process.argv[i + 1]! : "";
const PORT = 8890 + (process.pid % 90);
const URL0 = `http://127.0.0.1:${PORT}/`;
if (!existsSync(fileURLToPath(new URL("../dist/index.html", import.meta.url)))) {
  console.error("Falta construir el juego: npm run build");
  process.exit(2);
}
const store = new MemStore();
const bad: string[] = [];
const t0 = Date.now();

class Persona {
  p!: Page;
  uid = "";
  name: string;
  w: number;
  h: number;
  touch: boolean;
  constructor(name: string, w: number, h: number, touch: boolean) {
    Object.assign(this, { name, w, h, touch });
    this.name = name;
    this.w = w;
    this.h = h;
    this.touch = touch;
  }
  async open(b: Browser, url = URL0): Promise<this> {
    const c = await b.newContext({ viewport: { width: this.w, height: this.h }, deviceScaleFactor: 1, ...phone(this.touch) });
    await c.addInitScript(() => void (location.protocol === "http:" && localStorage.setItem("fogaril.ahorro", "1")));
    this.p = await c.newPage();
    this.p.on("console", (m) => {
      if (["error", "warning"].includes(m.type()) && !/GPU stall|WebGL-/.test(m.text())) bad.push(`${this.name}, consola: ${m.text().slice(0, 200)}`);
    });
    this.p.on("pageerror", (e) => bad.push(`${this.name}, error: ${e.stack?.slice(0, 300)}`));
    this.p.on("response", (r) => {
      if (r.status() >= 400) bad.push(`${this.name}: ${r.status()} ${r.url()}`);
    });
    await this.p.goto(url);
    await this.p.waitForSelector(".portada", { timeout: 20_000 });
    return this;
  }
  /** Entra y se salta los primeros días: ciudad crecida, tropa, dragona y la guía ya terminada. */
  async enter(): Promise<void> {
    await this.tap(".portada .btn.rojo", "Jugar");
    await this.tap(".subida .btn.rojo", "Subir la montaña");
    await this.see(".velo, .hoja, .abajo");
    const k = await this.p.evaluate(() => localStorage.getItem("fogaril.llave") ?? "");
    this.uid = k.split(".")[1]!;
    await this.edit((d) => {
      const c = d.c;
      d.name = this.name;
      for (const x in c.b) c.b[x as keyof typeof c.b] = 9;
      Object.assign(c.troops, { porteador: 120, recluta: 400, arquero: 1300, alabardero: 260, caballero: 80, mago: 90, minotauro: 24 });
      Object.assign(c.dragon, { born: true, name: "Ascua", lvl: 12, line: "tormenta", hp: 1, xp: 3000 });
      Object.assign(c.bag, { com: 90_000, mad: 90_000, pie: 60_000, hie: 40_000, asc: 400 });
      c.quest = 60;
      c.shield = 0;
    });
    await store.tx("trampa", async (t) => {
      await t.put("nam", { id: this.name.toLowerCase(), w: "", a: this.uid, b: "", n: 0, d: {} });
    });
    await this.p.goto(URL0);
    await this.see(".abajo");
    await this.clear();
  }
  edit(fn: (d: CityDoc) => void): Promise<void> {
    return store.tx("trampa", async (t) => {
      const r = (await t.get<CityDoc>("cty", this.uid))!;
      fn(r.d);
      await t.put("cty", r);
    });
  }
  /** Espera a que el botón exista y lo toca con el dedo o el ratón. */
  async tap(sel: string, text = ""): Promise<void> {
    let why = "";
    for (let k = 0; k < 50; k++) {
      why = await press(this.p, this.touch, sel, text);
      if (!why) return void (await this.p.waitForTimeout(350));
      await this.p.waitForTimeout(160);
    }
    throw new Error(`${this.name} no pudo tocar «${text || sel}»: ${why}`);
  }
  /** Espera a ver algo escrito en la pantalla. */
  async see(sel: string, text = "", secs = 12): Promise<void> {
    const end = Date.now() + secs * 1000;
    let last = "";
    while (Date.now() < end) {
      last = await this.p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent ?? "").join(" | "), sel);
      if (text ? last.includes(text) : last) return;
      if (!text && (await this.p.locator(sel).count())) return;
      await this.p.waitForTimeout(200);
    }
    throw new Error(`${this.name} no ve «${text || sel}». En su lugar: ${last.slice(0, 160) || "nada"}`);
  }
  async fill(label: string, v: string): Promise<void> {
    await this.p.evaluate(([label, v]) => {
      const e = [...document.querySelectorAll("input")].find((x) => x.getAttribute("aria-label") === label || x.closest("label")?.textContent?.trim().startsWith(label!))!;
      e.focus();
      e.value = v!;
      e.dispatchEvent(new Event("input", { bubbles: true }));
    }, [label, v]);
    await this.p.waitForTimeout(120);
  }
  /** Cierra lo que haya abierto. */
  async clear(): Promise<void> {
    for (let k = 0, free = 0; k < 40 && free < 2; k++) {
      free = (await press(this.p, this.touch, ".velo .btn, .final .btn, .hoja [aria-label=Cerrar], .yesca .btn.claro")) === "no está" ? free + 1 : 0;
      await this.p.waitForTimeout(150);
    }
  }
  /** Le pregunta al servidor ya, sin esperar los quince segundos. */
  async wake(): Promise<void> {
    await this.p.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));
    await this.p.waitForTimeout(500);
  }
  /** Lo que está viajando llega en un segundo. */
  async land(): Promise<void> {
    await store.tx("trampa", async (t) => {
      for (const x of await t.find<MarchDoc>("mar", { a: this.uid })) if (x.d.st === "go") await t.put("mar", { ...x, n: Date.now() + 1000, d: { ...x.d, t1: Date.now() + 1000 } });
    });
    await this.p.waitForTimeout(1400);
    await this.wake();
  }
}

let n = 0;
async function step(what: string, ps: Persona[], fn: () => Promise<void>): Promise<void> {
  const t = Date.now();
  let err = "";
  try {
    await fn();
  } catch (e) {
    err = (e as Error).message.split("\n")[0]!;
    bad.push(err);
  }
  n++;
  if (FOTOS) {
    mkdirSync(FOTOS, { recursive: true });
    for (const x of ps) await x.p.screenshot({ path: `${FOTOS}/${String(n).padStart(2, "0")}-${x.name}.png` });
  }
  console.log(`${err ? "✗" : "✓"} ${what}  ${((Date.now() - t) / 1000).toFixed(1)} s${err ? `\n    ${err}` : ""}`);
}
const ana = new Persona("Ana", 390, 844, true);
const beto = new Persona("Beto", 1280, 800, false);
const caro = new Persona("Caro", 820, 1180, true);

const srv = serve(store, PORT);
let code = 1;
try {
  const b = await launch();
  let link = "";
  await step("Ana entra y saca su enlace para invitar", [ana], async () => {
    await ana.open(b);
    await ana.enter();
    await ana.tap(".abajo button", "Cordada");
    await ana.tap(".hoja [role=tab]", "Fundar");
    await ana.fill("Nombre", "Cuerda de Ana");
    await ana.fill("Siglas", "ANA");
    await ana.tap(".hoja .btn.rojo", "Fundar");
    await ana.see(".hoja h2", "Cuerda de Ana");
    await ana.tap(".hoja .btn", "Invitar");
    link = await ana.p.evaluate(() => document.querySelector<HTMLInputElement>('input[aria-label="Enlace para invitar"]')?.value ?? "");
    if (!link.includes("?con=m1.")) throw new Error(`el enlace de Ana no sirve: ${link}`);
  });
  await step("Beto abre el enlace, llega al mundo de Ana y entra a su Cordada", [beto, ana], async () => {
    await beto.open(b, link);
    await beto.see(".portada .invita");
    if ((await beto.p.evaluate(() => location.search)) !== "") throw new Error("el enlace se quedó en la dirección");
    await beto.enter();
    await beto.tap(".abajo button", "Cordada");
    await beto.see(".hoja .renglon", "quien te invitó");
    await beto.tap(".hoja .btn.rojo", "Entrar");
    await beto.see(".hoja h2", "Cuerda de Ana");
    await ana.tap(".hoja [aria-label=Atrás], .hoja [aria-label=Cerrar]");
    await ana.clear();
    await ana.wake();
    await ana.tap(".abajo button", "Cordada");
    await ana.see(".hoja .renglon", "Beto");
  });
  await step("Se escriben y el otro lo lee", [ana, beto], async () => {
    await beto.tap(".hoja [role=tab]", "Charla");
    await beto.fill("Mensaje", "Ya llegué. ¿Quién necesita gente?");
    await beto.tap(".hoja [aria-label=Enviar]");
    await beto.see(".mensaje.mio", "Ya llegué");
    await ana.tap(".hoja [role=tab]", "Charla");
    await ana.see(".mensaje", "¿Quién necesita gente?");
    await ana.fill("Mensaje", "Yo. Caro me trae ganas.");
    await ana.tap(".hoja [aria-label=Enviar]");
    await beto.see(".mensaje", "Caro me trae ganas");
  });
  await step("Beto le manda refuerzos a Ana desde la lista de la Cordada", [ana, beto], async () => {
    await beto.tap(".hoja [role=tab]", "Gente");
    await beto.tap(".hoja .carta .renglon", "Ana");
    await beto.tap(".hoja .btn", "Ver su ciudad");
    await beto.see(".hoja h2", "Ana");
    await beto.tap(".hoja .btn.rojo", "Mandar refuerzo");
    await beto.tap(".hoja .btn", "Todos");
    await beto.tap(".hoja .btn.rojo", "Salir");
    await beto.land();
    await ana.clear();
    await ana.wake();
    await ana.tap(".abajo button", "Ejército");
    await ana.see(".hoja", "Vinieron a ayudarte");
    await ana.see(".hoja", "Beto");
  });
  await step("Caro busca a Ana por su nombre y le suelta un halcón", [caro], async () => {
    await caro.open(b);
    await caro.enter();
    await caro.tap(".abajo button", "Mapa");
    await caro.tap('[aria-label="Buscar en el mapa"]');
    await caro.tap(".hoja .opcion", "Alguien");
    await caro.fill("Su nombre completo", "ana");
    await caro.tap(".hoja .btn.rojo", "Buscar");
    await caro.see(".hoja h2", "Ana");
    await caro.tap(".hoja .btn.verde", "Halcón");
    await caro.land();
  });
  await step("Caro ataca y Ana lo ve venir", [ana, caro], async () => {
    await caro.clear();
    await caro.tap('[aria-label="Buscar en el mapa"]');
    await caro.tap(".hoja .opcion", "Alguien");
    await caro.fill("Su nombre completo", "Ana");
    await caro.tap(".hoja .btn.rojo", "Buscar");
    await caro.tap(".hoja .btn.rojo", "Atacar");
    await caro.see(".hoja .enfrente", "Sirven más");
    await caro.tap(".hoja .btn", "Todos");
    await caro.tap(".hoja .btn.rojo", "Salir");
    await ana.clear();
    await ana.wake();
    await ana.see(".tostadas, .colas", "");
    await ana.see(".colas .mala, .tostada", "");
  });
  await step("Se pelea en casa de Ana y las tres personas reciben su informe", [ana, beto, caro], async () => {
    await caro.land();
    await ana.p.waitForTimeout(600);
    for (const x of [ana, beto, caro]) {
      await x.clear();
      await x.wake();
      await x.tap(".abajo button", "Más");
      await x.tap(".hoja .renglon", "Informes");
      await x.see(".hoja .renglon", x === ana ? "Caro" : "Ana");
      await x.tap(".hoja .renglon", "");
    }
  });
  await step("Ana vuelve a ver la batalla", [ana], async () => {
    await ana.tap(".hoja .btn.rojo", "Ver");
    await ana.see(".pelea");
    await ana.p.waitForTimeout(2500);
    await ana.tap('.pelea [aria-label="Salir"], .pelea [aria-label="Cerrar"], .pelea .btn');
  });
  await step("Caro y Ana le pegan a Nácar y el daño se suma", [ana, caro], async () => {
    for (const x of [caro, ana]) {
      await x.edit((d) => {
        Object.assign(d.c.troops, { arquero: 1500, mago: 300, caballero: 200 });
        d.c.dragon.hp = 1;
        d.c.dragon.out = false;
      });
      await store.tx("trampa", async (t) => {
        for (const m of await t.find("mar", { a: x.uid })) await t.del("mar", m.id);
      });
      await x.p.goto(URL0);
      await x.see(".abajo");
      await x.clear();
      await x.tap(".abajo button", "Más");
      await x.tap(".hoja .renglon", "Nácar");
      await x.tap(".hoja .btn.rojo", "Ir por ella");
      await x.tap(".hoja .btn", "Todos");
      await x.tap(".hoja .btn.rojo", "Salir");
      await x.land();
    }
    await ana.clear();
    await ana.wake();
    await ana.tap(".abajo button", "Más");
    await ana.tap(".hoja .renglon", "Nácar");
    await ana.see(".hoja .lista", "Caro");
    await ana.see(".hoja .lista", "Ana");
  });
  const k = await cuentas(store, "m1");
  for (const x of k.mal) bad.push(`las cuentas del mundo no cuadran: ${x}`);
  await b.close();
  for (const x of new Set(bad)) console.log(`  ✗ ${x}`);
  console.log(`${bad.length ? `${new Set(bad).size} fallas` : "todo bien"} en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  code = bad.length ? 1 : 0;
} finally {
  srv.close();
}
process.exit(code);
