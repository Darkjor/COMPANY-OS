/**
 * Mide la música y cada sonido del juego en un navegador, sin bocinas y más rápido que en vivo.
 *
 *   npm run suena                 tabla con lo fuerte que se oye cada cosa, en audífonos y en la bocina de un teléfono
 *   node tools/suena.ts --wav dir  además guarda cada sonido en un .wav para oírlo
 *
 * Falla si algo sale mudo, se rompe por fuerte, truena o no se alcanza a oír en un teléfono, que es donde más se juega.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { playwright } from "./pagina.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const i = process.argv.indexOf("--wav");
const DIR = i > 0 ? process.argv[i + 1] : "";
const SR = 44_100;
const UI = "toque abre construye listo moneda entrena estudia dragona victoria derrota alerta error marcha nace".split(" ");
const FIGHT = "flecha arpon fuego boom aliento rayo rugido picado golpe cae oleada muro alza panico bala fin".split(" ");
const MUSIC = "titulo ciudad mapa batalla".split(" ");

/** Dibuja un sonido completo sin tocarlo. Corre dentro de la página. */
async function render([kind, name, secs, sr]: [string, string, number, number]): Promise<string> {
  const path = "/src/client/audio/sound.ts";
  const { snd } = (await import(path)) as { snd: any };
  const c = new OfflineAudioContext(2, Math.ceil(secs * sr), sr);
  snd.build(c);
  if (kind === "musica") {
    snd.open(name, 0.1);
    for (let t = 0.1, k = 0; t < secs; k++) t += snd.write(name, k, t, snd.bus);
  } else if (kind === "junto") {
    // lo peor de una batalla grande: todo a la vez encima de la música
    snd.open("batalla", 0.05);
    for (let t = 0.05, k = 0; t < secs; k++) t += snd.write("batalla", k, t, snd.bus);
    const l = "flecha golpe boom fuego cae rayo aliento picado bala arpon golpe cae".split(" ");
    for (let k = 0; k * 0.045 < secs - 1; k++) snd.fight(l[k % l.length], 0.2 + k * 0.045, 1);
  } else if (kind === "pantalla") snd.ui(name, 0.05, 1);
  else snd.fight(name, 0.05, 1);
  const b = await c.startRendering();
  const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
  const all = new Float32Array(l.length * 2);
  for (let k = 0; k < l.length; k++) {
    all[k * 2] = l[k]!;
    all[k * 2 + 1] = r[k]!;
  }
  const u = new Uint8Array(all.buffer);
  let s = "";
  for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode(...u.subarray(k, k + 32768));
  return btoa(s);
}

const db = (v: number): number => 20 * Math.log10(Math.max(v, 1e-6));
/** Corta lo grave como lo corta una bocina chica: cuatro polos en 300 Hz. */
function phone(x: Float32Array): Float32Array {
  let y = x;
  for (const Q of [0.541, 1.307]) {
    const w = (2 * Math.PI * 300) / SR;
    const al = Math.sin(w) / (2 * Q);
    const [b0, b1, a0, a1, a2] = [(1 + Math.cos(w)) / 2, -(1 + Math.cos(w)), 1 + al, -2 * Math.cos(w), 1 - al];
    const o = new Float32Array(y.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let k = 0; k < y.length; k++) {
      const v = (b0 * y[k]! + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2) / a0;
      [x2, x1, y2, y1] = [x1, y[k]!, y1, v];
      o[k] = v;
    }
    y = o;
  }
  return y;
}
/** Lo más fuerte que llega a sonar en una décima de segundo. */
function loud(x: Float32Array): number {
  const n = Math.floor(SR / 10);
  let s = 0;
  let top = 0;
  for (let k = 0; k < x.length; k++) {
    s += x[k]! ** 2 - (k >= n ? x[k - n]! ** 2 : 0);
    top = Math.max(top, s);
  }
  return db(Math.sqrt(top / n));
}
function wav(a: Float32Array): Buffer {
  const b = Buffer.alloc(44 + a.length * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + a.length * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(a.length * 2, 40);
  a.forEach((v, k) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + k * 2));
  return b;
}

const vite = await createServer({ root: ROOT, server: { port: 8700 + (process.pid % 80) }, logLevel: "error" });
await vite.listen();
const url = vite.resolvedUrls!.local[0]!;
const b = await playwright().chromium.launch({});
const p = await (await b.newContext()).newPage();
const errors: string[] = [];
p.on("pageerror", (e) => errors.push(e.message));
await p.route("**/suena.html", (r) => void r.fulfill({ contentType: "text/html", body: "<!doctype html><title>suena</title>" }));
await p.goto(`${url}suena.html`);
if (DIR) mkdirSync(DIR, { recursive: true });

const jobs: [string, string, number][] = [
  ...MUSIC.map((m): [string, string, number] => ["musica", m, 36]),
  ...UI.map((k): [string, string, number] => ["pantalla", k, 4]),
  ...FIGHT.map((k): [string, string, number] => ["batalla", k, 3.5]),
  ["junto", "todo a la vez", 7],
];
console.log(`${"".padEnd(24)}audífonos  teléfono  pico`);
let bad = 0;
for (const [kind, name, secs] of jobs) {
  const a = new Float32Array(new Uint8Array(Buffer.from(await p.evaluate(render, [kind, name, secs, SR] as [string, string, number, number]), "base64")).buffer);
  const mono = new Float32Array(a.length / 2);
  let peak = 0;
  let dc = 0;
  let jump = 0;
  for (let k = 0; k < mono.length; k++) {
    mono[k] = (a[k * 2]! + a[k * 2 + 1]!) / 2;
    peak = Math.max(peak, Math.abs(a[k * 2]!), Math.abs(a[k * 2 + 1]!));
    dc += mono[k]! / mono.length;
    if (k) jump = Math.max(jump, Math.abs(mono[k]! - mono[k - 1]!));
  }
  const all = loud(mono);
  const small = loud(phone(mono));
  const why = [
    !Number.isFinite(peak) || peak < 0.003 ? "mudo" : "",
    peak > 0.97 ? "se rompe por fuerte" : "",
    Math.abs(dc) > 0.004 ? "corrido de su centro" : "",
    jump > 0.6 ? "truena" : "",
    small < -36 ? "no se oye en un teléfono" : "",
    kind === "musica" && all > -6 ? "la música tapa lo demás" : "",
  ].filter(Boolean);
  if (why.length) bad++;
  console.log(`${kind.padEnd(9)} ${name.padEnd(14)}${all.toFixed(1).padStart(7)}${small.toFixed(1).padStart(11)}${db(peak).toFixed(1).padStart(8)}${why.length ? `   ✗ ${why.join(", ")}` : ""}`);
  if (DIR) writeFileSync(`${DIR}/${kind}-${name.replaceAll(" ", "-")}.wav`, wav(a));
}
for (const e of errors) console.log(`  ✗ ${e}`);
await b.close();
await vite.close();
process.exit(bad || errors.length ? 1 : 0);
