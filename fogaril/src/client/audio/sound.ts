/**
 * Música y sonidos de Fogaril, hechos al momento y sin un solo archivo: cuerdas pulsadas, flauta, zumbido, cuernos y tambores.
 * El tema es propio: re dórico, a dos tiempos de tres, dieciséis compases.
 */
import type { Sfx } from "../render/battle.ts";
import { saved } from "../app.ts";

export type Mode = "titulo" | "ciudad" | "mapa" | "batalla";
export type Ui = "toque" | "abre" | "construye" | "listo" | "moneda" | "entrena" | "estudia" | "dragona" | "victoria" | "derrota" | "alerta" | "error" | "marcha" | "nace" | "tic" | "cofre" | "vela";

const SR = 32_000;
const TAU = Math.PI * 2;
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (n: string, up = 0): number => 440 * 2 ** ((STEP[n[0]!]! + (n[1] === "#" ? 1 : 0) + 12 * (Number(n.at(-1)) + 1) - 69) / 12 + up);

/* ------------------------------------------------------------------- partitura */

type Note = [n: string, at: number, len: number];
const score = (s: string): Note[][] =>
  s.split("|").map((bar) => {
    let t = 0;
    return bar.trim().split(/\s+/).map((x) => {
      const [n, l] = x.split(":") as [string, string];
      const o: Note = [n, t, Number(l)];
      t += Number(l);
      return o;
    });
  });
const THEME = score(
  "A4:3 D5:2 E5:1 | F5:3 E5:1 D5:1 C5:1 | E5:3 C5:2 G4:1 | A4:6 | A4:3 D5:2 E5:1 | F5:2 G5:1 A5:3 | G5:2 E5:1 C5:2 E5:1 | D5:6 |" +
    "A5:3 G5:2 F5:1 | G5:3 E5:2 C5:1 | D5:2 G5:1 B5:2 A5:1 | A5:3 E5:3 | F5:2 E5:1 D5:2 C5:1 | B4:2 D5:1 G4:3 | C5:2 E5:1 D5:2 C5:1 | D5:6",
);
const CHORDS = "Dm Dm C Am Dm F C Dm F C G Am F G Am Dm".split(" ");
const VOICE: Record<string, string[]> = {
  Dm: ["D3", "A3", "D4", "F4", "A4", "D5"], C: ["C3", "G3", "C4", "E4", "G4", "C5"], Am: ["A2", "E3", "A3", "C4", "E4", "A4"],
  F: ["F2", "C3", "A3", "C4", "F4", "A4"], G: ["G2", "D3", "B3", "D4", "G4", "B4"],
};
const ARPS = [[0, 2, 3, 4, 3, 2], [0, 1, 2, 3, 4, 5], [0, 3, 2, 4, 3, 2], [0, 2, 4, 5, 4, 2], [0, 1, 3, 2, 4, 3]];

/* ---------------------------------------------------------- instrumentos en memoria */

/** Cuerda pulsada (Karplus-Strong) con afinación fina y caja de madera. */
function pluck(f: number, secs: number, bright: number): Float32Array {
  const n = Math.floor(SR * secs);
  const out = new Float32Array(n);
  const p = SR / f - 0.5;
  const N = Math.max(2, Math.floor(p));
  const fr = p - N;
  const C = (1 - fr) / (1 + fr);
  const d = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) {
    lp += ((Math.random() * 2 - 1) - lp) * bright;
    d[i] = lp;
  }
  // se pulsa a un quinto de la cuerda: quita brillo de lata
  const pos = Math.max(1, Math.floor(N / 5));
  const e = d.slice();
  let mean = 0;
  for (let i = 0; i < N; i++) mean += d[i]! / N;
  for (let i = 0; i < N; i++) d[i] = (e[i]! - mean - (e[(i + N - pos) % N]! - mean) * 0.75) * 1.3;
  const g = 0.001 ** (1 / (f * secs * 0.95));
  let i = 0;
  let last = 0;
  let ax = 0;
  let ay = 0;
  let b1 = 0;
  let b2 = 0;
  const w = TAU * (190 / SR);
  const r = 0.985;
  for (let k = 0; k < n; k++) {
    const x = d[i]!;
    const y = (x * 0.5 + last * 0.5) * g;
    last = x;
    ay = C * y + ax - C * ay;
    ax = y;
    d[i] = ay;
    if (++i === N) i = 0;
    // una resonancia de caja alrededor de 190 Hz
    const b = x * 0.03 + 2 * r * Math.cos(w) * b1 - r * r * b2;
    b2 = b1;
    b1 = b;
    out[k] = (x * 0.8 + b * 0.5) * Math.min(1, (n - k) / (SR * 0.25));
  }
  return out;
}
function bell(f: number, secs: number): Float32Array {
  const n = Math.floor(SR * secs);
  const out = new Float32Array(n);
  const parts: [number, number, number][] = [[0.5, 0.35, 1], [1, 1, 0.8], [1.19, 0.5, 0.6], [2, 0.6, 0.45], [2.74, 0.34, 0.3], [4.07, 0.2, 0.17], [5.4, 0.12, 0.1]];
  for (const [r, a, d] of parts) for (let k = 0; k < n; k++) out[k]! += Math.sin((TAU * f * r * k) / SR) * a * Math.exp(-k / (SR * secs * d * 0.32)) * 0.3;
  for (let k = 0; k < 60; k++) out[k]! *= k / 60;
  return out;
}
/** Tambor de parche. `mid` es el cuerpo del golpe: sin él, un tambor grave no existe en la bocina de un teléfono. */
function drum(f0: number, f1: number, secs: number, skin: number, mid: number): Float32Array {
  const n = Math.floor(SR * secs);
  const out = new Float32Array(n);
  let ph = 0;
  let pm = 0;
  let lp = 0;
  for (let k = 0; k < n; k++) {
    const t = k / SR;
    const fall = Math.exp(-t * 26);
    ph += (TAU * (f1 + (f0 - f1) * fall)) / SR;
    pm += (TAU * mid * (1 + 0.45 * fall)) / SR;
    lp += ((Math.random() * 2 - 1) - lp) * 0.22;
    const body = 0.5 * Math.sin(pm) * Math.exp(-t * 17) + 0.28 * Math.sin(pm * 1.47) * Math.exp(-t * 27);
    out[k] = Math.tanh((Math.sin(ph) * Math.exp((-t * 4.6) / secs) + 0.35 * Math.sin(ph * 1.58) * Math.exp((-t * 9) / secs) + body + lp * skin * (Math.exp(-t * 55) + 0.3 * Math.exp(-t * 16))) * 1.5) * 0.8;
  }
  return out;
}
function noise(secs: number): Float32Array {
  const out = new Float32Array(Math.floor(SR * secs));
  for (let k = 0; k < out.length; k++) out[k] = Math.random() * 2 - 1;
  return out;
}
/** Garganta de dragona: varias voces graves que tiemblan, soplo y una boca que se abre. */
function roar(secs: number, f0: number, size: number): Float32Array {
  const n = Math.floor(SR * secs);
  const out = new Float32Array(n);
  const ph = [0, 0, 0, 0];
  const det = [1, 1.012, 0.503, 1.497];
  const F: [number, number, number][] = [[430 / size, 0.985, 1], [980 / size, 0.975, 0.75], [2300 / size, 0.96, 0.4]];
  const s = F.map(() => [0, 0]);
  let rough = 0;
  let to = 0;
  for (let k = 0; k < n; k++) {
    const t = k / n;
    const open = Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.6;
    const f = f0 * (0.72 + 0.62 * Math.sin(Math.min(1, t * 1.5) * Math.PI) ** 1.4 - 0.2 * t);
    // tiembla sin saltos: un cambio de golpe se oye como chasquido
    if (k % 90 === 0) to = Math.random() * 2 - 1;
    rough += (to - rough) * 0.03;
    let x = 0;
    for (let v = 0; v < 4; v++) {
      ph[v] = (ph[v]! + (f * det[v]! * (1 + rough * 0.05)) / SR) % 1;
      x += (ph[v]! * 2 - 1) * (v === 2 ? 0.9 : 0.5);
    }
    x = x * (0.66 + 0.34 * Math.sin((TAU * 27 * k) / SR + rough)) + (Math.random() * 2 - 1) * (0.5 + 0.7 * t);
    let y = 0;
    F.forEach(([hzF, r, a], i) => {
      const w = (TAU * hzF * (0.7 + 0.5 * open)) / SR;
      const q = s[i]!;
      const o = x * (1 - r) + 2 * r * Math.cos(w) * q[0]! - r * r * q[1]!;
      q[1] = q[0]!;
      q[0] = o;
      y += o * a;
    });
    out[k] = Math.tanh(y * 1.5) * open * Math.min(1, k / 900) * Math.min(1, (n - k) / (SR * 0.3));
  }
  return out;
}

/* ---------------------------------------------------------------------- aparato */

/** Cada cuánto puede repetirse un sonido de batalla, en segundos. */
const REST: Partial<Record<Sfx, number>> = { flecha: 0.11, arpon: 0.14, fuego: 0.16, boom: 0.12, golpe: 0.09, cae: 0.13, alza: 0.9, bala: 0.25, muro: 1, panico: 1 };

class Sound {
  vol = { m: 0.6, s: 0.8 };
  private c: AudioContext | null = null;
  private mus!: GainNode;
  private sfx!: GainNode;
  private wet!: GainNode;
  private bufs = new Map<string, AudioBuffer>();
  private mode: Mode | null = null;
  private bus: GainNode | null = null;
  private wind: { g: GainNode; stop: () => void } | null = null;
  private next = 0;
  private bar = 0;
  private timer = 0;
  private last = new Map<string, number>();

  constructor() {
    const v = saved.get("volumen").split(",").map(Number);
    if (v.length === 2 && v.every((x) => x >= 0 && x <= 1)) this.vol = { m: v[0]!, s: v[1]! };
  }
  /** Los navegadores solo dejan sonar después de un toque. */
  unlock = (): void => {
    if (this.c) {
      if (this.c.state === "suspended" && !document.hidden) void this.c.resume();
      return;
    }
    try {
      const c = new AudioContext({ latencyHint: "interactive" });
      this.build(c);
      void c.resume();
      document.addEventListener("visibilitychange", () => void (document.hidden ? c.suspend() : c.resume()));
    } catch {
      this.c = null;
      return;
    }
    const m = this.mode;
    this.mode = null;
    if (m) this.music(m);
  };
  /** Conecta la mesa de mezcla. Sirve también con un contexto fuera de línea, para revisar cómo suena. */
  build(c: BaseAudioContext): void {
    this.c = c as AudioContext;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -12;
    lim.ratio.value = 5;
    lim.attack.value = 0.004;
    lim.release.value = 0.2;
    // último freno: dobla los picos en vez de romperlos
    const soft = c.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) curve[i] = Math.tanh((i / 512 - 1) * 1.6) * 0.86;
    soft.curve = curve;
    const out = c.createGain();
    out.gain.value = 0.62;
    lim.connect(out).connect(soft).connect(c.destination);
    // por debajo de esto nada se oye y solo gasta fuerza
    const low = c.createBiquadFilter();
    low.type = "highpass";
    low.frequency.value = 34;
    low.connect(lim);
    this.mus = c.createGain();
    this.sfx = c.createGain();
    this.mus.gain.value = this.vol.m * 0.9;
    this.sfx.gain.value = this.vol.s;
    this.mus.connect(low);
    this.sfx.connect(low);
    // sala de piedra
    const ir = c.createBuffer(2, Math.floor(c.sampleRate * 1.9), c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let k = 0; k < d.length; k++) {
        const t = k / d.length;
        lp += ((Math.random() * 2 - 1) - lp) * (0.62 - 0.5 * t);
        d[k] = lp * (1 - t) ** 2.6 * Math.exp(-3.1 * t) * (k < 400 ? k / 400 : 1);
      }
    }
    const conv = c.createConvolver();
    conv.buffer = ir;
    this.wet = c.createGain();
    this.wet.gain.value = 0.85;
    this.wet.connect(conv);
    conv.connect(low);
  }
  set(k: "m" | "s", v: number): void {
    this.vol[k] = v;
    saved.set("volumen", `${this.vol.m},${this.vol.s}`);
    if (!this.c) return;
    (k === "m" ? this.mus : this.sfx).gain.setTargetAtTime(k === "m" ? v * 0.9 : v, this.c.currentTime, 0.05);
  }

  /* -------------------------------------------------------------------- voces */

  private buf(k: string, make: () => Float32Array): AudioBuffer {
    let b = this.bufs.get(k);
    if (!b) {
      const d = make();
      b = this.c!.createBuffer(1, d.length, SR);
      b.getChannelData(0).set(d);
      this.bufs.set(k, b);
    }
    return b;
  }
  private hit(b: AudioBuffer, t: number, v: number, to: AudioNode, o: { rate?: number; pan?: number; wet?: number; lp?: number; hp?: number } = {}): AudioBufferSourceNode {
    const c = this.c!;
    const s = c.createBufferSource();
    s.buffer = b;
    if (o.rate) s.playbackRate.value = o.rate;
    let n: AudioNode = s;
    if (o.lp || o.hp) {
      const f = c.createBiquadFilter();
      f.type = o.lp ? "lowpass" : "highpass";
      f.frequency.value = o.lp ?? o.hp ?? 1000;
      n = n.connect(f);
    }
    const g = c.createGain();
    g.gain.value = v;
    n = n.connect(g);
    if (o.pan) {
      const p = c.createStereoPanner();
      p.pan.value = o.pan;
      n = n.connect(p);
    }
    n.connect(to);
    if (o.wet) this.send(n, o.wet, to);
    s.start(t);
    return s;
  }
  /** Manda una parte a la sala, respetando el volumen de quien la manda. */
  private send(n: AudioNode, k: number, to: AudioNode): void {
    const g = this.c!.createGain();
    g.gain.value = k * (to === this.sfx ? this.vol.s : this.vol.m * 0.9);
    n.connect(g);
    g.connect(this.wet);
  }
  private string(n: string, t: number, v: number, to: AudioNode, pan = 0, up = 0): void {
    const f = hz(n, up);
    const secs = f < 100 ? 3.4 : f < 260 ? 2.9 : 2.2;
    this.hit(this.buf(`cuerda${Math.round(f)}`, () => pluck(f, secs, f < 200 ? 0.42 : 0.58)), t, v, to, { pan, wet: v * 0.5 });
  }
  private flute(n: string, t: number, len: number, v: number, to: AudioNode, up = 0): void {
    const c = this.c!;
    const f = hz(n, up);
    const g = c.createGain();
    const a = Math.min(0.09, len * 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setTargetAtTime(v * 0.8, t + a, 0.2);
    g.gain.setTargetAtTime(0, t + len * 0.93, 0.06);
    const vib = c.createOscillator();
    vib.frequency.value = 4.9;
    const deep = c.createGain();
    deep.gain.setValueAtTime(0, t);
    deep.gain.linearRampToValueAtTime(14, t + Math.min(0.7, len));
    vib.connect(deep);
    const end = t + len + 0.4;
    for (const [r, k] of [[1, 1], [2, 0.3], [3, 0.1], [4, 0.03]] as const) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(f * r * 0.985, t);
      o.frequency.linearRampToValueAtTime(f * r, t + 0.06);
      deep.connect(o.detune);
      const h = c.createGain();
      h.gain.value = k;
      o.connect(h).connect(g);
      o.start(t);
      o.stop(end);
    }
    const s = c.createBufferSource();
    s.buffer = this.buf("aire", () => noise(2.5));
    s.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f * 2;
    bp.Q.value = 1.4;
    const h = c.createGain();
    h.gain.setValueAtTime(0.22, t);
    h.gain.setTargetAtTime(0.06, t + 0.05, 0.05);
    s.connect(bp).connect(h).connect(g);
    s.start(t, Math.random() * 2);
    s.stop(end);
    vib.start(t);
    vib.stop(end);
    g.connect(to);
    this.send(g, 0.7, to);
  }
  private horn(n: string, t: number, len: number, v: number, to: AudioNode, up = 0): void {
    const c = this.c!;
    const f = hz(n, up);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(f * 1.4, t);
    lp.frequency.linearRampToValueAtTime(f * 5, t + 0.14);
    lp.frequency.setTargetAtTime(f * 2.6, t + 0.16, 0.3);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.07);
    g.gain.setTargetAtTime(v * 0.72, t + 0.1, 0.2);
    g.gain.setTargetAtTime(0, t + len * 0.9, 0.09);
    for (const d of [-7, 5, 0]) {
      const o = c.createOscillator();
      o.type = d ? "sawtooth" : "triangle";
      o.frequency.setValueAtTime(f * 0.97, t);
      o.frequency.linearRampToValueAtTime(f, t + 0.07);
      o.detune.value = d;
      o.connect(lp);
      o.start(t);
      o.stop(t + len + 0.6);
    }
    lp.connect(g).connect(to);
    this.send(g, 0.6, to);
  }
  private drumAt(k: "gran" | "medio" | "marco" | "seco", t: number, v: number, to: AudioNode, pan = 0): void {
    const m: Record<string, [number, number, number, number, number]> = { gran: [150, 47, 1.1, 0.9, 310], medio: [210, 84, 0.55, 1, 400], marco: [190, 92, 0.42, 1.5, 460], seco: [420, 190, 0.16, 2, 760] };
    this.hit(this.buf(`tambor${k}`, () => drum(...m[k]!)), t, v * (0.92 + Math.random() * 0.16), to, { pan, wet: v * 0.35, rate: 0.985 + Math.random() * 0.03 });
  }
  /** Ruido con filtro que se mueve: viento, fuego, flechas, telas. */
  private gust(t: number, len: number, v: number, f0: number, f1: number, q: number, to: AudioNode, o: { a?: number; type?: BiquadFilterType; wet?: number; pan?: number } = {}): void {
    const c = this.c!;
    const s = c.createBufferSource();
    s.buffer = this.buf("aire", () => noise(2.5));
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? "bandpass";
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len);
    const g = c.createGain();
    const a = o.a ?? 0.01;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    let n: AudioNode = s.connect(f).connect(g);
    if (o.pan) {
      const p = c.createStereoPanner();
      p.pan.value = o.pan;
      n = n.connect(p);
    }
    n.connect(to);
    if (o.wet) this.send(n, o.wet, to);
    s.start(t, Math.random() * 2);
    s.stop(t + len + 0.05);
  }
  private tone(t: number, len: number, v: number, f0: number, f1: number, type: OscillatorType, to: AudioNode, wet = 0): void {
    const c = this.c!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(to);
    if (wet) this.send(g, wet, to);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  private ring(n: string, t: number, v: number, to: AudioNode, pan = 0, up = 0): void {
    const f = hz(n, up);
    this.hit(this.buf(`campana${Math.round(f)}`, () => bell(f, 2.4)), t, v, to, { pan, wet: v * 0.6 });
  }

  /* ------------------------------------------------------------------- música */

  music(m: Mode | null): void {
    if (m === this.mode) return;
    this.mode = m;
    const c = this.c;
    if (!c) return;
    const t = c.currentTime;
    const old = this.bus;
    if (old) {
      old.gain.cancelScheduledValues(t);
      old.gain.setTargetAtTime(0, t, m === "batalla" ? 0.18 : 0.55);
      setTimeout(() => old.disconnect(), 3500);
    }
    this.wind?.stop();
    this.wind = null;
    this.bus = null;
    clearInterval(this.timer);
    if (!m) return;
    this.open(m, t + (m === "batalla" ? 0.15 : 0.9));
    this.timer = window.setInterval(() => this.pump(), 160);
    this.pump();
  }
  /** Prepara el canal de una pieza. */
  open(m: Mode, t: number): void {
    const c = this.c!;
    this.mode = m;
    this.bus = c.createGain();
    this.bus.gain.setValueAtTime(0, Math.max(0, t - 0.1));
    this.bus.gain.linearRampToValueAtTime(m === "batalla" ? 0.5 : 1, t + (m === "batalla" ? 0.05 : 1.6));
    this.bus.connect(this.mus);
    this.next = t;
    this.bar = 0;
    this.breeze(m);
  }
  private pump(): void {
    const c = this.c;
    if (!c || !this.mode || !this.bus || c.state !== "running") return;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.7) this.next += this.write(this.mode, this.bar++, this.next, this.bus);
  }
  /** Viento de altura y, en la ciudad y el título, el zumbido de una zanfona lejana. */
  private breeze(m: Mode): void {
    const c = this.c!;
    const bus = this.bus!;
    const g = c.createGain();
    g.connect(bus);
    const nodes: AudioScheduledSourceNode[] = [];
    const lfo = (rate: number, depth: number, p: AudioParam): void => {
      const o = c.createOscillator();
      o.frequency.value = rate;
      const k = c.createGain();
      k.gain.value = depth;
      o.connect(k).connect(p);
      o.start();
      nodes.push(o);
    };
    const wv = { titulo: 0.05, ciudad: 0.035, mapa: 0.085, batalla: 0.02 }[m];
    const s = c.createBufferSource();
    s.buffer = this.buf("aire", () => noise(2.5));
    s.loop = true;
    s.playbackRate.value = 0.5;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 420;
    f.Q.value = 0.9;
    lfo(0.07, 190, f.frequency);
    const w = c.createGain();
    w.gain.value = wv;
    lfo(0.11, wv * 0.6, w.gain);
    s.connect(f).connect(w).connect(g);
    s.start();
    nodes.push(s);
    const root = m === "batalla" ? 0 : { titulo: 0.032, ciudad: 0.017, mapa: 0.026 }[m];
    if (root) {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 360;
      lp.Q.value = 1.2;
      lfo(0.05, 130, lp.frequency);
      const d = c.createGain();
      d.gain.value = root;
      for (const [n, det] of [["D2", -4], ["D2", 5], ["A2", 0], ["D3", 3]] as const) {
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(n);
        o.detune.value = det;
        o.connect(lp);
        o.start();
        nodes.push(o);
      }
      lp.connect(d).connect(g);
      this.send(d, 0.6, bus);
    }
    this.wind = {
      g,
      stop: () => {
        for (const x of nodes) x.stop(c.currentTime + 3);
      },
    };
  }
  /** Escribe un compás y dice cuánto dura. */
  write(m: Mode, i: number, t0: number, to: AudioNode): number {
    const b = i % 16;
    const pass = Math.floor(i / 16);
    const r = Math.random;
    const chord = VOICE[CHORDS[b]!]!;
    const e = m === "batalla" ? 0.168 : m === "mapa" ? 0.43 : m === "titulo" ? 0.37 : 0.345;
    const t = (k: number): number => t0 + k * e + (r() - 0.5) * 0.012;
    if (m === "batalla") {
      const hot = i >= 8;
      for (const [k, v] of [[0, 1], [3, 0.72]] as const) this.drumAt("gran", t(k), v * 0.8, to);
      if (i % 2) this.drumAt("gran", t(5), 0.5, to);
      for (const k of [2, 4, 5]) if (hot || k !== 4) this.drumAt("medio", t(k), 0.3 + r() * 0.12, to, k === 4 ? -0.3 : 0.3);
      for (let k = 0; k < 6; k++) if (k % 3 !== 0 || r() < 0.4) this.drumAt("seco", t(k), 0.1 + r() * 0.07, to, 0.45);
      if (b % 8 === 7) for (let k = 0; k < 6; k++) this.drumAt("medio", t(k) + e * 0.5, 0.22 + k * 0.06, to, -0.2);
      const root = chord[0]!;
      const oct = Number(root.at(-1)) > 2 ? -1 : 0;
      [0, 1, 2, 3, 4, 5].forEach((k) => {
        if (k === 1 || k === 4) return;
        this.string(k === 5 ? chord[1]! : root, t(k), k % 3 ? 0.42 : 0.6, to, -0.25, oct);
      });
      if (hot && b % 2 === 0) {
        this.horn(chord[0]!, t0, e * 11, 0.075, to);
        this.horn(chord[1]!, t0, e * 11, 0.055, to);
      }
      if (pass % 2 === 1) for (const [n, k, l] of THEME[b]!) this.horn(n, t0 + k * e, l * e, 0.09, to, -1);
      else if (i >= 12 && b % 4 === 3) this.horn("A3", t(3), e * 3, 0.08, to);
      return e * 6;
    }
    if (m === "mapa") {
      const l = [0, 3, 4, 2, 5];
      this.string(chord[0]!, t(0), 0.34, to, -0.2);
      if (r() < 0.75) this.string(chord[l[1 + Math.floor(r() * 4)]!]!, t(2), 0.2, to, 0.3);
      if (r() < 0.6) this.string(chord[l[1 + Math.floor(r() * 4)]!]!, t(4), 0.17, to, 0.1);
      if (b % 4 === 0) this.drumAt("gran", t(0), 0.22, to);
      if (pass % 2 === 1 && b >= 8) for (const [n, k, len] of THEME[b]!) this.flute(n, t0 + k * e, len * e, 0.11, to, -1);
      if (pass % 2 === 0 && b % 8 === 6 && r() < 0.7) this.ring("A5", t(3), 0.05, to, 0.5);
      return e * 6;
    }
    // título y ciudad: arpa que respira, con el tema en flauta cada dos vueltas
    const calm = m === "ciudad" && pass % 3 === 2;
    const arp = ARPS[(b * 7 + pass * 3) % ARPS.length]!;
    arp.forEach((x, k) => {
      if (calm && k % 2) return;
      if (b === 15 && k > 3) return;
      this.string(chord[x]!, t(k), (k === 0 ? 0.4 : k === 3 ? 0.27 : 0.2) * (0.85 + r() * 0.3), to, -0.35 + x * 0.14);
    });
    const sing = m === "titulo" ? true : pass % 3 === 1;
    if (sing) for (const [n, k, len] of THEME[b]!) this.flute(n, t0 + k * e, len * e * (len > 4 ? 0.8 : 0.98), m === "titulo" ? 0.14 : 0.11, to);
    else if (pass % 3 === 2 && b % 2 === 0) for (const [n, k] of THEME[b]!) this.string(n, t(k), 0.24, to, 0.3);
    if (m === "titulo" || pass % 3 === 1) {
      this.drumAt("marco", t(0), 0.24, to);
      this.drumAt("marco", t(3), 0.13, to, 0.2);
      if (b % 2) this.drumAt("marco", t(5), 0.08, to, 0.2);
    }
    if (b === 0 && pass > 0) this.ring("D5", t(0), 0.06, to, -0.4);
    return e * 6;
  }

  /* ------------------------------------------------------------------- sonidos */

  private early(k: string, gap: number): boolean {
    const c = this.c;
    if (!c || c.state === "suspended" || !this.vol.s) return true;
    if (c.currentTime - (this.last.get(k) ?? -9) < gap) return true;
    this.last.set(k, c.currentTime);
    return false;
  }
  play(k: Ui, v = 1): void {
    if (this.early(k, k === "tic" ? 0.03 : 0.05)) return;
    this.ui(k, this.c!.currentTime + 0.005, v);
  }
  ui(k: Ui, t: number, v: number): void {
    const to = this.sfx;
    switch (k) {
      case "toque":
        this.gust(t, 0.05, 0.42 * v, 2300, 900, 1.2, to);
        this.tone(t, 0.08, 0.3 * v, 560, 300, "sine", to);
        return;
      case "abre":
        this.gust(t, 0.22, 0.42 * v, 700, 2600, 0.8, to, { a: 0.05 });
        return;
      case "error":
        this.tone(t, 0.16, 0.3 * v, 340, 220, "triangle", to);
        this.tone(t + 0.11, 0.2, 0.28 * v, 280, 180, "triangle", to);
        return;
      case "construye":
        for (const d of [0, 0.17, 0.34]) {
          this.gust(t + d, 0.05, 0.3 * v, 3200, 1200, 0.9, to);
          this.tone(t + d, 0.09, 0.3 * v, 260, 130, "square", to, 0.1);
          this.hit(this.buf("yunque", () => bell(1870, 0.7)), t + d, 0.11 * v, to, { wet: 0.08, rate: 0.96 + d * 0.2 });
        }
        return;
      case "listo":
        ["A4", "D5", "F5"].forEach((n, i) => this.ring(n, t + i * 0.09, 0.3 * v, to, i * 0.2 - 0.2));
        return;
      case "moneda":
        for (let i = 0; i < 5; i++) this.hit(this.buf("moneda", () => bell(3150, 0.5)), t + i * 0.055 + Math.random() * 0.02, 0.17 * v, to, { rate: 0.86 + Math.random() * 0.4, pan: Math.random() * 0.8 - 0.4, wet: 0.05 });
        this.string("D5", t, 0.35 * v, to);
        this.string("A5", t + 0.07, 0.3 * v, to);
        return;
      case "entrena":
        this.gust(t, 0.34, 0.2 * v, 2600, 7200, 2.4, to, { a: 0.16, wet: 0.2 });
        this.hit(this.buf("acero", () => bell(2480, 1.1)), t + 0.2, 0.13 * v, to, { wet: 0.1 });
        this.drumAt("marco", t + 0.02, 0.4 * v, to);
        return;
      case "estudia":
        this.gust(t, 0.26, 0.3 * v, 1200, 4200, 0.9, to, { a: 0.1 });
        this.gust(t + 0.2, 0.12, 0.22 * v, 3000, 1500, 0.9, to);
        this.ring("E5", t + 0.22, 0.32 * v, to);
        return;
      case "marcha":
        this.drumAt("medio", t, 0.6 * v, to);
        this.drumAt("medio", t + 0.2, 0.45 * v, to);
        this.drumAt("gran", t + 0.4, 0.7 * v, to);
        this.horn("D4", t + 0.05, 0.3, 0.12 * v, to);
        this.horn("A4", t + 0.38, 0.75, 0.14 * v, to);
        return;
      case "alerta":
        for (const d of [0, 0.55, 1.1]) this.ring("D4", t + d, 0.6 * v, to);
        this.drumAt("gran", t, 0.6 * v, to);
        return;
      case "tic":
        // la uña de hueso contra una cabilla
        this.gust(t, 0.025, 0.5 * v, 3400, 1500, 1.6, to, { a: 0.002 });
        this.tone(t, 0.05, 0.34 * v, 880, 520, "triangle", to, 0.06);
        return;
      case "cofre":
        // bisagras que rechinan, el golpe de la tapa y lo que brilla adentro
        this.tone(t, 0.42, 0.1 * v, 210, 330, "sawtooth", to, 0.2);
        this.gust(t, 0.42, 0.16 * v, 900, 1700, 5, to, { a: 0.12 });
        this.drumAt("marco", t + 0.42, 0.55 * v, to);
        ["D5", "A5", "D6", "F6"].forEach((n, i) => this.ring(n, t + 0.5 + i * 0.075, 0.2 * v, to, i * 0.2 - 0.3));
        return;
      case "vela":
        this.gust(t, 0.3, 0.34 * v, 5200, 1500, 0.9, to, { a: 0.02 });
        this.gust(t + 0.09, 0.42, 0.22 * v, 420, 900, 0.8, to, { a: 0.1 });
        this.ring("A5", t + 0.12, 0.12 * v, to);
        return;
      case "dragona":
        this.hit(this.buf("arrullo", () => roar(0.9, 74, 0.72)), t, 0.4 * v, to, { lp: 900, wet: 0.2 });
        return;
      case "nace":
        for (let i = 0; i < 6; i++) this.gust(t + i * 0.13 + Math.random() * 0.05, 0.06, 0.3 * v, 4200, 1600, 1.6, to);
        this.hit(this.buf("chillido", () => roar(0.7, 210, 0.42)), t + 0.95, 0.42 * v, to, { wet: 0.35 });
        ["D4", "A4", "D5", "F5", "A5"].forEach((n, i) => this.string(n, t + 1.3 + i * 0.12, 0.42 * v, to, i * 0.15 - 0.3));
        this.ring("D5", t + 1.95, 0.3 * v, to);
        return;
      case "victoria": {
        const l: [string, number, number][] = [["D4", 0, 0.22], ["D4", 0.24, 0.2], ["A4", 0.46, 0.4], ["G4", 0.9, 0.2], ["A4", 1.12, 0.22], ["D5", 1.36, 1.7]];
        for (const [n, d, len] of l) {
          this.horn(n, t + d, len, 0.15 * v, to);
          this.horn(n, t + d, len, 0.09 * v, to, -1);
        }
        this.horn("F#4", t + 1.36, 1.7, 0.1 * v, to);
        this.horn("A4", t + 1.36, 1.7, 0.1 * v, to);
        for (const d of [0, 0.46, 1.12, 1.36]) this.drumAt("gran", t + d, 0.75 * v, to);
        ["D5", "F#5", "A5"].forEach((n, i) => this.ring(n, t + 1.4 + i * 0.08, 0.2 * v, to));
        return;
      }
      case "derrota":
        for (const [n, d, len] of [["A3", 0, 0.7], ["G3", 0.75, 0.6], ["F3", 1.4, 0.6], ["D3", 2.05, 1.7]] as const) this.horn(n, t + d, len, 0.15 * v, to);
        for (const d of [0, 1.4, 2.05]) this.drumAt("gran", t + d, 0.6 * v, to);
        return;
    }
  }
  battle(k: Sfx, v: number): void {
    if (this.early(k, REST[k] ?? 0.04)) return;
    this.fight(k, this.c!.currentTime + 0.005, v);
  }
  fight(k: Sfx, t: number, v: number): void {
    const to = this.sfx;
    const p = Math.random() * 1.2 - 0.6;
    const r = Math.random();
    switch (k) {
      case "flecha":
        for (let i = 0; i < 2 + v * 4; i++) this.gust(t + Math.random() * 0.13, 0.2 + r * 0.1, 0.42 * v, 1700 + Math.random() * 900, 4600, 3.4, to, { a: 0.03, pan: p });
        this.string("D3", t, 0.22 * v, to, p);
        this.gust(t, 0.03, 0.3 * v, 1900, 900, 1.2, to, { a: 0.002, pan: p });
        return;
      case "arpon":
        this.gust(t, 0.28, 0.6 * v, 900, 2500, 2.6, to, { a: 0.04, pan: p });
        this.tone(t, 0.14, 0.34 * v, 420, 160, "triangle", to);
        this.gust(t, 0.05, 0.4 * v, 1500, 700, 1, to, { pan: p });
        return;
      case "fuego":
        this.gust(t, 0.5, 0.75 * v, 500, 1700, 0.9, to, { a: 0.08, pan: p, wet: 0.15 });
        this.tone(t, 0.3, 0.16 * v, 330, 520, "sine", to, 0.3);
        return;
      case "bala":
        this.gust(t, 0.6, 0.55 * v, 1300, 380, 0.8, to, { a: 0.05, wet: 0.2 });
        this.tone(t, 0.3, 0.2 * v, 130, 60, "sine", to);
        return;
      case "boom":
        this.tone(t, 0.5, 0.55 * v, 120, 38, "sine", to, 0.2);
        this.gust(t, 0.42, 0.4 * v, 1500, 180, 0.7, to, { type: "lowpass", wet: 0.25, pan: p * 0.5 });
        this.gust(t, 0.3, 0.85 * v, 1100, 360, 0.8, to, { a: 0.004, wet: 0.2, pan: p * 0.5 });
        return;
      case "aliento":
        this.hit(this.buf("rugidito", () => roar(0.8, 96, 0.9)), t, 0.35 * v, to, { wet: 0.25 });
        this.gust(t + 0.55, 1.5, 0.75 * v, 420, 900, 0.6, to, { a: 0.35, wet: 0.35 });
        this.gust(t + 0.6, 1.2, 0.35 * v, 2600, 1300, 0.7, to, { a: 0.3 });
        this.tone(t + 0.6, 1.3, 0.3 * v, 58, 42, "sine", to);
        return;
      case "rayo":
        this.gust(t, 0.09, 0.95 * v, 6200, 2400, 0.6, to, { a: 0.002 });
        this.gust(t + 0.05, 0.16, 0.6 * v, 3400, 900, 0.7, to, { a: 0.002 });
        this.gust(t + 0.1, 1.7, 0.6 * v, 320, 70, 0.6, to, { type: "lowpass", a: 0.05, wet: 0.5 });
        return;
      case "rugido":
        this.hit(this.buf("rugido", () => roar(1.9, 68, 1.15)), t, 0.95 * v, to, { wet: 0.7 });
        this.tone(t + 0.1, 1.3, 0.35 * v, 52, 36, "sine", to);
        return;
      case "picado":
        this.tone(t, 0.9, 0.9 * v, 105, 30, "sine", to, 0.4);
        this.gust(t, 1.1, 0.8 * v, 2200, 110, 0.6, to, { type: "lowpass", wet: 0.5 });
        this.gust(t, 0.5, 0.7 * v, 1500, 420, 0.7, to, { a: 0.004, wet: 0.4 });
        this.drumAt("gran", t, 1 * v, to);
        return;
      case "golpe":
        this.hit(this.buf("acero", () => bell(2480, 1.1)), t, 0.36 * v, to, { rate: 0.7 + r * 0.7, pan: p, wet: 0.1 });
        this.gust(t, 0.06, 0.75 * v, 3800, 1500, 1, to, { pan: p });
        return;
      case "cae":
        this.tone(t, 0.16, 0.3 * v, 210, 70, "sine", to);
        this.gust(t, 0.13, 1.5 * v, 1000, 420, 0.8, to, { a: 0.004, pan: p });
        return;
      case "oleada":
        this.horn("D2", t, 1.5, 0.24 * v, to);
        this.horn("A2", t + 0.1, 1.4, 0.15 * v, to);
        this.horn("D3", t + 0.02, 1.4, 0.13 * v, to);
        this.horn("A3", t + 0.12, 1.3, 0.07 * v, to);
        this.drumAt("gran", t, 0.8 * v, to);
        this.drumAt("gran", t + 0.5, 0.6 * v, to);
        return;
      case "muro":
        for (let i = 0; i < 9; i++) {
          const d = i * 0.08 + Math.random() * 0.06;
          this.tone(t + d, 0.4, 0.45 * v, 90 + Math.random() * 60, 34, "sine", to, 0.2);
          this.gust(t + d, 0.3, 0.7 * v, 900 + Math.random() * 900, 340, 0.8, to, { pan: Math.random() - 0.5, wet: 0.2 });
        }
        return;
      case "alza":
        this.tone(t, 0.9, 0.26 * v, 294, 523, "sine", to, 0.5);
        this.tone(t + 0.05, 0.9, 0.18 * v, 311, 554, "sine", to, 0.5);
        return;
      case "panico":
        ["A5", "G5", "E5", "C5", "A4"].forEach((n, i) => this.string(n, t + i * 0.06, 0.4 * v, to, p));
        this.horn("C3", t, 0.5, 0.14 * v, to);
        return;
      case "fin":
        this.drumAt("gran", t, 1, to);
        this.gust(t, 1.2, 0.5, 1200, 320, 0.7, to, { wet: 0.4 });
    }
  }
}
export const snd = new Sound();
