// @vitest-environment happy-dom
/** Cada cuánto le pregunta el navegador al servidor: seguido si alguien juega, poco si la pestaña se quedó abierta. */
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import type { app as App } from "../src/client/app.ts";
import { handle } from "../src/server/api.ts";
import { MemStore } from "../src/server/store.ts";

const MIN = 60_000;
const store = new MemStore();
let asked: string[] = [];
let app: typeof App;
let hidden = false;
const real = setTimeout;

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-28T18:00:00Z"), toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("fetch", async (_u: string, o: { body: string }) => {
    const b = JSON.parse(o.body) as { op: string };
    asked.push(b.op);
    const r = await handle({ store, now: () => Date.now() }, b, "1.1.1.1");
    return { ok: true, status: 200, json: async () => r };
  });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  app = (await import("../src/client/app.ts")).app;
  expect(await app.guest(false)).toBe("");
});
afterAll(() => void vi.useRealTimers());

async function pasa(ms: number, cada = 0): Promise<number> {
  asked = [];
  for (let t = 0; t < ms; t += 1000) {
    if (cada && t % cada === 0) window.dispatchEvent(new Event("pointerdown"));
    await vi.advanceTimersByTimeAsync(1000);
    await new Promise((f) => real(f, 0));
  }
  return asked.filter((x) => x === "sync").length;
}

test("jugando se pregunta poco más de dos veces por minuto; con la pestaña olvidada, poco más de una", async () => {
  const playing = await pasa(10 * MIN, 5000);
  expect(playing).toBeGreaterThanOrEqual(22);
  expect(playing).toBeLessThanOrEqual(26);
  await pasa(3 * MIN);
  const idle = await pasa(10 * MIN);
  expect(idle).toBeGreaterThanOrEqual(12);
  expect(idle).toBeLessThanOrEqual(15);
  hidden = true;
  await pasa(4 * MIN);
  expect(await pasa(12 * MIN)).toBeLessThanOrEqual(5);
  hidden = false;
});
test("al volver a tocar la pantalla se pone al día en ese momento", async () => {
  await pasa(5 * MIN);
  asked = [];
  window.dispatchEvent(new Event("pointerdown"));
  await vi.advanceTimersByTimeAsync(50);
  await new Promise((f) => real(f, 5));
  expect(asked).toEqual(["sync"]);
  // y el siguiente toque ya no pregunta de más
  window.dispatchEvent(new Event("pointerdown"));
  await vi.advanceTimersByTimeAsync(50);
  expect(asked).toEqual(["sync"]);
});
