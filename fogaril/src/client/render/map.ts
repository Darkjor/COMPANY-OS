/** El mapa del mundo: riscos que asoman del mar de Bruma, con ciudades, campamentos, fogariles y ejércitos en camino. */
import { app } from "../app.ts";
import { ART, dragonArt, drawFlight, drawUnit, url } from "../art.ts";
import type { Color, GL } from "../gl.ts";
import { View, type Scene } from "../stage.ts";
import { CARAS } from "../../core/caras.ts";
import { dist, key, toXY } from "../../core/hex.ts";
import type { CityView, March, SiteView } from "../../core/net.ts";
import { siteAt, WORLD_R, type Site, inReach } from "../../core/world.ts";
import { hash } from "../../core/rng.ts";
import type { UnitId } from "../../core/types.ts";
import { flame, Fx, rnd } from "./fx.ts";

export const R = 122;
const SQ = 0.8;
/** Píxeles por unidad de las piezas del mapa. */
const K = 27.5;
const MIST_HI: Color = [0.66, 0.6, 0.72];
const MIST_LO: Color = [0.235, 0.19, 0.29];
export const OWN: Color = [1, 0.77, 0.32];
export const ALLY: Color = [0.42, 0.86, 0.76];
export const FOE: Color = [0.98, 0.45, 0.42];
export const NPC: Color = [0.82, 0.78, 0.88];

export const place = (q: number, r: number): [number, number] => {
  const [x, y] = toXY(q, r, R);
  return [x, y * SQ];
};
/** Celda más cercana a un punto del mapa. */
export function cellAt(x: number, y: number): [number, number] {
  const r0 = Math.round(y / SQ / (1.5 * R));
  let best: [number, number] = [0, 0];
  let bd = 1e18;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    const q0 = Math.round(x / (Math.sqrt(3) * R) - r / 2);
    for (let q = q0 - 1; q <= q0 + 1; q++) {
      const [a, b] = place(q, r);
      const d = (a - x) ** 2 + ((b - y) / SQ) ** 2;
      if (d < bd) {
        bd = d;
        best = [q, r];
      }
    }
  }
  return best;
}
export const cityPiece = (fort: number): string => (fort >= 10 ? "ciudad3" : fort >= 5 ? "ciudad2" : "ciudad1");

interface Item { q: number; r: number; x: number; y: number; s: Site | null; c: CityView | null; v: SiteView | null; img: string; lit: number }

export class MapScene implements Scene {
  view = new View();
  calm = 24;
  onTap: (q: number, r: number) => void = () => undefined;
  sel: [number, number] | null = null;
  /** Celda que señala la guía. */
  point: [number, number] | null = null;
  cities = new Map<string, CityView>();
  sites = new Map<string, SiteView>();
  private at = 0;
  private asked: { q: number; r: number; d: number; t: number } | null = null;
  /** Lo último que contestó el servidor: dentro de ese círculo ya se sabe quién vive y quién manda. */
  private seen: { q: number; r: number; d: number } | null = null;
  private busy = false;
  private fx = new Fx();
  private fitted = false;
  private wid = "";

  constructor() {
    const [w] = place(WORLD_R, 0);
    const [, h] = place(0, WORLD_R);
    this.view.box = [-w, -h, w, h];
  }
  size(w: number, h: number): void {
    const v = this.view;
    v.min = Math.max(0.24, Math.min(w, h) / 1700);
    v.max = 1.25;
    if (!this.fitted && app.s) {
      this.fitted = true;
      const [x, y] = place(app.s.me.q, app.s.me.r);
      v.jump(x, y, w > h ? 0.74 : 0.56);
    }
  }
  home(): void {
    if (!app.s) return;
    this.fresh();
    const [x, y] = place(app.s.me.q, app.s.me.r);
    this.view.fly(x, y, Math.max(this.view.z, 0.56));
  }
  focus(q: number, r: number): void {
    this.fresh();
    const [x, y] = place(q, r);
    this.view.fly(x, y, Math.max(this.view.z, 0.62));
  }
  /** Celda que está al centro de la vista. */
  center(): [number, number] {
    return cellAt(this.view.x, this.view.y);
  }
  /** Otra persona u otro mundo: se olvida lo que se veía. Va antes de mover la vista, porque al empezar la centra en la ciudad propia. */
  private fresh(): void {
    const wid = app.s ? app.s.world.id + app.s.me.uid : "";
    if (this.wid === wid) return;
    this.wid = wid;
    this.cities.clear();
    this.sites.clear();
    this.asked = null;
    this.seen = null;
    this.fitted = false;
    this.size(this.view.W, this.view.H);
  }
  /** Apunta una ciudad que está más lejos de lo que ya se pidió. */
  put(c: CityView): void {
    this.fresh();
    this.cities.set(key(c.q, c.r), c);
  }
  /** Ya se sabe si alguien vive o manda en esa celda. */
  known(q: number, r: number): boolean {
    return this.cities.has(key(q, r)) || (!!this.seen && dist(q, r, this.seen.q, this.seen.r) <= this.seen.d);
  }
  /** Vuelve a pedir lo que se ve. */
  stale(): void {
    if (this.asked) this.asked.t = 0;
  }
  private async ask(): Promise<void> {
    if (this.busy || !app.s) return;
    const v = this.view;
    const [q, r] = cellAt(v.x, v.y);
    const d = Math.min(16, Math.ceil(Math.max(v.W / v.z / (Math.sqrt(3) * R), v.H / v.z / (1.5 * R * SQ)) / 2) + 2);
    const a = this.asked;
    const now = performance.now();
    if (a && dist(a.q, a.r, q, r) + d <= a.d + 1 && now - a.t < 40_000) return;
    this.busy = true;
    const ask = { q, r, d: Math.min(18, d + 3), t: now };
    const res = await app.op("map", { q, r, d: ask.d }, true);
    this.busy = false;
    if (!res.map) {
      this.asked = { ...ask, t: now - 34_000 };
      return;
    }
    this.asked = this.seen = ask;
    this.at = res.map.at;
    for (const m of [this.cities, this.sites]) for (const [k, x] of m) if (dist(q, r, x.q, x.r) <= ask.d) m.delete(k);
    for (const c of res.map.cities) this.cities.set(key(c.q, c.r), c);
    for (const s of res.map.sites) this.sites.set(key(s.q, s.r), s);
    app.poke();
  }
  item(q: number, r: number): Item | null {
    if (!app.s) return null;
    const k = key(q, r);
    const s = siteAt(app.s.world.seed, q, r);
    const c = this.cities.get(k) ?? (q === app.s.me.q && r === app.s.me.r ? this.mine() : null);
    const v = this.sites.get(k) ?? null;
    if (!s && !c) return null;
    const [x, y] = place(q, r);
    let img = "";
    let lit = 0;
    if (c) {
      img = cityPiece(c.fort);
      lit = 1;
    } else if (s) {
      if (s.k === "camp") img = s.l >= 9 ? "camp3" : s.l >= 5 ? "camp2" : "camp1";
      else if (s.k === "fogaril") {
        lit = v?.own ? 1 : 0;
        img = lit ? "fogaril1" : "fogaril0";
      } else if (s.k === "ruina") img = "ruina";
      else if (s.k === "senorio") img = s.l < 8 ? "senorio1" : "senorio2";
      else if (s.k === "galeon") img = "galeon";
      else if (s.k === "nacar") img = "nacar";
      else img = `cumbre${1 + (hash(q, r, 3) % 3)}`;
    }
    return { q, r, x, y, s, c, v, img, lit };
  }
  private mine(): CityView {
    const s = app.s!;
    return { uid: s.me.uid, name: s.me.name, face: s.me.face, tag: s.cor?.tag ?? "", cid: s.cor?.id ?? "", q: s.me.q, r: s.me.r, fort: s.city.b.fortaleza, pow: 0, shield: s.city.shield, stage: 1, line: s.city.dragon.line, bot: false };
  }
  tint(uid: string, cid: string, bot = false): Color {
    const s = app.s!;
    if (uid === s.me.uid) return OWN;
    if (s.cor && cid === s.cor.id) return ALLY;
    return bot ? NPC : FOE;
  }
  private pick(px: number, py: number): Item | null {
    const [x, y] = this.view.world(px, py);
    const [q0, r0] = cellAt(x, y);
    let best: Item | null = null;
    let bd = 1e9;
    for (let r = r0 - 1; r <= r0 + 2; r++) {
      for (let q = q0 - 2; q <= q0 + 2; q++) {
        const it = this.item(q, r);
        if (!it) continue;
        const m = ART.mapa[it.img];
        const h = m ? (m.an * K) / 2.6 : 60;
        // el dibujo sube desde la celda: se mide contra el centro visible
        const d = Math.hypot((x - it.x) / 1.15, y - (it.y - h * 0.45));
        if (d < bd && d < 92) {
          bd = d;
          best = it;
        }
      }
    }
    return best;
  }
  tap(x: number, y: number): void {
    const it = this.pick(x, y);
    if (it) this.onTap(it.q, it.r);
    else {
      const m = this.march(x, y);
      if (m) this.onMarch(m.id);
      else this.onTap(NaN, NaN);
    }
  }
  onMarch: (id: string) => void = () => undefined;
  hover(x: number, y: number): boolean {
    return !!this.pick(x, y) || !!this.march(x, y);
  }
  private march(px: number, py: number): March | null {
    for (const m of app.s?.marches ?? []) {
      const [x, y] = this.where(m);
      const [a, b] = this.view.at(x, y);
      if (Math.hypot(a - px, b - py) < 30) return m;
    }
    return null;
  }
  private where(m: { from: [number, number]; to: [number, number]; t0: number; t1: number; st?: string }): [number, number, number, number] {
    const [ax, ay] = place(...m.from);
    const [bx, by] = place(...m.to);
    const k = m.st === "wait" ? 1 : Math.max(0, Math.min(1, (app.now() - m.t0) / Math.max(1, m.t1 - m.t0)));
    const p = m.st === "back" ? 1 - k : k;
    const f = m.st === "back" ? -1 : 1;
    return [ax + (bx - ax) * p, ay + (by - ay) * p, (bx - ax) * f, (by - ay) * f];
  }

  frame(g: GL, t: number, dt: number): void {
    const st = app.s;
    if (!st) return;
    this.fresh();
    void this.ask();
    this.fx.step(dt);
    const v = this.view;
    const [x0, y0] = v.world(0, 0);
    const [x1, y1] = v.world(v.W, v.H);
    const rA = Math.floor((y0 - 260) / SQ / (1.5 * R));
    const rB = Math.ceil((y1 + 330) / SQ / (1.5 * R));
    const list: Item[] = [];
    for (let r = rA; r <= rB; r++) {
      const qA = Math.floor((x0 - 200) / (Math.sqrt(3) * R) - r / 2);
      const qB = Math.ceil((x1 + 200) / (Math.sqrt(3) * R) - r / 2);
      for (let q = qA; q <= qB; q++) {
        const it = this.item(q, r);
        if (it) list.push(it);
      }
    }
    const lights: [number, number, number, number][] = [];
    for (const it of list) if (it.lit && lights.length < 24) lights.push([it.x, it.y - 40, it.c ? 210 : 165, it.c ? 0.55 : 0.75]);
    g.cam(v.x, v.y, v.z, v.ox, v.oy);
    g.mist(t, MIST_HI, MIST_LO, lights, 0, Math.max(0.42, v.z * 0.85));
    // caminos de los ejércitos, por debajo de los riscos
    for (const m of st.marches) this.path(g, t, m.from, m.to, m.st === "back" ? NPC : OWN);
    for (const m of st.incoming) this.path(g, t, m.from, [st.me.q, st.me.r], FOE);
    if (this.sel) this.hex(g, t, ...this.sel, [1, 0.96, 0.88], 0.95);
    if (this.point) this.hex(g, t, ...this.point, [1, 0.7, 0.25], 0.8 + 0.2 * Math.sin(t * 4));
    const now = app.now();
    const label = v.z > 0.36;
    for (const it of list) {
      const m = ART.mapa[it.img];
      if (!m) continue;
      const w = m.an * K;
      const near = inReach(st.city, st.me.q, st.me.r, it.q, it.r) || (it.c?.uid === st.me.uid);
      const down = !!it.v?.down && it.v.down > now;
      const col: Color | null = down ? [0.5, 0.48, 0.54] : near ? null : [0.62, 0.6, 0.72];
      const im = g.img(url(`mapa/${it.img}`));
      const h = w * (im.ok ? im.h / im.w : 1);
      const top = it.y - h * m.oy;
      // falda de niebla para que el risco nazca de la Bruma
      g.draw(im, it.x, top + h / 2, w, h, 0, 0, 1, 1, 1, col);
      g.draw(g.soft, it.x, it.y + h * 0.36, w * 1.05, h * 0.34, 0, 0, 1, 1, near ? 0.26 : 0.4, [0.5, 0.45, 0.57]);
      if (!down) m.fuego.forEach((f, i) => flame(g, t, it.x - w / 2 + f[0]! * w, top + f[1]! * h, Math.max(3, f[2]! * w * 0.62), !!f[3], it.q * 3 + it.r + i));
      if (it.c && it.c.shield > now) this.dome(g, t, it.x, it.y - 34, w * 0.62);
      if (down && Math.random() < dt * 0.9) this.fx.put({ x: it.x + rnd(-30, 30), y: it.y - 20, vz: rnd(18, 34), vx: rnd(-6, 12), life: rnd(2, 3.4), s0: 12, s1: 60, c0: [0.3, 0.27, 0.32], a: 0.4 });
      if (label) this.label(g, it, w, h * m.oy, near, down);
    }
    this.fx.draw(g, (x, y, z) => [x, y - z]);
    for (const m of st.marches) this.party(g, t, m);
    for (const m of st.incoming) this.party(g, t, { ...m, to: [st.me.q, st.me.r], army: { recluta: 1 }, st: "go", dragon: m.dragon }, FOE);
    g.mist(t * 1.3 + 90, [0.74, 0.67, 0.79], [0.45, 0.38, 0.52], [], 0.3, Math.max(0.42, v.z));
  }
  private dome(g: GL, t: number, x: number, y: number, r: number): void {
    const a = 0.16 + 0.04 * Math.sin(t * 2);
    g.draw(g.glow, x, y, r * 2.5, r * 2.1, 0, 0, 1, 1, a * 1.5, [1, 0.72, 0.34], 1);
  }
  private hex(g: GL, t: number, q: number, r: number, col: Color, a: number): void {
    const [x, y] = place(q, r);
    const s = R * (0.97 + 0.015 * Math.sin(t * 3));
    g.draw(g.glow, x, y, s * 2.7, s * 2.1, 0, 0, 1, 1, 0.3 * a, col, 0.9);
    let px = 0;
    let py = 0;
    for (let i = 0; i <= 6; i++) {
      const an = (Math.PI / 3) * i + Math.PI / 6;
      const nx = x + Math.cos(an) * s;
      const ny = y + Math.sin(an) * s * SQ;
      if (i) g.line(px, py, nx, ny, 4.5, col, a);
      px = nx;
      py = ny;
    }
  }
  private path(g: GL, t: number, from: [number, number], to: [number, number], col: Color): void {
    const [ax, ay] = place(...from);
    const [bx, by] = place(...to);
    const l = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.floor(l / 26));
    const ux = (bx - ax) / l;
    const uy = (by - ay) / l;
    const off = (t * 22) % 26;
    for (let i = 0; i < n; i++) {
      const p = i * 26 + off;
      if (p + 12 > l) break;
      g.line(ax + ux * p, ay + uy * p, ax + ux * (p + 12), ay + uy * (p + 12), 4.5, col, 0.72);
    }
  }
  /** El ejército en camino: unas cuantas figuras con antorchas y, si va, la dragona encima. */
  private party(g: GL, t: number, m: { from: [number, number]; to: [number, number]; t0: number; t1: number; st?: string; army: Partial<Record<UnitId, number>>; dragon: boolean; kind?: string }, glow: Color = [1, 0.62, 0.25]): void {
    const [x, y, dx, dy] = this.where(m);
    const k = Math.max(17, 13 / this.view.z);
    const right = dx >= 0;
    if (m.kind === "halcon") {
      const f = Math.sin(t * 9) * 5;
      g.draw(g.glow, x, y - 40, 60, 60, 0, 0, 1, 1, 0.4, glow, 1);
      g.line(x - 14, y - 44 - f, x, y - 40, 5, [0.96, 0.92, 1]);
      g.line(x, y - 40, x + 14, y - 44 - f, 5, [0.96, 0.92, 1]);
      return;
    }
    const kinds = (Object.keys(m.army) as UnitId[]).filter((u) => (m.army[u] ?? 0) > 0 && ART.uni[u]);
    g.draw(g.glow, x, y - 14, 190, 130, 0, 0, 1, 1, 0.5, glow, 1);
    const l = Math.hypot(dx, dy) || 1;
    const row = Math.abs(dx) > Math.abs(dy) * 0.55 ? 1 : dy < 0 ? 0 : 2;
    const n = kinds.length ? 5 : 0;
    const go = m.st !== "wait";
    for (let i = 0; i < n; i++) {
      const u = kinds[i % kinds.length]!;
      const s = i - 2;
      const px = x - (dx / l) * s * 17 + (i % 2 ? 7 : -7);
      const py = y - (dy / l) * s * 13 + (i % 2 ? 6 : -5);
      g.draw(g.soft, px + 2, py, 22, 10, 0, 0, 1, 1, 0.4, [0.08, 0.05, 0.1]);
      drawUnit(g, u, go ? Math.floor(t * 6 + i * 1.7) % 4 : 0, row, px, py, k, row === 1 && right);
    }
    if (m.dragon) {
      const d = app.city().dragon;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy < 0 ? 0 : 2;
      const z = k * 0.62;
      drawFlight(g, dragonArt(d), t * 1.05, dir, x + 14, y + 12, z, 0.32, [0.05, 0.03, 0.07]);
      drawFlight(g, dragonArt(d), t * 1.05, dir, x, y - 66, z);
    }
  }
  private label(g: GL, it: Item, w: number, up: number, near: boolean, down: boolean): void {
    const z = this.view.z;
    const f = 1 / Math.max(0.5, z);
    const y = it.y + 40;
    const a = near ? 1 : 0.72;
    if (it.c) {
      const col = this.tint(it.c.uid, it.c.cid, it.c.bot);
      const n = (it.c.tag ? `[${it.c.tag}] ` : "") + it.c.name;
      g.text(n, it.x, y + 12, 15 * f, col, a);
      const top = it.y - up * 0.92;
      const who = it.c.bot ? "" : CARAS[it.c.face]?.id ?? "";
      if (who && z > 0.5 && ART.cara.includes(who)) {
        this.medal(g, it.x, top - 12 * f, 19 * f, who, col, a);
        this.badge(g, it.x + 17 * f, top + 3 * f, it.c.fort, col, f * 0.86, a);
      } else this.badge(g, it.x, top, it.c.fort, col, f, a);
      return;
    }
    const s = it.s!;
    if (s.k === "cumbre") return;
    if (s.k === "nacar") {
      g.text("La Garganta de Nácar", it.x, y + 22, 17 * f, [0.75, 1, 0.92], a, 0.5, true);
      return;
    }
    const own = it.v?.own;
    const col: Color = own ? this.tint(own.uid, own.cid) : s.k === "camp" || s.k === "galeon" ? [0.72, 0.96, 0.88] : [0.93, 0.89, 0.97];
    if (z > 0.62 || own) {
      const n = own ? own.name : s.k === "camp" ? "" : s.name;
      if (n) g.text(n, it.x, y + 10, 13.5 * f, col, a * (down ? 0.6 : 1));
    }
    if (s.k !== "ruina") this.badge(g, it.x + w * 0.3, it.y - 6, s.l, col, f * 0.92, a * (down ? 0.55 : 1));
  }
  /** La cara de quien vive ahí, con el aro del color de su bando. */
  private medal(g: GL, x: number, y: number, s: number, id: string, col: Color, a: number): void {
    const im = g.img(url(`cara/${id}`));
    if (!im.ok) return;
    g.draw(g.soft, x, y + s * 0.1, s * 3, s * 3, 0, 0, 1, 1, a * 0.6, [0.08, 0.05, 0.1]);
    g.draw(im, x, y, s * 2, s * 2, 0, 0, 1, 1, a);
    let px = x + s;
    let py = y;
    for (let i = 1; i <= 20; i++) {
      const an = (Math.PI / 10) * i;
      const nx = x + Math.cos(an) * s;
      const ny = y + Math.sin(an) * s;
      g.line(px, py, nx, ny, s * 0.13, col, a);
      px = nx;
      py = ny;
    }
  }
  private badge(g: GL, x: number, y: number, n: number, col: Color, f: number, a: number): void {
    const s = 11.5 * f;
    // hexágono relleno con tres franjas giradas
    for (let i = 0; i < 3; i++) g.draw(g.white, x, y, s * 1.74, s * 1.0, 0.3, 0.3, 0.7, 0.7, a, [0.1, 0.07, 0.13], 0, (Math.PI / 3) * i + Math.PI / 6);
    let px = 0;
    let py = 0;
    for (let i = 0; i <= 6; i++) {
      const an = (Math.PI / 3) * i + Math.PI / 6;
      const nx = x + Math.cos(an) * s;
      const ny = y + Math.sin(an) * s;
      if (i) g.line(px, py, nx, ny, 1.8 * f, col, a);
      px = nx;
      py = ny;
    }
    g.text(String(n), x, y + 4.8 * f, 13.5 * f, [1, 1, 1], a);
  }
}
