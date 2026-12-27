// @vitest-environment happy-dom
/** Varias personas a la vez contra el servidor de verdad, por HTTP. Una de ellas juega con la interfaz completa. */
import { spawn, type ChildProcess } from "node:child_process";
import { request, type IncomingHttpHeaders } from "node:http";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import type { CorRow, CorView, MapView, Msg, State } from "../src/core/net.ts";
import { reglas } from "../tools/huellas.ts";

vi.mock("../src/client/gl.ts", async () => await import("./lienzo.ts"));
const PORT = 18_000 + (process.pid % 900);
let srv: ChildProcess;
const pausa = (ms: number): Promise<void> => new Promise((f) => setTimeout(f, ms));
const post = (body: string): Promise<{ status: number; text: string }> =>
  new Promise((ok, no) => {
    const r = request({ host: "127.0.0.1", port: PORT, path: "/api", method: "POST", headers: { "content-type": "application/json" } }, (x) => {
      let t = "";
      x.setEncoding("utf8").on("data", (d: string) => (t += d)).on("end", () => ok({ status: x.statusCode ?? 0, text: t }));
    });
    r.on("error", no);
    r.end(body);
  });
type R = { err?: string; k: string; state: State; map: MapView; chat: Msg[]; cors: CorRow[]; cor: CorView; msg: string; helped: number };
class Vecina {
  k = "";
  s!: State;
  async do(op: string, b: object = {}): Promise<R> {
    const r = JSON.parse((await post(JSON.stringify({ op, ...b, k: this.k }))).text) as R;
    if (r.k) this.k = r.k;
    if (r.state) this.s = r.state;
    return r;
  }
}
const espera = async (ok: () => unknown, que: string, ms = 9000): Promise<void> => {
  for (const t = Date.now(); Date.now() - t < ms; ) {
    if (ok()) return;
    await pausa(40);
  }
  throw new Error(`No pasó: ${que}. Pantalla: ${document.body.textContent?.slice(0, 500)}`);
};
const boton = (t: string): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => !b.disabled && ((b.textContent ?? "").includes(t) || (b.getAttribute("aria-label") ?? "").includes(t)));
const toca = async (t: string): Promise<void> => {
  await espera(() => boton(t), `botón «${t}»`);
  boton(t)!.click();
};
const escribe = (sel: string, v: string): void => {
  const i = document.querySelector<HTMLInputElement>(sel)!;
  i.value = v;
  i.dispatchEvent(new Event("input", { bubbles: true }));
};

beforeAll(async () => {
  srv = spawn(process.execPath, ["src/server/node.ts"], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise<void>((ok) => srv.stdout!.on("data", (d: Buffer) => String(d).includes("Fogaril en") && ok()));
  vi.stubGlobal("fetch", async (_u: string, o: { body: string }) => {
    const r = await post(o.body);
    return { ok: r.status < 400, status: r.status, json: async () => JSON.parse(r.text) };
  });
  Element.prototype.scrollTo = (() => undefined) as never;
  Element.prototype.scrollIntoView = () => undefined;
  document.body.innerHTML = '<div id="app"></div>';
}, 20_000);
afterAll(() => void srv.kill());

test("tres personas comparten mundo, se ven, platican y se ayudan", async () => {
  const [ana, beto] = [new Vecina(), new Vecina()];
  await Promise.all([ana.do("guest"), beto.do("guest")]);
  expect(ana.s.world.id).toBe(beto.s.world.id);

  // la tercera entra por la pantalla
  await import("../src/client/main.tsx");
  const { app } = await import("../src/client/app.ts");
  const { nav } = await import("../src/client/ui/nav.ts");
  await toca("Jugar");
  await toca("Subir la montaña");
  await espera(() => app.s, "entrar en línea");
  expect(app.local).toBe(false);
  expect(app.s!.world.id).toBe(ana.s.world.id);
  await espera(() => document.querySelector(".velo form"), "el huevo");
  escribe(".velo input", "Lumbre");
  await toca("Despertarla");
  await toca("Empecemos");
  await espera(() => app.s!.city.dragon.name === "Lumbre", "nombre de la dragona");

  // Beto funda una Cordada, la persona de la pantalla entra y Beto recibe sus manos
  expect((await beto.do("corNew", { name: "Los del Risco", tag: "RSC" })).err).toMatch(/cuesta|alcanzan/);
  for (const c of [{ t: "hatch", name: "Sombra" }, { t: "quest" }]) await beto.do("cmd", { l: [c] });
  // cada encargo cumplido deja recursos hasta juntar para fundar
  for (const b of ["granja", "aserradero", "cuartel"]) {
    await beto.do("cmd", { l: [{ t: "build", b }] });
    await beto.do("cmd", { l: [{ t: "rush", k: "build", b }] });
    await beto.do("cmd", { l: [{ t: "quest" }] });
  }
  await beto.do("cmd", { l: [{ t: "build", b: "fortaleza" }] });
  const pobre = await beto.do("corNew", { name: "Los del Risco", tag: "RSC" });
  if (!pobre.err) {
    await beto.do("corEdit", { desc: "Subimos de noche", open: true });
    await beto.do("corAsk", { b: "fortaleza" });
    nav.open({ k: "cordada" });
    await toca("Entrar");
    await espera(() => app.s!.cor?.tag === "RSC", "entrar a la Cordada");
    nav.open({ k: "cordada", tab: 1 });
    await toca("Ayudar a 1");
    await espera(() => app.toasts.some((t) => t.text.includes("mano")), "ayudar");
  }

  // charla del mundo: lo que dice Ana aparece en la pantalla y al revés
  await ana.do("say", { ch: "w", text: "¿Alguien vio la torre partida?" });
  nav.open({ k: "charla" });
  await espera(() => document.querySelector(".charla")?.textContent?.includes("torre partida"), "leer a Ana");
  escribe(".escribe input", "Está al sur, con un árbol adentro");
  await pausa(60);
  document.querySelector<HTMLFormElement>(".escribe")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await espera(() => document.querySelector(".mensaje.mio"), "ver lo propio");
  expect((await ana.do("chat", { ch: "w" })).chat.map((m) => m.text)).toContain("Está al sur, con un árbol adentro");

  // en el mapa aparece la ciudad de Ana y se puede abrir
  const { map } = await import("../src/client/ui/nav.ts");
  nav.close();
  nav.go("map");
  map.focus(ana.s.me.q, ana.s.me.r);
  await espera(() => [...map.cities.values()].some((c) => c.uid === ana.s.me.uid), "ver a Ana en el mapa");
  nav.site(ana.s.me.q, ana.s.me.r);
  await espera(() => document.querySelector(".hoja h2")?.textContent?.includes(ana.s.me.name), "abrir la ciudad de Ana");
  expect(document.querySelector(".hoja")!.textContent).toContain("tregua");

  // clasificación con las tres
  nav.open({ k: "rango" });
  await espera(() => document.querySelectorAll(".hoja .renglon").length >= 3, "clasificación");

  // se protege la cuenta y se vuelve a entrar desde otro lado
  const n = app.s!.me.name;
  const r = await app.op("protect", { pass: "montaña alta" });
  expect(r.code).toMatch(/^\w{4}-\w{4}-\w{4}$/);
  const otra = new Vecina();
  expect((await otra.do("login", { name: n, pass: "montaña alta" })).err).toBeUndefined();
  await otra.do("sync");
  expect(otra.s.city.dragon.name).toBe("Lumbre");
}, 60_000);

test("la respuesta viaja comprimida y dice con qué reglas juega el servidor", async () => {
  const [h, raw] = await new Promise<[IncomingHttpHeaders, Buffer]>((ok, no) => {
    const r = request({ host: "127.0.0.1", port: PORT, path: "/api", method: "POST", headers: { "accept-encoding": "gzip, br" } }, (x) => {
      const l: Buffer[] = [];
      x.on("data", (d: Buffer) => l.push(d)).on("end", () => ok([x.headers, Buffer.concat(l)]));
    });
    r.on("error", no);
    r.end(JSON.stringify({ op: "guest" }));
  });
  expect(h["content-encoding"]).toBe("gzip");
  const x = JSON.parse(gunzipSync(raw).toString()) as { v: string; state: State };
  expect(x.v).toBe(reglas());
  expect(x.state.city.b.fortaleza).toBe(1);
  expect(raw.length * 2).toBeLessThan(JSON.stringify(x).length);
});

test("una pestaña abierta desde antes avisa que hay versión nueva", async () => {
  const { app } = await import("../src/client/app.ts");
  expect(boton("Salió una versión nueva")).toBeUndefined();
  app.outdated("otra");
  await espera(() => boton("Salió una versión nueva"), "el aviso de versión nueva");
});

test("cincuenta personas entran y juegan al mismo tiempo", async () => {
  const l = Array.from({ length: 50 }, () => new Vecina());
  const t: number[] = [];
  const mide = async (v: Vecina, op: string, b: object = {}): Promise<R> => {
    const a = performance.now();
    const r = await v.do(op, b);
    t.push(performance.now() - a);
    return r;
  };
  // el servidor frena más de 60 cuentas nuevas por dirección en diez minutos: aquí todavía caben
  const entran = await Promise.all(l.map((v) => mide(v, "guest")));
  const ok = l.filter((_, i) => entran[i]!.k);
  expect(ok.length).toBe(50);
  await Promise.all(ok.map(async (v) => {
    await mide(v, "cmd", { l: [{ t: "hatch", name: "Chispa" }, { t: "build", b: "granja" }, { t: "build", b: "aserradero" }] });
    await mide(v, "map", { q: v.s.me.q, r: v.s.me.r, d: 12 });
    for (let i = 0; i < 4; i++) await mide(v, "sync");
  }));
  expect(new Set(ok.map((v) => `${v.s.me.q},${v.s.me.r}`)).size).toBe(ok.length);
  t.sort((a, b) => a - b);
  console.log(`${ok.length} personas, ${t.length} peticiones: mitad en ${t[t.length >> 1]!.toFixed(0)} ms, 95% en ${t[Math.floor(t.length * 0.95)]!.toFixed(0)} ms`);
  expect(t[Math.floor(t.length * 0.95)]!).toBeLessThan(3000);
}, 60_000);
