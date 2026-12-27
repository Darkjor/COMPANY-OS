/** Puerta única del servidor: recibe { op, k, ... }, comprueba quién es y ejecuta la orden dentro de una transacción. */
import { cleanOrders } from "../core/battle.ts";
import { isCara } from "../core/caras.ts";
import { applyCity } from "../core/city.ts";
import { GameError, fail, type CityCmd, type CityEvent, type FormId } from "../core/types.ts";
import { FullError, Game, newId, newWorld, outage, StuckError, worldRow, type CityDoc, type World } from "./game.ts";
import type { Store, Tx } from "./store.ts";

export interface Env {
  store: Store;
  now?: () => number;
  /** Práctica en el navegador: una sola persona, sin cuentas. */
  local?: boolean;
  /** Huella de las reglas. Va en cada respuesta, para que una pestaña vieja sepa que debe recargar. */
  v?: string;
  /** La suerte, de 0 a 1. Solo la cambian las pruebas. */
  luck?: () => number;
}
type Body = Record<string, unknown> & { op?: string; k?: string };
interface Account { uid: string; name: string; w: string; salt?: string; pass?: string; rescue?: string; born: number }
class AuthError extends Error {}
/** Con qué nombre y qué personaje quiere llegar. Las dos cosas se pueden dejar para después. */
interface Wish { name: string; face?: number }
class TakenError extends GameError {}

const hex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
const bytes = (n: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(n));
const enc = new TextEncoder();
const sha = async (s: string): Promise<string> => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function slow(pass: string, salt: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 150_000 }, k, 256));
}
const same = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

const str = (x: unknown): string => (typeof x === "string" ? x : "");
const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const line = (x: unknown, max: number): string => str(x).normalize("NFC").replace(/[\p{C}\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
const RUDE = /\b(put[oa]s?|pendej[oa]s?|cabr[oó]n(?:es|as?)?|mierdas?|vergas?|culer[oa]s?|jot[oa]s?|maric[oó]n(?:es)?|zorras?|perras?|chinga\w*|coñ[oa]s?|gilipollas|nazis?|hitler|n[i1]gg\w+|fag\w*|fuck\w*|bitch\w*)\b/giu;
export const soften = (s: string): string => s.replace(RUDE, (m) => m[0] + "·".repeat(Math.max(1, m.length - 1)));
function goodName(x: unknown): string {
  const n = line(x, 40).replace(/[^\p{L}\p{N} '’.-]/gu, "").trim();
  if (n.length < 3 || n.length > 16) fail("El nombre lleva de 3 a 16 letras.");
  if (RUDE.test(n)) {
    RUDE.lastIndex = 0;
    fail("Elige otro nombre.");
  }
  return n;
}

/* Freno por instancia: evita que una sola persona sature el servidor. */
const buckets = new Map<string, { n: number; t: number }>();
function limit(id: string, max: number, per: number, now: number): void {
  const b = buckets.get(id);
  if (!b || now - b.t > per) {
    if (buckets.size > 20_000) buckets.clear();
    buckets.set(id, { n: 1, t: now });
    return;
  }
  if (++b.n > max) fail("Vas demasiado rápido. Espera un momento.");
}

async function pickWorld(t: Tx, now: number): Promise<string> {
  // primero se llena el que más gente tiene: un mundo con vecinos es más divertido que dos a medias
  const free = await t.find<World>("wld", { w: "", a: "abierto", desc: true, limit: 1 });
  if (free[0]) return free[0].id;
  const n = ((await t.get("cfg", "mundos"))?.n ?? 0) + 1;
  const id = `m${n}`;
  await t.put("cfg", { id: "mundos", w: "", a: "", b: "", n, d: {} });
  await t.put<World>("wld", worldRow(newWorld(id, new DataView(bytes(4).buffer).getUint32(0) >>> 1, now)));
  return id;
}
async function giveToken(t: Tx, A: Account, now: number): Promise<string> {
  const k = `${A.w}.${A.uid}.${hex(bytes(24))}`;
  await t.put("tok", { id: await sha(k), w: "", a: A.uid, b: "", n: now, d: {} });
  return k;
}

/** Lo mismo que limit, pero solo avisa. */
function calm(id: string, max: number, per: number, now: number): boolean {
  try {
    limit(id, max, per, now);
    return true;
  } catch {
    return false;
  }
}

export interface Oops { m: string; at: string; v: string; ua: string; n: number; t0: number; t1: number }
/** Algo tronó en el navegador de alguien: se anota qué, dónde y cuántas veces, sin saber a quién. Caben 300 fallas distintas, un mes. */
async function oops(env: Env, b: Body, now: number): Promise<void> {
  const m = line(b.m, 300);
  const at = line(b.at, 600);
  if (!m) return;
  const id = (await sha(`${m}\n${at}`)).slice(0, 20);
  await env.store.tx("fallos", async (t) => {
    await t.purge("err", { w: "", max: now - 30 * 24 * 3_600_000 });
    const had = await t.get<Oops>("err", id);
    if (!had && (await t.find("err", { w: "", limit: 300 })).length >= 300) return;
    await t.put<Oops>("err", { id, w: "", a: "", b: "", n: now, d: { m, at, v: line(b.v, 20), ua: line(b.ua, 200), n: (had?.d.n ?? 0) + 1, t0: had?.d.t0 ?? now, t1: now } });
  });
}

/** Lo mismo, cuando lo que truena es el servidor. Nunca lanza: anotar una falla no puede causar otra. */
async function ouch(env: Env, what: string, e: unknown, now: number): Promise<void> {
  console.error(e);
  if (outage(e) || !calm("servidor", 20, 60_000, now)) return;
  const x = e as { message?: string; stack?: string } | null;
  const at = (x?.stack ?? "").split("\n").filter((l) => /:\d+:\d+/.test(l)).slice(0, 5).map((l) => l.trim().replace(/(file:\/\/)?\/\S*\/(src|api|node_modules)\//, "$2/")).join(" | ");
  await oops(env, { m: `${what}: ${x?.message ?? String(e)}`, at, v: env.v ?? "", ua: "servidor" }, now).catch((y: unknown) => console.error(y));
}

/** `con` es «mundo.persona» de quien pasó el enlace: se llega a su mismo mundo mientras quede un lugar. */
async function guest(env: Env, now: number, con: string, wish: Wish): Promise<object> {
  const [w0 = "", by = ""] = con.split(".");
  if (/^m\d+$/.test(w0) && by) {
    try {
      return await arrive(env, w0, now, wish, by);
    } catch (e) {
      if (!(e instanceof GameError) || e instanceof TakenError) throw e;
      return { ...(await guest(env, now, "", wish)), msg: e instanceof FullError ? "El mundo de quien te invitó ya está lleno. Llegaste a otro." : "Ese enlace ya no lleva a nadie. Llegaste a un mundo abierto." };
    }
  }
  for (let i = 0; ; i++) {
    const w = await env.store.tx("cuentas", (t) => pickWorld(t, now));
    try {
      return await arrive(env, w, now, wish);
    } catch (e) {
      // se llenó entre que se eligió y se llegó: al siguiente
      if (!(e instanceof FullError) || i > 3) throw e;
    }
  }
}
async function arrive(env: Env, w: string, now: number, wish: Wish, by = ""): Promise<object> {
  const uid = newId();
  return env.store.tx(`mundo:${w}`, async (t) => {
    const g = await Game.open(t, w, now);
    const host = by ? await g.city(by) : null;
    if (by && (!host || host.bot !== undefined)) fail("Nadie vive ahí.");
    let name = "";
    if (wish.name) {
      if (!(await t.claim("nam", { id: wish.name.toLowerCase(), w: "", a: uid, b: "", n: now, d: {} }))) throw new TakenError("Ese nombre ya lo tiene alguien.");
      name = wish.name;
    }
    for (let i = 0; i < 20 && !name; i++) {
      const n = `Guarda ${1000 + (new DataView(bytes(4).buffer).getUint32(0) % 90_000)}`;
      if (await t.claim("nam", { id: n.toLowerCase(), w: "", a: uid, b: "", n: now, d: {} })) name = n;
    }
    if (!name) fail("No encontramos lugar. Inténtalo otra vez.");
    const A: Account = { uid, name, w, born: now };
    await t.put<Account>("acc", { id: uid, w: "", a: "", b: w, n: now, d: A });
    const d = await g.found(uid, name, true, wish.face);
    if (host) {
      d.by = host.uid;
      if (calm(`invita:${host.uid}`, 10, 24 * 3_600_000, now)) await g.report(host.uid, { k: "nota", title: "Alguien vino por ti", text: "Abrió tu enlace y ya encendió su lumbre en este mundo. Pásate a saludar.", at: [d.q, d.r] });
    }
    if (env.local) for (let i = 0; i < 7; i++) await g.foundBot();
    const k = await giveToken(t, A, now);
    const state = await g.state(d);
    await g.flush();
    return { k, state };
  });
}
async function login(env: Env, b: Body, now: number, byRescue: boolean): Promise<object> {
  const n = line(b.name, 40).toLowerCase();
  const bad = byRescue ? "Ese nombre y ese código no coinciden." : "Ese nombre y esa contraseña no coinciden.";
  return env.store.tx(`cuenta:${n}`, async (t) => {
    const N = await t.get("nam", n);
    const A = N ? await t.get<Account>("acc", N.a) : null;
    const want = byRescue ? A?.d.rescue : A?.d.pass;
    const got = await slow(byRescue ? str(b.code).toUpperCase().replace(/[^A-Z0-9]/g, "") : str(b.pass), A?.d.salt ?? "nadie");
    if (!A || !want || !same(want, got)) return fail(bad);
    if (byRescue) {
      if (str(b.pass).length < 6) fail("La contraseña necesita al menos 6 caracteres.");
      A.d.pass = await slow(str(b.pass), A.d.salt!);
      for (const x of await t.find("tok", { w: "", a: A.id, limit: 500 })) await t.del("tok", x.id);
      await t.put("acc", A);
    }
    return { k: await giveToken(t, A.d, now) };
  });
}

/** Atiende una petición. Nunca lanza: los errores del juego vuelven como { err }. */
export async function handle(env: Env, raw: unknown, ip = ""): Promise<object> {
  const now = (env.now ?? Date.now)();
  try {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("Petición vacía.");
    const b = raw as Body;
    const op = str(b.op);
    if (op === "ping") return { ok: true, now };
    if (op === "fallo") {
      limit(`ip:${ip}:fallo`, 10, 10 * 60_000, now);
      await oops(env, b, now);
      return { ok: true };
    }
    if (op === "guest" || op === "login" || op === "rescue") {
      if (!env.local) {
        limit(`ip:${ip}:${op}`, op === "guest" ? 60 : 20, 10 * 60_000, now);
        if (op === "guest") limit(`ip:${ip}:dia`, 300, 24 * 3_600_000, now);
      }
      if (op === "guest") {
        if (b.face !== undefined && !isCara(b.face)) fail("Ese personaje no existe.");
        return await guest(env, now, str(b.con).slice(0, 60), { name: line(b.name, 40) ? goodName(b.name) : "", ...(isCara(b.face) ? { face: b.face } : {}) });
      }
      return await login(env, b, now, op === "rescue");
    }
    const k = str(b.k);
    const [w = "", uid = ""] = k.split(".");
    if (!/^m\d+$/.test(w) || !uid || k.length > 200) throw new AuthError();
    const id = await sha(k);
    // el freno va por llave y por red, nunca por el uid: ese es público y cualquiera podría gastarle el suyo a otra persona
    if (!env.local) limit(`ip:${ip}`, 1500, 60_000, now);
    limit(`llave:${id}`, 240, 60_000, now);
    const answer = async (g: Game, d: CityDoc): Promise<object> => {
      if (env.luck) g.luck = env.luck;
      const out = await run(g, d, op, b, id);
      if (!("bye" in out) && !("noState" in out)) (out as { state?: unknown }).state = await g.state(d);
      delete (out as { noState?: unknown }).noState;
      return out;
    };
    // lo que solo mira no hace fila. Si al mirar resulta que algo ya venció, entonces sí se pide el turno del mundo
    if (LOOKS.has(op)) {
      const out = await env.store.look(`mundo:${w}`, async (t) => {
        const x = await Game.enter(t, w, uid, id, now);
        if (!x) throw new AuthError();
        return (x.late && op === "sync") || x.d.off !== undefined ? null : answer(x.g, x.d);
      });
      if (out) return out;
    }
    if (op === "protect") {
      // se muele antes de pedir el turno: tarda, y mientras tanto nadie más podría jugar en ese mundo
      limit(`ip:${ip}:protect`, 20, 10 * 60_000, now);
      limit(`protege:${uid}`, 6, 10 * 60_000, now);
      b.safe = await newPass(b.pass);
    }
    for (let n = 0; ; n++) {
      try {
        return await env.store.tx(`mundo:${w}`, async (t) => {
          const x = await Game.enter(t, w, uid, id, now);
          if (!x) throw new AuthError();
          if (now - x.tok.n > 6 * 3_600_000) await t.put("tok", { ...x.tok, n: now });
          await x.g.settle();
          if (x.d.off !== undefined) await x.g.wake(x.d);
          await x.g.here(x.d);
          const out = await answer(x.g, x.d);
          await x.g.flush();
          return out;
        });
      } catch (e) {
        if (!(e instanceof StuckError) || n >= 12) throw e;
        await env.store.tx(`mundo:${w}`, (t) => Game.aside(t, w, e, now));
        await ouch(env, `Se apartó ${e.k} de ${w}`, e.why, now);
      }
    }
  } catch (e) {
    if (e instanceof AuthError) return { err: "Tu sesión terminó. Vuelve a entrar.", auth: true };
    if (e instanceof GameError) return { err: e.message };
    await ouch(env, str((raw as Body | null)?.op).slice(0, 12), e, now);
    return { err: "Algo se rompió de nuestro lado. Inténtalo otra vez." };
  }
}
interface Pass { salt: string; pass: string; rescue: string; code: string }
/** Una contraseña nueva, molida y con su código de rescate. */
async function newPass(x: unknown): Promise<Pass> {
  const p = str(x);
  if (p.length < 6 || p.length > 100) fail("La contraseña necesita al menos 6 caracteres.");
  const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const code = [...bytes(12)].map((y) => ABC[y % ABC.length]).join("");
  const salt = hex(bytes(16));
  return { salt, pass: await slow(p, salt), rescue: await slow(code, salt), code };
}

/** Lo que no cambia nada: se contesta con una foto, sin esperar turno. */
const LOOKS = new Set(["sync", "map", "spied", "replay", "chat", "rank", "cors", "cor", "seek"]);
async function run(g: Game, d: CityDoc, op: string, b: Body, tok: string): Promise<object> {
  const form = str(b.form) as FormId;
  switch (op) {
    case "sync":
      return {};
    case "cmd": {
      const l = (Array.isArray(b.l) ? b.l : [b.cmd]).slice(0, 12) as CityCmd[];
      const ev: CityEvent[] = [];
      let err = "";
      // la misma tanda otra vez: la primera sí llegó y lo que se perdió fue la respuesta
      const i = str(b.i).slice(0, 24);
      if (i && d.did?.includes(i)) return { ev };
      if (i) d.did = [...(d.did ?? []), i].slice(-6);
      for (const c of l) {
        if (!c || typeof c !== "object") continue;
        if (d.busy > g.now && (c.t === "dismiss" || c.t === "hide")) fail("Termina primero la batalla que tienes en curso.");
        try {
          ev.push(...applyCity(d.c, c, g.now));
        } catch (e) {
          if (!(e instanceof GameError)) throw e;
          err = e.message;
          break;
        }
      }
      g.mark(d);
      return err ? { ev, err } : { ev };
    }
    case "map":
      return { noState: true, map: await g.map(Math.trunc(num(b.q)), Math.trunc(num(b.r)), Math.trunc(num(b.d)) || 12) };
    case "send":
      return { march: (await g.send(d, { kind: str(b.kind), q: num(b.q), r: num(b.r), army: (b.army ?? {}) as Record<string, number>, dragon: !!b.dragon, form, direct: !!b.direct, stay: !!b.stay })).id };
    case "recall":
      await g.recall(d, str(b.id));
      return {};
    case "quench":
      await g.quench(d, Math.trunc(num(b.q)), Math.trunc(num(b.r)));
      return {};
    case "home":
      return { ticket: await g.homeFight(d, b.w === "puerta" ? "puerta" : "marea", ["muro", "cuna", "abanico"].includes(form) ? form : "abanico", !!b.dragon) };
    case "go":
      await g.begin(d, str(b.id), str(b.i).slice(0, 24));
      return {};
    case "fight":
      return await g.fight(d, str(b.id), Array.isArray(b.orders) ? cleanOrders(b.orders) : null);
    case "spin":
      return { noState: true, spin: g.spin(d) };
    case "chest":
      return { noState: true, got: g.chest(d, str(b.i).slice(0, 24), num(b.n)) };
    case "reports":
      return { reports: await g.reports(d) };
    case "spied": {
      const report = await g.spied(d, Math.trunc(num(b.q)), Math.trunc(num(b.r)));
      return { noState: true, ...(report ? { report } : {}) };
    }
    case "replay":
      return { noState: true, ...(await g.replay(d, str(b.id))) };
    case "chat":
      return { noState: true, chat: await g.chat(d, b.ch === "c" ? "c" : "w", num(b.since)) };
    case "say": {
      const x = soften(line(b.text, 220));
      if (!x) fail("Escribe algo primero.");
      await g.say(d, b.ch === "c" ? "c" : "w", x);
      return { noState: true, chat: await g.chat(d, b.ch === "c" ? "c" : "w", num(b.since)) };
    }
    case "flag":
      limit(`reporte:${d.uid}`, 20, 3_600_000, g.now);
      await g.flag(d, str(b.id).slice(0, 40));
      return {};
    case "mute": {
      const x = str(b.uid).slice(0, 40);
      if (x === d.uid) fail("No puedes silenciarte.");
      d.mute = b.on ? [...new Set([...d.mute, x])].slice(-100) : d.mute.filter((y) => y !== x);
      g.mark(d);
      return {};
    }
    case "rank":
      return { noState: true, rank: await g.rank(), cors: await g.corList(d) };
    case "seek": {
      // dónde vive alguien de este mundo: por su número o por su nombre completo
      const n = line(b.name, 40).toLowerCase();
      const x = await g.city(str(b.uid).slice(0, 40) || (n && (await g.t.get("nam", n))?.a) || "-");
      if (x?.off !== undefined) fail(`${x.name} lleva días sin venir y su ciudad duerme. Cuando vuelva, despertará en otra cumbre.`);
      return x ? { noState: true, city: g.view(x) } : fail(n ? "Nadie se llama así en este mundo." : "Ya no vive en este mundo.");
    }
    case "cors":
      return { noState: true, cors: await g.corList(d) };
    case "cor":
      return { noState: true, cor: await g.corView(str(b.id) || d.cid, d) };
    case "corNew": {
      const name = soften(line(b.name, 24)).replace(/[^\p{L}\p{N} '’.-]/gu, "").trim();
      await g.corNew(d, name, line(b.tag, 8).toUpperCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 4));
      return {};
    }
    case "corJoin":
      return { msg: await g.corJoin(d, str(b.id)) };
    case "corAnswer":
      await g.corAnswer(d, str(b.uid), !!b.yes);
      return {};
    case "corLeave":
      await g.corLeave(d, str(b.uid) || d.uid);
      return {};
    case "corRole":
      await g.corRole(d, str(b.uid), num(b.role));
      return {};
    case "corEdit":
      await g.corEdit(d, soften(line(b.desc, 160)), !!b.open);
      return {};
    case "corAsk":
      await g.corAsk(d, str(b.b));
      return {};
    case "corHelp":
      return { helped: await g.corHelp(d) };
    case "name":
      limit(`nombre:${d.uid}`, 10, 24 * 3_600_000, g.now);
      await rename(g, d, b.name);
      return {};
    case "face":
      limit(`cara:${d.uid}`, 60, 3_600_000, g.now);
      if (!isCara(b.n)) return fail("Ese personaje no existe.");
      await g.dress(d, b.n);
      return {};
    case "protect": {
      const { code, ...safe } = b.safe as Pass;
      const A = (await g.t.get<Account>("acc", d.uid)) ?? fail("No encontramos tu cuenta.");
      Object.assign(A.d, safe);
      await g.t.put("acc", A);
      d.safe = true;
      g.mark(d);
      return { code: code.replace(/(.{4})(?=.)/g, "$1-") };
    }
    case "logout":
      await g.t.del("tok", tok);
      return { bye: true };
    case "erase":
      await g.erase(d);
      return { bye: true };
    default:
      return fail("Orden desconocida.");
  }
}

export async function rename(g: Game, d: CityDoc, name: unknown): Promise<void> {
  const n = goodName(name);
  const t = g.t;
  if (n.toLowerCase() !== d.name.toLowerCase()) {
    if (!(await t.claim("nam", { id: n.toLowerCase(), w: "", a: d.uid, b: "", n: g.now, d: {} }))) fail("Ese nombre ya lo tiene alguien.");
    await t.del("nam", d.name.toLowerCase());
  }
  const A = await t.get<Account>("acc", d.uid);
  if (A) {
    A.d.name = n;
    await t.put("acc", A);
  }
  d.name = n;
  g.mark(d);
  await g.renamed(d);
}

/* --------------------------------------------------------------------- HTTP */

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "86400" };
/** La misma API como manejador fetch: sirve en Node, en Deno y en funciones sin servidor. */
export const httpHandler = (env: Env) => {
  // el pulso: quien vigila desde fuera visita /api y recibe 200 solo si la base también contesta. Se le pregunta como mucho cada 10 s
  let pulse = { t: -Infinity, ok: true };
  return async (req: Request, ip = ""): Promise<Response> => {
    const head = { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (req.method !== "POST") {
      const t = Date.now();
      if (t - pulse.t > 10_000) {
        const ok = await env.store.look("pulso", (x) => x.get("cfg", "mundos")).then(() => true, (e: unknown) => (console.error(e), false));
        pulse = { t, ok };
      }
      return new Response(JSON.stringify({ ok: pulse.ok, juego: "Fogaril" }), { status: pulse.ok ? 200 : 503, headers: head });
    }
    let body: unknown = null;
    try {
      const s = await req.text();
      if (s.length > 64_000) return new Response(JSON.stringify({ err: "Petición demasiado grande." }), { status: 413, headers: head });
      body = JSON.parse(s);
    } catch {
      return new Response(JSON.stringify({ err: "Petición mal escrita." }), { status: 400, headers: head });
    }
    return new Response(JSON.stringify({ ...(await handle(env, body, ip)), ...(env.v ? { v: env.v } : {}) }), { headers: head });
  };
};
