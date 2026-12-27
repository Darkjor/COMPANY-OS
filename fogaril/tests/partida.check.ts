// @vitest-environment happy-dom
/** Partida completa en modo práctica: solo se toca lo que la guía ilumina, como haría alguien nuevo. */
import { mkdirSync } from "node:fs";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import * as L from "./lienzo.ts";

vi.mock("../src/client/gl.ts", async () => await import("./lienzo.ts"));
const real = setTimeout;
const pausa = (ms = 0): Promise<void> => new Promise((f) => real(f, ms));
const errores: string[] = [];
let M: { app: typeof import("../src/client/app.ts")["app"]; nav: typeof import("../src/client/ui/nav.ts")["nav"]; hint: typeof import("../src/client/ui/nav.ts")["hint"]; stage: typeof import("../src/client/stage.ts")["stage"] };

async function pasa(ms: number): Promise<void> {
  const n = Math.max(1, Math.ceil(ms / 500));
  for (let i = 0; i < n; i++) {
    await vi.advanceTimersByTimeAsync(ms / n);
    if (i % 4 === 0) await pausa();
  }
  for (let i = 0; i < 4; i++) {
    await pausa(1);
    await vi.advanceTimersByTimeAsync(20);
  }
}
const $$ = <T extends HTMLElement>(q: string): T[] => [...document.querySelectorAll<T>(q)];
const texto = (e: Element): string => (e.textContent ?? "").replace(/\s+/g, " ").trim();
const boton = (t: string | RegExp): HTMLButtonElement | undefined => $$<HTMLButtonElement>("button").find((b) => !b.disabled && (typeof t === "string" ? texto(b).includes(t) || b.getAttribute("aria-label")?.includes(t) : t.test(texto(b))));
async function toca(t: string | RegExp): Promise<void> {
  const b = boton(t);
  if (!b) throw new Error(`No está el botón ${t}. Hay: ${$$("button").map(texto).join(" | ").slice(0, 900)}`);
  b.click();
  await pasa(60);
}
const DIR = "/tmp/fotos-fogaril";
async function foto(n: string, w = 390, h = 844): Promise<void> {
  if (!L.canPhoto) return;
  L.vista.W = w;
  L.vista.H = h;
  M.stage.layout();
  await pasa(1500);
  await L.loadAll();
  let hecho = false;
  L.openPhoto();
  M.stage.after = () => {
    if (hecho) return;
    hecho = true;
    M.stage.after = null;
    L.savePhoto(`${DIR}/${n}.png`);
  };
  await pasa(200);
  L.vista.W = 390;
  L.vista.H = 844;
}

beforeAll(async () => {
  mkdirSync(DIR, { recursive: true });
  vi.useFakeTimers({ now: new Date("2026-12-28T18:00:00Z"), toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "Date", "performance"] });
  vi.stubGlobal("fetch", async () => { throw new Error("sin red"); });
  Element.prototype.scrollTo = (() => undefined) as never;
  Element.prototype.scrollIntoView = () => undefined;
  window.addEventListener("error", (e) => errores.push(String(e.error?.stack ?? e.message)));
  const ce = console.error;
  console.error = (...a: unknown[]) => { errores.push(a.map((x) => (x instanceof Error ? x.stack : String(x))).join(" ")); ce(...a); };
  document.body.innerHTML = '<div id="app"></div>';
  await import("../src/client/main.tsx");
  const [a, n, s] = await Promise.all([import("../src/client/app.ts"), import("../src/client/ui/nav.ts"), import("../src/client/stage.ts")]);
  M = { app: a.app, nav: n.nav, hint: n.hint, stage: s.stage };
  await pasa(600);
});
afterAll(() => {
  vi.useRealTimers();
  if (L.canPhoto) console.log("imágenes que faltan:", [...L.vista.faltan]);
});

test("empieza en la portada y entra a la práctica", async () => {
  expect(document.querySelector(".portada")).toBeTruthy();
  await toca("Jugar");
  await toca("Subir la montaña");
  // la primera vez se cargan el servidor local y siete vecinos
  for (let i = 0; i < 200 && !M.app.s; i++) {
    await pausa(10);
    await pasa(20);
  }
  await pasa(300);
  expect(M.app.s?.city.quest).toBe(0);
  expect(document.querySelector(".velo")).toBeTruthy();
});

test("la primera vez que se abre el mapa se va al lugar pedido, y no se dice que está solo antes de saberlo", async () => {
  const { map } = await import("../src/client/ui/nav.ts");
  const { sitesIn } = await import("../src/core/world.ts");
  const { dist } = await import("../src/core/hex.ts");
  const s = M.app.s!;
  const far = sitesIn(s.world.seed, s.me.q, s.me.r, 14).find((x) => x.k === "cumbre" && dist(s.me.q, s.me.r, x.q, x.r) > 11)!;
  M.nav.site(far.q, far.r);
  await vi.advanceTimersByTimeAsync(1);
  expect(texto(document.querySelector(".hoja")!)).toContain("Mirando quién vive ahí");
  await pasa(3000);
  expect(map.center()).toEqual([far.q, far.r]);
  expect(texto(document.querySelector(".hoja")!)).not.toContain("Mirando");
  M.nav.close();
  M.nav.go("city");
  await pasa(300);
});

test("la guía lleva del huevo al primer campamento sin que nadie explique nada", async () => {
  const diario: string[] = [];
  const t0 = Date.now();
  let quieto = 0;
  const fotos = new Set<string>();
  let recargo = false;
  for (let i = 0; i < 900 && M.app.city().quest < 11; i++) {
    const S = M.nav.fight?.scene;
    if (S && !S.b.over && !S.ready && S.b.k > 90 && !fotos.has(M.nav.fight!.title)) {
      fotos.add(M.nav.fight!.title);
      await foto("batalla-puerta");
    }
    if (S && !recargo && !S.b.over && !S.ready && !S.aim && S.b.k > 60 && S.b.orders.length) {
      // como quien recarga la página a media pelea: sigue donde iba, no desde el principio
      recargo = true;
      const [k, ordenes] = [S.b.k, JSON.stringify(S.b.orders)];
      M.nav.leaveFight();
      await pasa(300);
      expect(texto(document.querySelector(".espera")!)).toContain("la dejaste a medias");
      await toca("Seguir");
      const R = M.nav.fight!.scene;
      expect([JSON.stringify(R.b.orders), R.ready]).toEqual([ordenes, true]);
      expect(k - R.b.k).toBeGreaterThanOrEqual(0);
      expect(k - R.b.k).toBeLessThan(10);
      await toca("Seguir");
      expect(R.ready).toBe(false);
      continue;
    }
    if (S?.aim) {
      S.down(195, 300);
      S.move(195, 420);
      S.up(195, 420, false);
      diario.push(`  sopla en ${(S.b.k / 10).toFixed(0)} s`);
      await pasa(300);
      continue;
    }
    const velo = document.querySelector(".velo");
    const pide = velo ? velo.querySelector<HTMLButtonElement>("button.guia") : [".final", ".pelea", ".hoja", ".espera", ".yesca", ""].map((q) => $$<HTMLButtonElement>(`${q} .guia`).filter((b) => !b.disabled)).find((l) => l.length)?.[0];
    if (!pide || (document.querySelector(".hoja") && !pide.closest(".hoja,.velo"))) {
      // nada encendido dentro de la hoja abierta: se cierra tras esperar un poco
      if (document.querySelector(".hoja") && ++quieto > 4) {
        quieto = 0;
        M.nav.close();
      }
      await pasa(1000);
      continue;
    }
    quieto = 0;
    const b = pide.tagName === "BUTTON" ? pide : (pide.closest("button") ?? pide.querySelector("button") ?? pide);
    diario.push(`${((Date.now() - t0) / 1000).toFixed(0)}s q${M.app.city().quest} ${texto(b).slice(0, 60) || b.getAttribute("aria-label")}`);
    b.click();
    await pasa(250);
  }
  if (process.env.DIARIO || M.app.city().quest < 11) console.log(diario.join("\n"));
  expect(M.app.city().quest).toBeGreaterThanOrEqual(11);
  expect(M.app.city().c.camp).toBeGreaterThanOrEqual(1);
  expect(recargo).toBe(true);
  expect(localStorage.getItem("fogaril.pelea")).toBeNull();
  expect(errores).toEqual([]);
}, 240_000);

test("se ven las escenas", async () => {
  M.nav.close();
  M.nav.go("city");
  await foto("ciudad-celular");
  await foto("ciudad-compu", 1280, 800);
  M.nav.go("map");
  await pasa(1500);
  await foto("mapa-celular");
  await foto("mapa-compu", 1280, 800);
  expect(errores).toEqual([]);
}, 120_000);

test("todas las hojas abren, en una ciudad nueva y en una avanzada", async () => {
  const { BUILDING_IDS, TROOP_IDS } = await import("../src/core/data.ts");
  const s = M.app.s!;
  /** Ningún botón se rehace solo en un latido: si se rehace con el dedo encima, ese toque se pierde. */
  const quietos = async (n: string): Promise<void> => {
    const l = $$("button, input");
    M.nav.poke();
    await vi.advanceTimersByTimeAsync(1);
    M.nav.poke();
    await vi.advanceTimersByTimeAsync(1);
    expect(l.filter((x) => !x.isConnected).map(texto), n).toEqual([]);
  };
  const todas = async (): Promise<void> => {
    for (const k of ["ejercito", "encargos", "charla", "rango", "bolsa", "ajustes", "marea", "nacar", "mas", "buscar", "puerta", "informes", "cordada"] as const) {
      M.nav.open({ k } as never);
      await pasa(120);
      expect(document.querySelector(".hoja h2"), k).toBeTruthy();
      await quietos(k);
    }
    for (const b of BUILDING_IDS) for (const tab of [0, 1]) {
      M.nav.open({ k: "edificio", b, tab });
      await pasa(60);
      expect(texto(document.querySelector(".hoja h2")!), b).toBeTruthy();
      await quietos(b);
    }
  };
  await todas();
  const c = M.app.city();
  for (const b of BUILDING_IDS) c.b[b] = 11;
  for (const u of TROOP_IDS) c.troops[u] = 300;
  c.dragon.lvl = 12;
  c.dragon.line = "tormenta";
  c.know = { arqueria: 3, equitacion: 1 };
  c.hurt = { arquero: 12 };
  await todas();
  const { map } = await import("../src/client/ui/nav.ts");
  const { sitesIn } = await import("../src/core/world.ts");
  const tipos = new Set<string>();
  for (const x of sitesIn(s.world.seed, s.me.q, s.me.r, 9)) {
    if (tipos.has(x.k)) continue;
    tipos.add(x.k);
    M.nav.open({ k: "sitio", q: x.q, r: x.r });
    await pasa(60);
    expect(document.querySelector(".hoja"), x.k).toBeTruthy();
    if (x.k !== "cumbre") {
      M.nav.open({ k: "marcha", q: x.q, r: x.r });
      await pasa(60);
      expect(document.querySelector(".hoja"), `marcha ${x.k}`).toBeTruthy();
    }
  }
  for (const v of [...map.cities.values()].slice(0, 3)) {
    M.nav.open({ k: "sitio", q: v.q, r: v.r });
    await pasa(60);
    if (v.uid !== s.me.uid) {
      M.nav.open({ k: "marcha", q: v.q, r: v.r });
      await pasa(60);
    }
  }
  expect(errores).toEqual([]);
}, 120_000);
