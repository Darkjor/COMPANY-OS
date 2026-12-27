/** La batalla en vivo: dibuja la simulación (que no sabe nada de dibujos) y recoge dónde sopla la dragona. */
import { Battle, BREATH_HALF, BREATH_WIDE, DIVE_AT, DIVE_R, FIELD_X, FIELD_Y, ROAR_R, TICK, type BattleCfg, type Drake, type Ev, type Order, type Squad } from "../../core/battle.ts";
import { UNITS, type SkillId } from "../../core/data.ts";
import { Rng } from "../../core/rng.ts";
import type { LineId, UnitId } from "../../core/types.ts";
import { ART, dragonArt, drawFlight, drawUnit, url } from "../art.ts";
import type { Color, GL } from "../gl.ts";
import { View, type Scene } from "../stage.ts";
import { flame, Fx, rnd } from "./fx.ts";

const SQ = 0.78;
/** Las figuras se dibujan más grandes que el campo para que se lean en un teléfono. */
const BIG = 1.72;
const OWN: Color = [1, 0.72, 0.3];
const FOE: Color = [0.25, 0.95, 0.75];

export type Place = "puerta" | "campamento" | "cumbre" | "garganta";
export type Sfx = "flecha" | "arpon" | "fuego" | "boom" | "aliento" | "rayo" | "rugido" | "picado" | "golpe" | "cae" | "oleada" | "muro" | "alza" | "panico" | "bala" | "fin";

interface Fig {
  x: number; y: number; ox: number; oy: number; sp: number;
  ph: number; atk: number; per: number; row: number; flip: boolean; turn: number; dead: boolean; jx: number; jy: number; late: number;
}
interface Unit { s: Squad; px: number; py: number; f: Fig[]; max: number; last: number }
interface Corpse { x: number; y: number; u: UnitId; row: number; flip: boolean; t: number; k: number; dye: number }
interface Arrow { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; h: number; u: string; seed: number; s: number }
interface Decal { x: number; y: number; r: number; t: number; line: LineId | null; hot: number; seed: number; /** Deja tizne además de fuego. */ mark: boolean }
interface Bolt { p: [number, number][]; t: number }
interface Pop { x: number; y: number; t: number; s: string; c: Color }
interface Wing { x: number; y: number; z: number; ang: number; sc: number; a0: number; kind: SkillId | null; hx: number; hy: number; dx: number; dy: number; cx: number; cy: number; ph: number; gone: number }

const ease = (k: number): number => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Cuántas figuras representan a una escuadra. */
function figures(s: Squad): number {
  const n = s.n0;
  if (s.role === "jefe") return Math.min(3, n);
  if (s.role === "mole" || s.role === "aire") return n <= 5 ? n : Math.min(11, Math.round(3 + Math.sqrt(n)));
  if (s.role === "monta") return n <= 7 ? n : Math.min(20, Math.round(3 + 1.7 * Math.sqrt(n)));
  return n <= 10 ? n : Math.min(32, Math.round(4 + 2.2 * Math.sqrt(n)));
}
const fireOf = (l: LineId | null): [Color, Color] => (l === "tormenta" ? [[0.75, 0.86, 1], [0.32, 0.4, 1]] : l === "basalto" ? [[1, 0.6, 0.22], [0.7, 0.1, 0.02]] : [[1, 0.74, 0.32], [0.95, 0.2, 0.05]]);

/** Hierba quemada: manchas sueltas con borde roto, tierra que asoma y algo de ceniza. */
function sootOf(c: CanvasRenderingContext2D): void {
  let k = 7;
  const r = (): number => ((k = (k * 16807) % 2147483647) / 2147483647);
  const dot = (x: number, y: number, s: number, col: string, a: number): void => {
    const q = c.createRadialGradient(x, y, 0, x, y, s);
    q.addColorStop(0, `rgba(${col},${a})`);
    q.addColorStop(0.55, `rgba(${col},${a * 0.6})`);
    q.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = q;
    c.fillRect(x - s, y - s, s * 2, s * 2);
  };
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.283;
    const d = 98 * r() ** 0.62;
    const f = 1 - d / 118;
    dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 7 + r() * 20 * f, i % 3 ? "44,28,24" : "70,44,30", 0.2 + 0.32 * f);
  }
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.283;
    const d = 92 * Math.sqrt(r());
    dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1.5 + r() * 3, i % 4 ? "24,16,16" : "168,150,140", 0.55);
  }
}
export class BattleScene implements Scene {
  view = new View();
  calm = 60;
  fixed = true;
  b: Battle;
  place: Place;
  speed = 1;
  /** Aún no empieza: se ve el campo formado. */
  ready = true;
  paused = false;
  aim: SkillId | null = null;
  replay = false;
  onAim: ((s: SkillId | null) => void) | null = null;
  onEnd: ((win: 0 | 1) => void) | null = null;
  onSound: ((s: Sfx, v: number) => void) | null = null;
  /** Una vez por segundo de pelea y con cada orden: hay algo nuevo que guardar. */
  onStep: (() => void) | null = null;
  private units = new Map<number, Unit>();
  private corpses: Corpse[] = [];
  private arrows: Arrow[] = [];
  private decals: Decal[] = [];
  private bolts: Bolt[] = [];
  private pops: Pop[] = [];
  private rings: { x: number; y: number; r: number; t: number; dur: number; c: Color }[] = [];
  private wings: [Wing | null, Wing | null] = [null, null];
  private fx = new Fx();
  private rg: Rng;
  private acc = 0;
  private t = 0;
  private wide = false;
  private shake = 0;
  private hand: { x: number; y: number; x0: number; y0: number } | null = null;
  private ended = false;
  private slow = 0;
  private wallHit = 0;

  constructor(cfg: BattleCfg, place: Place, orders: Order[] | null = null) {
    this.place = place;
    this.b = new Battle(cfg, false);
    this.rg = new Rng(cfg.seed ^ 0x5f3a);
    if (orders) {
      this.b.script = [...orders];
      this.replay = true;
    }
    this.fx.max = 1400;
    this.sync(true);
    for (const i of [0, 1] as const) {
      const d = this.b.drakes[i];
      if (d) this.wings[i] = { x: 0, y: i ? 46 : -46, z: 8, ang: 0, sc: 1, a0: -1, kind: null, hx: 0, hy: 0, dx: 0, dy: 0, cx: 0, cy: 0, ph: 0, gone: 0 };
    }
  }
  /** Vuelve a donde iba una batalla que se quedó a medias: la repite de golpe, sin dibujarla. */
  resume(k: number, orders: Order[]): void {
    const b = this.b;
    b.script = [...orders];
    while (b.k < k && !b.over) b.step();
    b.script = [];
    b.ev = [];
    this.units.clear();
    this.sync(true);
    for (const u of this.units.values()) {
      u.last = b.alive(u.s);
      u.f.length = Math.min(u.f.length, this.wanted(u, u.last));
    }
  }
  size(w: number, h: number): void {
    const v = this.view;
    this.wide = w > h * 1.02;
    const fw = Math.max(200, v.ox * 2 > w ? w : w);
    const pad = h - Math.abs(v.oy * 2 - h);
    v.min = 1;
    v.max = 80;
    v.z = this.wide ? Math.min(fw / 75, pad / (FIELD_X * 2 * SQ + 5.5)) : Math.min(fw / 36.5, pad / (FIELD_Y * 2 * SQ + 3));
    v.x = v.y = 0;
  }
  /** Del campo a unidades de pantalla. */
  private at = (x: number, y: number, z = 0): [number, number] => (this.wide ? [y, x * SQ - z * 0.72] : [x, -y * SQ - z * 0.72]);
  private field(px: number, py: number): [number, number] {
    const [a, b] = this.view.world(px, py);
    return this.wide ? [b / SQ, a] : [a, -b / SQ];
  }

  /* ------------------------------------------------------------ de la simulación al dibujo */

  private sync(first = false): void {
    for (const s of this.b.squads) {
      let u = this.units.get(s.id);
      if (!u) {
        const n = figures(s);
        u = { s, px: s.x, py: s.y, f: [], max: n, last: s.n0 };
        const ranks = s.role === "tiro" ? 2.9 : s.role === "monta" ? 1.7 : 2.1;
        const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * ranks))));
        const rows = Math.ceil(n / cols);
        const gx = s.role === "mole" || s.role === "jefe" ? 3.1 : s.role === "aire" ? 3.4 : s.role === "monta" ? 2.3 : 1.22;
        const gy = gx * (s.role === "tiro" ? 1.25 : 1.15);
        const back = s.side === 0 ? -1 : 1;
        for (let i = 0; i < n; i++) {
          const r = Math.floor(i / cols);
          const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
          const ox = ((i % cols) - (inRow - 1) / 2) * gx + (this.rg.next() - 0.5) * gx * 0.34;
          const oy = back * (r - (rows - 1) / 2) * gy + (this.rg.next() - 0.5) * gy * 0.34;
          u.f.push(this.fig(s, s.x + ox, s.y + oy + (first ? 0 : -back * -6), ox, oy));
        }
        this.units.set(s.id, u);
      }
      u.px = s.x;
      u.py = s.y;
    }
  }
  private fig(s: Squad, x: number, y: number, ox: number, oy: number): Fig {
    return { x, y, ox, oy, sp: 0, ph: this.rg.next() * 4, atk: -9, per: 0.85 + this.rg.next() * 0.6, row: this.wide ? 1 : s.side ? 2 : 0, flip: s.side === 0, turn: 0, dead: false, jx: (this.rg.next() - 0.5) * 1.5, jy: (this.rg.next() - 0.5) * 1.5, late: this.rg.next() };
  }
  /** Con cuántas figuras se dibuja una escuadra a la que le quedan n. */
  private wanted(u: Unit, n: number): number {
    return n <= 0 ? 0 : Math.max(1, Math.min(Math.round(u.max * 1.4), Math.ceil((u.max * n) / u.s.n0)));
  }
  private casualties(): void {
    for (const u of this.units.values()) {
      const n = this.b.alive(u.s);
      if (n === u.last) continue;
      const live = u.f.filter((f) => !f.dead);
      const want = this.wanted(u, n);
      if (want < live.length) {
        const front = u.s.side === 0 ? 1 : -1;
        // caen sobre todo los de adelante
        live.sort((a, b) => (b.y - a.y) * front + (b.late - a.late) * 2.2);
        for (const f of live.slice(0, live.length - want)) this.fall(u, f);
      } else if (want > live.length) {
        for (let i = live.length; i < want; i++) {
          const a = live[i % Math.max(1, live.length)];
          const ox = (a?.ox ?? 0) + rnd(-1, 1);
          const oy = (a?.oy ?? 0) + rnd(-1, 1);
          const f = this.fig(u.s, (a?.x ?? u.s.x) + rnd(-1.5, 1.5), (a?.y ?? u.s.y) + rnd(-1.5, 1.5), ox, oy);
          u.f.push(f);
          this.glowUp(f.x, f.y);
        }
      }
      u.last = n;
    }
  }
  private fall(u: Unit, f: Fig): void {
    f.dead = true;
    if (u.s.u === "nacar") return;
    this.corpses.push({ x: f.x, y: f.y, u: u.s.u, row: f.row, flip: f.flip, t: this.t, k: u.s.role === "mole" || u.s.role === "jefe" ? 9 : 5, dye: this.dye(u) });
    if (this.corpses.length > 260) this.corpses.shift();
    this.hear("cae", u.s.role === "mole" || u.s.role === "jefe" ? 1 : 0.5);
    const cold = u.s.side === 1 && u.s.u !== "recluta" && !(u.s.u in ART.uni && this.isOurs(u.s.u));
    for (let i = 0; i < 2; i++) this.fx.put({ x: f.x + rnd(-0.4, 0.4), y: f.y, z: rnd(0.3, 1.4), vx: rnd(-1, 1), vy: rnd(-1, 1), vz: rnd(0.4, 2), life: rnd(0.5, 1.1), s0: 0.8, s1: 2.6, c0: cold ? [0.42, 0.62, 0.56] : [0.62, 0.55, 0.5], a: 0.4, drag: 2 });
  }
  private isOurs(u: UnitId): boolean {
    return "cost" in UNITS[u];
  }
  /** Contra otro señorío los dos bandos traen la misma gente: la del rival cambia de tela. */
  private dye(u: Unit): number {
    return u.s.side === 1 && this.isOurs(u.s.u) ? 1 : 0;
  }
  private glowUp(x: number, y: number): void {
    for (let i = 0; i < 6; i++) this.fx.put({ x: x + rnd(-0.6, 0.6), y: y + rnd(-0.4, 0.4), z: 0, vz: rnd(2, 5), life: rnd(0.5, 1), s0: 0.9, s1: 0, c0: [0.5, 1, 0.8], c1: [0.05, 0.6, 0.45], add: 1, tex: "glow" });
  }

  /* --------------------------------------------------------------------- órdenes */

  arm(s: SkillId | null): void {
    this.aim = this.aim === s ? null : s;
    this.hand = null;
    this.onAim?.(this.aim);
  }
  cast(s: SkillId, x: number, y: number, dx = 0, dy = 1): boolean {
    const ok = this.b.order(s, x, y, dx, dy);
    if (ok && this.aim) this.arm(null);
    return ok;
  }
  down(x: number, y: number): boolean {
    if (!this.aim || this.ready || this.b.over) return false;
    this.hand = { x, y, x0: x, y0: y };
    return true;
  }
  move(x: number, y: number): void {
    if (this.hand) {
      this.hand.x = x;
      this.hand.y = y;
    }
  }
  up(_x: number, _y: number, cancel: boolean): void {
    const h = this.hand;
    const s = this.aim;
    this.hand = null;
    if (!h || !s || cancel) return;
    const [x, y, dx, dy] = this.aimed(h);
    this.cast(s, x, y, dx, dy);
  }
  /** De los dedos al campo: el primer toque es el centro y el arrastre, la dirección. */
  private aimed(h: { x: number; y: number; x0: number; y0: number }): [number, number, number, number] {
    const [x, y] = this.field(h.x0, h.y0);
    const [a, b] = this.field(h.x, h.y);
    const cx = Math.max(-FIELD_X, Math.min(FIELD_X, x));
    const cy = Math.max(-FIELD_Y, Math.min(FIELD_Y, y));
    if (Math.hypot(h.x - h.x0, h.y - h.y0) < 14) return [cx, cy, ...this.best(cx, cy)];
    const l = Math.hypot(a - x, b - y) || 1;
    return [cx, cy, (a - x) / l, (b - y) / l];
  }
  /** Sin arrastre, la pasada sale en la dirección que más enemigos toca. */
  private best(x: number, y: number): [number, number] {
    let out: [number, number] = [0, 1];
    let top = -1;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * i) / 8;
      const d: [number, number] = [Math.sin(a), Math.cos(a)];
      const v = this.touched(x, y, d[0], d[1]).reduce((s, e) => s + e.pool, 0) + (i === 0 ? 1 : 0);
      if (v > top) {
        top = v;
        out = d;
      }
    }
    return out;
  }
  private touched(x: number, y: number, dx: number, dy: number): Squad[] {
    return this.b.squads.filter((e) => {
      if (e.side === 0 || e.pool <= 0) return false;
      const ex = e.x - x;
      const ey = e.y - y;
      return Math.abs(ex * dx + ey * dy) <= BREATH_HALF + e.r * 0.45 && Math.abs(ex * dy - ey * dx) <= BREATH_WIDE + e.r * 0.55;
    });
  }

  /* ---------------------------------------------------------------------- eventos */

  private hear(s: Sfx, v = 1): void {
    this.onSound?.(s, v);
  }
  private from(u: Unit | undefined, i: number): [number, number] {
    const l = u?.f.filter((f) => !f.dead) ?? [];
    const f = l[i % Math.max(1, l.length)];
    return f ? [f.x, f.y] : [u?.s.x ?? 0, u?.s.y ?? 0];
  }
  private event(e: Ev, before: number): void {
    const b = this.b;
    switch (e.k) {
      case "shot": {
        const dur = e.ticks * TICK;
        if (e.u === "dragon") {
          const w = this.wings[e.side]!;
          const t = this.units.get(e.b);
          const foe = this.wings[e.side ? 0 : 1];
          const to: [number, number] = t ? [t.s.x, t.s.y] : [foe?.x ?? 0, foe?.y ?? 0];
          this.arrows.push({ x0: w.x, y0: w.y + (e.side ? -4 : 4), x1: to[0], y1: to[1], t: this.t, dur, h: w.z, u: "dragon", seed: rnd(9), s: e.side });
          this.hear("bala", 0.6);
          return;
        }
        const t = this.units.get(e.b);
        if (!t) return;
        if (e.u === "muro") {
          for (let i = 0; i < 4; i++) this.arrows.push({ x0: rnd(-14, 14), y0: b.wall!.y, x1: t.s.x + rnd(-t.s.r, t.s.r) * 0.6, y1: t.s.y + rnd(-1, 1), t: this.t + rnd(0.2), dur, h: 3, u: "muro", seed: rnd(9), s: e.side });
          this.hear("arpon", 0.5);
          return;
        }
        const a = this.units.get(e.a);
        if (!a) return;
        const live = a.f.filter((f) => !f.dead);
        const magic = e.u === "mago" || e.u === "farera" || e.u === "nacar";
        const n = magic ? Math.min(5, Math.max(1, Math.round(live.length / 3))) : Math.min(16, live.length);
        for (const f of live) f.atk = this.t + f.late * 0.22;
        for (let i = 0; i < n; i++) {
          const [x, y] = this.from(a, Math.floor((i * live.length) / n));
          const d = magic ? 0 : rnd(0.22);
          this.arrows.push({ x0: x, y0: y, x1: t.s.x + rnd(-1, 1) * t.s.r * 0.95, y1: t.s.y + rnd(-1, 1) * t.s.r * 0.8, t: this.t + d + 0.1, dur: Math.max(0.16, dur - 0.1), h: 0.2 * Math.hypot(t.s.x - x, t.s.y - y) + 0.6, u: e.u, seed: rnd(9), s: e.side });
        }
        this.hear(magic ? "fuego" : e.u === "arponero" ? "arpon" : "flecha", Math.min(1, 0.35 + live.length / 40));
        return;
      }
      case "boom": {
        const big = e.r > 3.5 || e.u === "nacar";
        const cold = e.u === "nacar" || e.u === "farera" || e.u === "gigante" || e.u === "sargazo" || e.u === "anclas";
        this.boom(e.x, e.y, e.r, cold, big);
        if (e.u === "dragon" && e.r === DIVE_R) {
          this.shake = Math.max(this.shake, 1);
          this.rings.push({ x: e.x, y: e.y, r: DIVE_R * 2.6, t: this.t, dur: 0.55, c: [1, 0.8, 0.5] });
          this.hear("picado", 1);
          this.count(e.x, e.y, before);
        } else this.hear("boom", big ? 1 : 0.4);
        return;
      }
      case "burn": {
        for (let i = -1; i <= 1; i++) this.decals.push({ x: e.x + e.dx * i * 2.1 + (i ? 0 : rnd(-0.5, 0.5)), y: e.y + e.dy * i * 2.1, r: BREATH_WIDE * 1.05, t: this.t, line: e.line, hot: e.line === "brasa" ? 4.6 : 3.4, seed: rnd(99), mark: !i });
        if (this.decals.length > 60) this.decals.splice(0, this.decals.length - 60);
        const [c0, c1] = fireOf(e.line);
        for (let i = 0; i < 38; i++) {
          const k = rnd(-3.2, 3.2);
          const s = rnd(-1, 1) * BREATH_WIDE;
          this.fx.put({ x: e.x + e.dx * k + e.dy * s, y: e.y + e.dy * k - e.dx * s, z: rnd(0.6), vx: e.dx * rnd(3, 9) + rnd(-1, 1), vy: e.dy * rnd(3, 9) + rnd(-1, 1), vz: rnd(1, 6), life: rnd(0.4, 1.1), s0: rnd(2, 3.8), s1: rnd(0.4, 1), c0, c1, a: 0.9, add: 0.9, drag: 1.6 });
          if (i % 3 === 0) this.fx.put({ x: e.x + e.dx * k + e.dy * s, y: e.y + e.dy * k - e.dx * s, z: 1.4, vz: rnd(1.6, 3.4), vx: rnd(-0.5, 0.5), life: rnd(1.4, 2.8), s0: 1.8, s1: 5.4, c0: [0.17, 0.13, 0.15], a: 0.44 });
        }
        this.shake = Math.max(this.shake, 0.42);
        this.count(e.x, e.y, before);
        return;
      }
      case "skill": {
        const w = this.wings[e.side];
        if (e.chain) {
          const p: [number, number][] = [[w?.x ?? e.x, w?.y ?? e.y], ...e.chain];
          this.bolts.push({ p, t: this.t });
          for (const [x, y] of e.chain) this.boom(x, y, 2.4, false, false, true);
          this.shake = Math.max(this.shake, 0.6);
          this.hear("rayo", 1);
          this.count(e.x, e.y, before);
          return;
        }
        if (!w) return;
        w.a0 = this.t;
        w.kind = e.s;
        w.hx = w.x;
        w.hy = w.y;
        w.dx = e.dx;
        w.dy = e.dy;
        w.cx = e.x;
        w.cy = e.y;
        if (e.s === "rugido") {
          for (let i = 0; i < 3; i++) this.rings.push({ x: w.x, y: w.y, r: ROAR_R * 2.2, t: this.t + i * 0.13, dur: 0.9, c: e.line === "basalto" ? [1, 0.75, 0.5] : [1, 0.9, 0.75] });
          this.shake = 1.1;
          this.hear("rugido", 1);
        } else if (e.s === "aliento") this.hear("aliento", 1);
        return;
      }
      case "wave":
        this.shake = 0.3;
        this.hear("oleada", 1);
        return;
      case "wallDown": {
        const y = b.wall!.y;
        for (let i = 0; i < 80; i++) this.fx.put({ x: rnd(-18, 18), y: y + rnd(-1, 1), z: rnd(3), vx: rnd(-3, 3), vy: rnd(-3, 3), vz: rnd(1, 7), life: rnd(0.8, 2), s0: rnd(1, 3), s1: rnd(4, 7), c0: [0.55, 0.51, 0.53], a: 0.6, drag: 1.2 });
        this.shake = 1.4;
        this.hear("muro", 1);
        return;
      }
      case "heal": {
        const u = this.units.get(e.id);
        if (u) for (let i = 0; i < 5; i++) this.fx.put({ x: u.s.x + rnd(-u.s.r, u.s.r), y: u.s.y + rnd(-1, 1), vz: rnd(1.5, 3.4), life: rnd(0.6, 1.1), s0: 0.7, s1: 0, c0: [0.55, 1, 0.8], add: 1, tex: "glow" });
        return;
      }
      case "rise":
        for (let i = 0; i < Math.min(8, 2 + e.n); i++) this.glowUp(e.x + rnd(-1.6, 1.6), e.y + rnd(-1.2, 1.2));
        if (Math.random() < 0.3) this.hear("alza", 0.5);
        return;
      case "panic":
        this.pops.push({ x: 0, y: e.side ? 24 : -24, t: this.t, s: e.side ? "¡Se desbandan!" : "¡Pánico entre los arqueros!", c: e.side ? [1, 0.85, 0.45] : [1, 0.5, 0.42] });
        this.hear("panico", 1);
        return;
      case "drakeOut": {
        const w = this.wings[e.side];
        if (w) w.gone = this.t;
        this.pops.push({ x: 0, y: e.side ? 26 : -26, t: this.t, s: e.side ? "Su dragona se retira" : "Tu dragona se retira", c: [1, 0.8, 0.5] });
        return;
      }
      case "end":
        this.hear("fin", e.win === 0 ? 1 : 0);
    }
  }
  /** Número de caídos que deja un golpe de la dragona. */
  private count(x: number, y: number, before: number): void {
    const n = before - this.foes();
    if (n > 0) this.pops.push({ x: x + rnd(-1, 1), y: y + 3, t: this.t, s: `−${n.toLocaleString("es-MX")}`, c: [1, 0.86, 0.42] });
  }
  private foes(): number {
    let n = 0;
    for (const s of this.b.squads) if (s.side === 1) n += this.b.alive(s);
    return n;
  }
  private boom(x: number, y: number, r: number, cold: boolean, big: boolean, volt = false): void {
    const [c0, c1]: [Color, Color] = volt ? [[0.85, 0.92, 1], [0.35, 0.45, 1]] : cold ? [[0.6, 1, 0.85], [0.05, 0.5, 0.42]] : [[1, 0.78, 0.36], [0.92, 0.2, 0.05]];
    for (let i = 0; i < (big ? 44 : 14); i++) {
      const a = rnd(Math.PI * 2);
      const v = rnd(1, 3.4) * r;
      this.fx.put({ x, y, z: 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(1, 4) * Math.sqrt(r), life: rnd(0.3, 0.8), s0: rnd(0.8, 1.6) * Math.sqrt(r), s1: 0.2, c0, c1, a: 0.95, add: 0.95, drag: 2.6 });
      if (i % 3 === 0) this.fx.put({ x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.5, z: 0.4, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, vz: rnd(0.8, 2.4), life: rnd(0.8, 1.8), s0: r * 0.6, s1: r * 1.7, c0: [0.3, 0.26, 0.28], a: big ? 0.5 : 0.28 });
    }
    this.fx.put({ x, y, z: 0.5, life: 0.22, s0: r * 3.4, s1: r * 4.4, c0, a: 0.9, add: 1, tex: "glow" });
    if (big) this.shake = Math.max(this.shake, 0.6);
  }

  /* ----------------------------------------------------------------------- cuadro */

  private tickSim(): void {
    for (const u of this.units.values()) {
      u.px = u.s.x;
      u.py = u.s.y;
    }
    const before = this.foes();
    const wall = this.b.wall?.hp ?? 0;
    const said = this.b.orders.length;
    this.b.step();
    this.sync2();
    this.casualties();
    for (const e of this.b.ev) this.event(e, before);
    if (this.b.wall && this.b.wall.hp < wall) this.wallHit = this.t;
    if (this.b.k % 10 === 0 || this.b.orders.length !== said || this.b.over) this.onStep?.();
  }
  /** Escuadras nuevas (oleadas): entran desde el borde. */
  private sync2(): void {
    for (const s of this.b.squads) {
      if (this.units.has(s.id)) continue;
      const keep = [...this.units.values()].map((u) => [u, u.px, u.py] as const);
      this.sync();
      for (const [u, x, y] of keep) {
        u.px = x;
        u.py = y;
      }
      return;
    }
  }
  frame(g: GL, _t: number, dt0: number): void {
    const dt = this.paused ? 0 : dt0 * this.speed * (this.aim && !this.replay ? 0.32 : 1) * (this.slow > 0 ? 0.35 : 1);
    if (this.slow > 0) this.slow -= dt0;
    this.t += dt;
    if (!this.ready && !this.b.over) {
      this.acc += dt;
      while (this.acc >= TICK && !this.b.over) {
        this.acc -= TICK;
        this.tickSim();
      }
    }
    if (this.b.over && !this.ended) {
      this.ended = true;
      this.slow = 1.1;
      this.aim = null;
      this.onAim?.(null);
      this.onEnd?.(this.b.win);
    }
    this.fx.step(dt);
    this.shake = Math.max(0, this.shake - dt0 * 2.2);
    const v = this.view;
    const q = this.shake * this.shake * 9;
    g.cam(v.x, v.y, v.z, v.ox + Math.sin(this.t * 71) * q, v.oy + Math.cos(this.t * 83) * q);
    this.ground(g);
    this.wall(g, false);
    this.bodies(g, dt);
    // la sombra cae sobre el suelo, debajo del fuego; la dragona se pinta al final, encima de todo
    const up = this.fliers(g, dt);
    this.fx.draw(g, this.at);
    this.shots(g);
    this.flashes(g);
    for (const draw of up) draw();
    this.target(g);
    this.words(g);
    if (this.place === "garganta" || this.place === "campamento") g.mist(this.t * 1.2, [0.42, 0.56, 0.56], [0.2, 0.28, 0.3], [], this.place === "garganta" ? 0.42 : 0.26, 0.55);
  }
  private ground(g: GL): void {
    const v = this.view;
    const need = Math.max(1, (Math.max(v.ox, v.W - v.ox) * 2) / v.z / 104, (Math.max(v.oy, v.H - v.oy) * 2) / v.z / (104 * SQ));
    // la puerta tiene camino y muralla: acostada usa su propia vista, con la ciudad a la izquierda
    const lying = `${this.place}_l`;
    g.draw(g.img(url(`campo/${this.wide && ART.campo.includes(lying) ? lying : this.place}`)), 0, 0, 104 * need, 104 * SQ * need);
    for (const d of this.decals) {
      const age = this.t - d.t;
      const [x, y] = this.at(d.x, d.y);
      const gone = Math.max(0, 1 - Math.max(0, age - 16) / 8);
      // un solo tizne por soplo: si cada llama deja el suyo, se enciman y queda una mancha negra
      if (d.mark) {
        g.draw(g.keep("tizne", 256, sootOf), x, y, d.r * 3.1, d.r * 3.1 * SQ, 0, 0, 1, 1, 0.6 * gone * Math.min(1, age * 2.5), null, 0, d.seed);
      }
      const h = 1 - age / d.hot;
      if (h > 0) {
        const [c0, c1] = fireOf(d.line);
        g.draw(g.glow, x, y, d.r * 3.6, d.r * 3.6 * SQ, 0, 0, 1, 1, 0.7 * h, c1, 1);
        for (let i = 0; i < 4; i++) {
          const a = d.seed + i * 1.9;
          const [fx, fy] = this.at(d.x + Math.cos(a) * d.r * 0.62, d.y + Math.sin(a) * d.r * 0.62);
          const k = (this.t * 1.7 + i * 0.27 + d.seed) % 1;
          g.draw(g.soft, fx, fy - k * 2.4, 2.2 * (1 - k * 0.7) * (0.4 + h), 3 * (1 - k * 0.7) * (0.4 + h), 0, 0, 1, 1, (1 - k) * Math.min(1, h * 1.8), k < 0.4 ? c0 : c1, 0.9);
        }
      }
    }
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i]!;
      const age = this.t - c.t;
      if (age > c.k + 2.5) {
        this.corpses.splice(i, 1);
        continue;
      }
      const [x, y] = this.at(c.x, c.y);
      const a = age > c.k ? 1 - (age - c.k) / 2.5 : 1;
      g.draw(g.soft, x, y, 1.9, 0.9, 0, 0, 1, 1, 0.3 * a, [0.05, 0.03, 0.05]);
      drawUnit(g, c.u, 7, c.row, x, y, BIG, c.flip, a * 0.92, c.dye ? [0.72, 0.82, 0.86] : [0.82, 0.8, 0.84], 0, c.dye);
    }
  }
  private wall(g: GL, _front: boolean): void {
    const w = this.b.wall;
    if (!w) return;
    const y = w.y;
    const up = w.hp > 0;
    const hit = Math.max(0, 1 - (this.t - this.wallHit) / 0.25) * (up ? 1 : 0);
    const name = `anexos/muro_${this.wide ? "v" : w.side === 0 ? "a" : "h"}${up ? "" : "_r"}`;
    const have = ART.anexos.includes(name.slice(7));
    const jx = hit * Math.sin(this.t * 90) * 0.12;
    if (have) {
      const im = g.img(url(name));
      const [cx, cy] = this.at(0, y);
      const L = this.wide ? 36 : 44; // lo que cubre la imagen a lo largo
      const H = this.wide ? 9 : im.ok ? (L * im.h) / im.w : 13;
      const flip = this.wide && w.side === 1;
      const col: Color | null = hit > 0 ? [1 + hit * 0.4, 1 + hit * 0.2, 1] : null;
      const put = (o: number, a: number, b: number): void =>
        this.wide ? g.draw(im, cx + jx, cy + o, H, L * (b - a), flip ? 1 : 0, a, flip ? 0 : 1, b, 1, col) : g.draw(im, cx + jx + o, cy, L * (b - a), H, a, 0, b, 1, 1, col);
      put(0, 0, 1);
      // en pantallas largas el muro sigue: se repite el último tramo, de torreón a torreón
      const v = this.view;
      const T = 9.36 * (this.wide ? SQ : 1);
      const k = T / L;
      const far = (this.wide ? Math.max(v.oy, v.H - v.oy) : Math.max(v.ox, v.W - v.ox)) / v.z;
      for (let o = L / 2 + T / 2, i = 0; o - T / 2 < far && i < 8; o += T, i++) {
        put(o, 1 - k, 1);
        put(-o, 0, k);
      }
      return;
    }
    for (let i = -10; i <= 10; i++) {
      const [x, yy] = this.at(i * 1.9, y);
      const h = up ? 3 : 0.9;
      g.draw(g.white, x + jx, yy - h / 2, this.wide ? 2 : 1.95, h + (this.wide ? 1.5 : 0), 0.3, 0.3, 0.7, 0.7, 1, i % 2 ? [0.42, 0.38, 0.45] : [0.47, 0.43, 0.5]);
      if (up) g.draw(g.white, x + jx, yy - h - 0.2, 1, 0.7, 0.3, 0.3, 0.7, 0.7, 1, [0.56, 0.52, 0.6]);
    }
  }
  private bodies(g: GL, dt: number): void {
    const k = this.b.over ? 1 : Math.min(1, this.acc / TICK);
    const list: { y: number; f: Fig; u: Unit; x: number }[] = [];
    for (const u of this.units.values()) {
      const s = u.s;
      if (s.pool <= 0 && !u.f.some((f) => !f.dead)) continue;
      const sx = lerp(u.px, s.x, k);
      const sy = lerp(u.py, s.y, k);
      const t = s.tgt && s.tgt.pool > 0 ? s.tgt : null;
      const melee = s.fighting && s.def.rng <= 4 && t;
      // de qué lado del muro está la escuadra; solo quien lo defiende sale y entra por la puerta
      const w = this.b.wall;
      const stop = w && w.hp > 0 && s.role !== "aire" && (w.side !== s.side || Math.abs(sy - w.y) > s.r + 2) ? { y: w.y, dir: sy < w.y ? 1 : -1, gap: this.wide ? 3.2 : 1.5 } : null;
      const wob = s.stun > 0;
      for (const f of u.f) {
        if (f.dead) continue;
        let gx = sx + f.ox;
        let gy = sy + f.oy;
        if (melee) {
          // se mezclan con la escuadra que tienen enfrente
          const m = 0.52;
          gx = lerp(gx, t.x + f.ox * 0.75 + f.jx, m);
          gy = lerp(gy, t.y - f.oy * 0.3 + f.jy, m);
        }
        // con el muro en pie nadie lo atraviesa: la tropa se amontona a su lado
        if (stop && (gy - stop.y) * stop.dir > -stop.gap) gy = stop.y - stop.dir * (stop.gap + f.late * 1.7);
        const dx = gx - f.x;
        const dy = gy - f.y;
        const d = Math.hypot(dx, dy);
        const max = s.def.spd * (d > 3 ? 2.6 : 1.45);
        const v = wob || dt === 0 ? 0 : Math.min(max, d * 4.2);
        if (d > 0.02 && v > 0) {
          const m = Math.min(1, (v * dt) / d);
          f.x += dx * m;
          f.y += dy * m;
        }
        f.sp += (v - f.sp) * Math.min(1, dt * 9);
        f.ph += (f.sp * dt) / 0.62 / (s.role === "mole" || s.role === "jefe" ? 2.2 : s.role === "monta" ? 1.6 : 1);
        // hacia dónde mira: al enemigo si pelea, si no hacia donde camina
        let lx = dx;
        let ly = dy;
        if ((s.fighting || v < 0.5) && t) {
          lx = t.x - f.x;
          ly = t.y - f.y;
        } else if (v < 0.5) {
          lx = 0;
          ly = s.side ? -1 : 1;
        }
        const [vx, vy] = this.wide ? [ly, lx] : [lx, -ly];
        const side = Math.abs(vx) > Math.abs(vy) * 1.15;
        const row = side ? 1 : vy < 0 ? 0 : 2;
        const flip = side ? vx > 0 : f.flip;
        if (row !== f.row || flip !== f.flip) {
          f.turn += dt;
          if (f.turn > 0.18) {
            f.row = row;
            f.flip = flip;
            f.turn = 0;
          }
        } else f.turn = 0;
        const [px, py] = this.at(f.x, f.y);
        list.push({ x: px, y: py, f, u });
      }
    }
    list.sort((a, b) => a.y - b.y);
    // sombras y aros de bando, todos debajo
    for (const { x, y, u } of list) {
      const big = u.s.u === "nacar" ? 9 : u.s.role === "mole" || u.s.role === "jefe" ? 3.4 : u.s.role === "monta" || u.s.role === "aire" ? 2.6 : 1.5;
      const air = u.s.role === "aire" ? 0.5 : 1;
      g.draw(g.soft, x + 0.15, y, big, big * 0.46, 0, 0, 1, 1, 0.42 * air, [0.05, 0.03, 0.05]);
      g.draw(g.glow, x, y, big * 1.7, big * 0.86, 0, 0, 1, 1, 0.34, u.s.side ? FOE : OWN, 0.6);
    }
    for (const { x, y, f, u } of list) this.body(g, x, y, f, u);
  }
  private body(g: GL, x: number, y: number, f: Fig, u: Unit): void {
    const s = u.s;
    if (s.u === "nacar") {
      const d = this.wide ? 3 : 2;
      const lift = 4 + Math.sin(this.t * 1.3) * 0.7;
      const at = this.t - f.atk;
      drawFlight(g, "nacar5", this.t * 0.7, d, x, y - lift, 1.12, 1, at > 0 && at < 0.35 ? [1.5, 1.7, 1.6] : null);
      return;
    }
    let fr = 0;
    const a = this.t - f.atk;
    if (s.stun > 0) fr = 0;
    else if (s.def.rng > 4) fr = a >= 0 && a < 0.54 ? 4 + Math.min(2, Math.floor(a / 0.18)) : f.sp > 0.4 ? Math.floor(f.ph) % 4 : 0;
    else if (s.fighting && f.sp < 1.6 && s.role !== "carga") {
      const p = ((this.t + f.late * 3) % f.per) / f.per;
      fr = p < 0.54 ? 4 + Math.floor(p / 0.18) : 0;
      if (p < 0.02 && Math.random() < 0.1) this.hear("golpe", 0.5);
    } else if (f.sp > 0.35) fr = Math.floor(f.ph) % 4;
    let col: Color | null = null;
    if (s.burnK > 0) {
      // alumbrado por su propio fuego, que tiembla
      const k = 0.5 + 0.5 * Math.sin(this.t * 19 + f.late * 23);
      col = [1.26 + k * 0.18, 0.86 + k * 0.08, 0.46 + k * 0.06];
    } else if (s.stun > 0) col = [1.12, 1.12, 1.3];
    else if (this.b.k - s.hitK < 2 && f.late > 0.72) col = [1.35, 1.2, 1.15];
    else if (s.buff > 0) col = [1.14, 1.08, 0.94];
    const dye = this.dye(u);
    if (dye && !col) col = [0.86, 1, 1.05];
    const lift = s.role === "aire" ? 2.6 + Math.sin(this.t * 4 + f.late * 6) * 0.3 : 0;
    const shy = this.b.panic[s.side] && s.role === "tiro" ? Math.sin(this.t * 30 + f.late * 9) * 0.1 : 0;
    drawUnit(g, s.u, fr, f.row, x + shy, y - lift, BIG * (s.role === "jefe" ? 1.25 : 1), f.flip, 1, col, 0, dye);
    if (s.burnK > 0 && f.late < 0.4 && Math.random() < 0.2) this.fx.put({ x: f.x, y: f.y, z: rnd(0.5, 2), vz: rnd(2, 4), life: rnd(0.3, 0.6), s0: 1.2, s1: 0.2, c0: [1, 0.7, 0.3], c1: [0.9, 0.2, 0.05], add: 0.9 });
  }
  private shots(g: GL): void {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i]!;
      const p = (this.t - a.t) / a.dur;
      if (p < 0) continue;
      if (p >= 1) {
        this.arrows.splice(i, 1);
        if (a.u === "dragon") this.boom(a.x1, a.y1, 1.7, false, false);
        else if (a.u !== "mago" && a.u !== "farera" && a.u !== "nacar" && Math.random() < 0.3) this.fx.put({ x: a.x1, y: a.y1, z: 0.1, vz: 1, life: 0.4, s0: 0.5, s1: 1.4, c0: [0.7, 0.62, 0.52], a: 0.5 });
        continue;
      }
      const X = lerp(a.x0, a.x1, p);
      const Y = lerp(a.y0, a.y1, p);
      const z = a.u === "dragon" ? lerp(a.h, 0.5, p * p) : 1.4 * (1 - p) + a.h * 4 * p * (1 - p);
      const [x, y] = this.at(X, Y, z);
      const e = 0.02;
      const zz = a.u === "dragon" ? lerp(a.h, 0.5, (p + e) ** 2) : 1.4 * (1 - p - e) + a.h * 4 * (p + e) * (1 - p - e);
      const [x2, y2] = this.at(lerp(a.x0, a.x1, p + e), lerp(a.y0, a.y1, p + e), zz);
      const l = Math.hypot(x2 - x, y2 - y) || 1;
      const ux = (x2 - x) / l;
      const uy = (y2 - y) / l;
      if (a.u === "arquero") g.line(x - ux * 1.5, y - uy * 1.5, x, y, 0.17, [0.98, 0.9, 0.72], 0.95);
      else if (a.u === "arponero" || a.u === "muro") g.line(x - ux * 2.3, y - uy * 2.3, x, y, 0.26, a.u === "muro" ? [0.9, 0.84, 0.76] : [0.72, 0.9, 0.86], 0.95);
      else if (a.u === "mago" || a.u === "dragon") {
        const s = a.u === "dragon" ? 2.1 : 1.25;
        g.draw(g.glow, x, y, s * 3.2, s * 3.2, 0, 0, 1, 1, 0.75, [1, 0.42, 0.12], 1);
        g.draw(g.glow, x, y, s * 1.3, s * 1.3, 0, 0, 1, 1, 1, [1, 0.9, 0.65], 1);
        if (Math.random() < 0.7) this.fx.put({ x: X, y: Y, z, life: rnd(0.2, 0.45), s0: s * 0.9, s1: 0.1, c0: [1, 0.66, 0.24], c1: [0.8, 0.12, 0.03], add: 1, a: 0.8 });
      } else {
        const s = a.u === "nacar" ? 3.4 : 1.9;
        g.draw(g.glow, x, y, s * 3, s * 3, 0, 0, 1, 1, 0.75, [0.15, 0.85, 0.65], 1);
        g.draw(g.glow, x, y, s * 1.2, s * 1.2, 0, 0, 1, 1, 1, [0.85, 1, 0.95], 1);
        if (Math.random() < 0.8) this.fx.put({ x: X, y: Y, z, life: rnd(0.3, 0.7), s0: s * 0.8, s1: s * 1.2, c0: [0.5, 1, 0.85], c1: [0.05, 0.4, 0.36], add: 0.8, a: 0.5 });
      }
    }
  }
  private flashes(g: GL): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      const p = (this.t - r.t) / r.dur;
      if (p < 0) continue;
      if (p >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const [x, y] = this.at(r.x, r.y);
      const s = r.r * 2 * (1 - (1 - p) ** 2.4);
      g.draw(g.ring, x, y, s, s * SQ, 0, 0, 1, 1, (1 - p) * 0.85, r.c, 0.9);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]!;
      const age = this.t - b.t;
      if (age > 0.5) {
        this.bolts.splice(i, 1);
        continue;
      }
      const a = Math.max(0, 1 - age / 0.5) * (Math.sin(age * 90) > -0.4 ? 1 : 0.35);
      for (let j = 1; j < b.p.length; j++) {
        if (age < (j - 1) * 0.045) break;
        const z0 = j === 1 ? (this.wings[0]?.z ?? 6) : 1;
        const [ax, ay] = this.at(b.p[j - 1]![0], b.p[j - 1]![1], z0);
        const [bx, by] = this.at(b.p[j]![0], b.p[j]![1], 1);
        const n = 7;
        let px = ax;
        let py = ay;
        for (let q = 1; q <= n; q++) {
          const m = q === n ? 0 : 1.2;
          const nx = lerp(ax, bx, q / n) + rnd(-m, m);
          const ny = lerp(ay, by, q / n) + rnd(-m, m);
          g.line(px, py, nx, ny, 1.3, [0.35, 0.5, 1], a * 0.5, 1);
          g.line(px, py, nx, ny, 0.34, [0.93, 0.97, 1], a, 1);
          px = nx;
          py = ny;
        }
        g.draw(g.glow, bx, by, 9, 9, 0, 0, 1, 1, a * 0.8, [0.5, 0.65, 1], 1);
      }
    }
  }

  /* --------------------------------------------------------------------- dragonas */

  /** Mueve a las dragonas, pinta su sombra y devuelve con qué pintarlas a ellas. */
  private fliers(g: GL, dt: number): (() => void)[] {
    const out: (() => void)[] = [];
    for (const i of [1, 0] as const) {
      const d = this.b.drakes[i];
      const w = this.wings[i];
      const draw = d && w ? this.flier(g, dt, i, d, w) : null;
      if (draw) out.push(draw);
    }
    return out;
  }
  private flier(g: GL, dt: number, side: 0 | 1, d: Drake, w: Wing): (() => void) | null {
    const f = side ? -1 : 1;
    const t = this.t;
    const hx = Math.sin(t * 0.42 + side * 2) * 9;
    const hy = f * (-30.5 + Math.sin(t * 0.8) * 1.2);
    const px = w.x;
    const py = w.y;
    let flap = 1.0;
    let turn = false;
    if (w.gone) {
      const k = (t - w.gone) / 2.4;
      if (k > 1) return null;
      w.x += dt * 9 * (w.x >= 0 ? 1 : -1);
      w.y -= f * dt * 15;
      w.z += dt * 7;
      flap = 1.6;
      turn = true;
    } else if (w.kind && t - w.a0 < 3.4) {
      const a = (t - w.a0) / TICK;
      if (w.kind === "aliento") {
        turn = true;
        const L = Math.hypot(w.dx, w.dy) || 1;
        const ux = w.dx / L;
        const uy = w.dy / L;
        const sx = w.cx - ux * 19;
        const sy = w.cy - uy * 19;
        const ex = w.cx + ux * 9;
        const ey = w.cy + uy * 9;
        if (a < 7) {
          const k = ease(a / 7);
          // entra en curva para llegar ya alineada con la pasada
          const mx = sx - ux * 9;
          const my = sy - uy * 9;
          const u = 1 - k;
          w.x = u * u * w.hx + 2 * u * k * mx + k * k * sx;
          w.y = u * u * w.hy + 2 * u * k * my + k * k * sy;
          w.z = lerp(8, 4.6, k);
        } else if (a < 17) {
          const k = (a - 7) / 10;
          w.x = lerp(sx, ex, k);
          w.y = lerp(sy, ey, k);
          w.z = 4.6;
          flap = 0.45;
          if (d.s.line !== "tormenta") {
            const [c0, c1] = fireOf(d.s.line);
            for (let i = 0; i < 6; i++) {
              const q = rnd(2.5, 6.5);
              this.fx.put({ x: w.x + ux * q + uy * rnd(-1, 1) * (q - 2) * 0.5, y: w.y + uy * q - ux * rnd(-1, 1) * (q - 2) * 0.5, z: lerp(4.2, 0.6, (q - 2.5) / 4), vx: ux * 22, vy: uy * 22, vz: -6, life: rnd(0.16, 0.34), s0: rnd(1.2, 2.2), s1: rnd(2.4, 3.8), c0, c1, a: 0.85, add: 0.92 });
            }
          }
        } else {
          const k = ease((a - 17) / 15);
          const u = 1 - k;
          const mx = ex + ux * 22;
          const my = ey + uy * 22;
          w.x = u * u * ex + 2 * u * k * mx + k * k * hx;
          w.y = u * u * ey + 2 * u * k * my + k * k * hy;
          w.z = lerp(4.6, 8, k) + Math.sin(k * Math.PI) * 5;
        }
      } else if (w.kind === "picado") {
        turn = true;
        if (a < DIVE_AT) {
          const k = a / DIVE_AT;
          const up = Math.min(1, k * 1.7);
          const mid: [number, number] = [lerp(w.hx, w.cx, 0.72), lerp(w.hy, w.cy, 0.72)];
          if (k < 0.58) {
            const e = ease(k / 0.58);
            w.x = lerp(w.hx, mid[0], e);
            w.y = lerp(w.hy, mid[1], e);
            w.z = lerp(8, 20, ease(up));
          } else {
            const e = ((k - 0.58) / 0.42) ** 2;
            w.x = lerp(mid[0], w.cx, e);
            w.y = lerp(mid[1], w.cy, e);
            w.z = lerp(20, 1.2, e);
            flap = 0;
          }
        } else {
          const k = ease((a - DIVE_AT - 3) / 18);
          w.x = lerp(w.cx, hx, k);
          w.y = lerp(w.cy, hy, k);
          w.z = lerp(1.2, 8, Math.min(1, k * 1.6)) + Math.sin(k * Math.PI) * 6;
          flap = 1.5;
        }
      } else {
        const k = Math.sin(Math.min(1, a / 16) * Math.PI);
        w.x += (hx - w.x) * Math.min(1, dt * 2);
        w.y = lerp(hy, hy + f * 7, k);
        w.z = 8 + k * 2;
        flap = 0.4;
      }
    } else {
      if (w.kind) w.kind = null;
      const k = Math.min(1, dt * 2.4);
      w.x += (hx - w.x) * k;
      w.y += (hy - w.y) * k;
      w.z += (8 - w.z) * k;
    }
    w.ph += dt * flap;
    // rumbo en pantalla
    const [ax, ay] = this.at(px, py);
    const [bx, by] = this.at(w.x, w.y);
    let want = this.wide ? (f > 0 ? 0 : Math.PI) : f > 0 ? -Math.PI / 2 : Math.PI / 2;
    const mv = Math.hypot(bx - ax, by - ay);
    if (turn && dt > 0 && mv / dt > 6) want = Math.atan2(by - ay, bx - ax);
    else if (!turn) want += Math.cos(t * 0.42 + side * 2) * 0.16 * f;
    let da = want - w.ang;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    w.ang += dt > 0 ? da * Math.min(1, dt * (turn ? 11 : 4)) : 0;
    if (w.a0 < 0 && t < 0.2) w.ang = want;
    // la hoja trae tres vistas: se elige la más cercana y se gira lo que falte
    let q = Math.round(w.ang / (Math.PI / 2));
    let rot = w.ang - (q * Math.PI) / 2;
    q = ((q % 4) + 4) % 4;
    const dir = q === 0 ? 1 : q === 1 ? 2 : q === 2 ? 3 : 0;
    if (Math.abs(rot) < 0.03) rot = 0;
    const art = d.s.line || d.s.lvl < 5 ? dragonArt({ lvl: d.s.lvl, born: true, line: d.s.line }) : dragonArt({ lvl: d.s.lvl, born: true, line: "brasa" });
    const alpha = w.gone ? Math.max(0, 1 - (t - w.gone) / 2.4) : 1;
    const sc = 1 + (w.z - 8) * 0.012;
    const [gx, gy] = this.at(w.x, w.y, 0);
    const [sx, sy] = this.at(w.x, w.y, w.z);
    drawFlight(g, art, w.ph, dir, gx + 1.2, gy + 0.8, 0.86, 0.34 * alpha, [0.03, 0.02, 0.05], rot);
    const roar = w.kind === "rugido" && t - w.a0 < 1.2;
    if (d.hp < d.s.hpMax * 0.35 && !w.gone && Math.random() < dt * 9) this.fx.put({ x: w.x + rnd(-2, 2), y: w.y, z: w.z, life: rnd(0.8, 1.6), vz: 1, s0: 1.2, s1: 3.6, c0: [0.25, 0.21, 0.24], a: 0.4 });
    return () => drawFlight(g, art, w.ph, dir, sx, sy, sc, alpha, roar ? [1.25, 1.12, 1.0] : d.hp < d.s.hpMax * 0.3 ? [0.86, 0.8, 0.84] : null, rot);
  }

  /* ------------------------------------------------------------------------ apuntar */

  private target(g: GL): void {
    if (!this.aim) return;
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 130);
    // cuántos hay en cada escuadra: ayuda a decidir
    const h = this.hand;
    let hit: Squad[] = [];
    if (h) {
      const [x, y, dx, dy] = this.aimed(h);
      if (this.aim === "picado") {
        hit = this.b.squads.filter((e) => e.side === 1 && e.pool > 0 && Math.hypot(e.x - x, e.y - y) < DIVE_R + e.r * 0.7);
        const [cx, cy] = this.at(x, y);
        g.draw(g.soft, cx, cy, DIVE_R * 2, DIVE_R * 2 * SQ, 0, 0, 1, 1, 0.28, [1, 0.35, 0.12], 0.7);
        g.draw(g.ring, cx, cy, DIVE_R * 2.3, DIVE_R * 2.3 * SQ, 0, 0, 1, 1, pulse, [1, 0.78, 0.35], 0.6);
      } else {
        hit = this.touched(x, y, dx, dy);
        for (let i = -6; i <= 6; i++) {
          const k = (i / 6) * BREATH_HALF;
          const [cx, cy] = this.at(x + dx * k, y + dy * k);
          g.draw(g.soft, cx, cy, BREATH_WIDE * 2, BREATH_WIDE * 2 * SQ, 0, 0, 1, 1, 0.16, [1, 0.42, 0.12], 0.75);
        }
        const run = (performance.now() / 700) % 1;
        for (let i = 0; i < 5; i++) {
          const k = (((i + run) / 5) * 2 - 1) * BREATH_HALF;
          const tip = this.at(x + dx * (k + 1.4), y + dy * (k + 1.4));
          for (const s of [-1, 1]) {
            const b = this.at(x + dx * (k - 0.6) + dy * s * 1.9, y + dy * (k - 0.6) - dx * s * 1.9);
            g.line(b[0], b[1], tip[0], tip[1], 0.42, [1, 0.86, 0.5], 0.85 * Math.sin(((i + run) / 5) * Math.PI));
          }
        }
        for (const s of [-1, 1]) {
          const a = this.at(x - dx * BREATH_HALF + dy * s * BREATH_WIDE, y - dy * BREATH_HALF - dx * s * BREATH_WIDE);
          const b = this.at(x + dx * BREATH_HALF + dy * s * BREATH_WIDE, y + dy * BREATH_HALF - dx * s * BREATH_WIDE);
          g.line(a[0], a[1], b[0], b[1], 0.2, [1, 0.8, 0.4], pulse);
        }
      }
    }
    for (const s of this.b.squads) {
      if (s.side !== 1 || s.pool <= 0) continue;
      const [x, y] = this.at(s.x, s.y, 4);
      const on = hit.includes(s);
      g.text(this.b.alive(s).toLocaleString("es-MX"), x, y, on ? 2.5 : 1.9, on ? [1, 0.86, 0.42] : [0.86, 1, 0.95], 1);
    }
  }
  private words(g: GL): void {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]!;
      const a = (this.t - p.t) / 1.5;
      if (a >= 1) {
        this.pops.splice(i, 1);
        continue;
      }
      const [x, y] = this.at(p.x, p.y, 3 + a * 5);
      const word = p.s.length > 6;
      g.text(p.s, word && !this.wide ? 0 : x, y, (word ? 2.5 : 3.1) * (a < 0.12 ? 0.6 + (a / 0.12) * 0.5 : 1.1 - a * 0.1), p.c, a > 0.7 ? (1 - a) / 0.3 : 1, 0.5, word);
    }
  }
  /** Fondo mientras se arma la escena de título. */
  static torch = flame;
}
