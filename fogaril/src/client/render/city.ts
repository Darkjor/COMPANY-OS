/** La ciudad: un risco sobre la Bruma con sus edificios, su gente y la dragona en el nido. */
import { app } from "../app.ts";
import { ART, buildingArt, dragonArt, drawFlight, drawUnit, url } from "../art.ts";
import type { Color, GL } from "../gl.ts";
import { View, type Scene } from "../stage.ts";
import { BUILDING_IDS, stageOf } from "../../core/data.ts";
import type { BuildingId, TroopId } from "../../core/types.ts";
import { flame, Fx, rnd } from "./fx.ts";

export const MIST_HI: Color = [0.62, 0.55, 0.66];
export const MIST_LO: Color = [0.2, 0.155, 0.235];
/** Píxeles de la base por metro. */
const M = 34.13;

interface Walker { u: TroopId; via: number; at: number; dir: 1 | -1; v: number; ph: number; wait: number }
/** Chimeneas y hornos: de dónde sale humo en cada edificio, en fracción de su imagen. */
const SMOKE: Partial<Record<BuildingId, [number, number][]>> = { casas: [[0.2, 0.08], [0.62, 0.06]], granja: [[0.26, 0.06]], fortaleza: [[0.72, 0.3]], cuartel: [[0.5, 0.2]] };

export class CityScene implements Scene {
  view = new View();
  calm = 30;
  onTap: (b: BuildingId | null) => void = () => undefined;
  /** Edificio que la guía señala o que está abierto. */
  point: BuildingId | null = null;
  open: BuildingId | null = null;
  /** Coloca las etiquetas de la interfaz encima del lienzo. */
  place: ((b: BuildingId, x: number, y: number, z: number) => void) | null = null;
  private fx = new Fx();
  private walkers: Walker[] = [];
  private born = 0;
  private flash = new Map<BuildingId, number>();
  /** Vuelo alrededor del risco: instante de despegue. */
  private lap = 0;
  private nextLap = 0;
  private fitted = false;

  constructor() {
    this.view.box = [-60, 120, 2108, 2560];
    for (let i = 0; i < 14; i++) this.walkers.push({ u: i % 5 === 0 ? "recluta" : i % 7 === 3 ? "arquero" : "porteador", via: i % ART.via.length, at: rnd(1), dir: rnd() < 0.5 ? 1 : -1, v: rnd(34, 48), ph: rnd(4), wait: rnd(6) });
  }
  size(w: number, h: number): void {
    const v = this.view;
    const free = h * 0.98;
    // en un teléfono de pie se ve toda la altura; en pantalla ancha, todo el ancho útil
    const whole = Math.min(free / 2240, w / 1100);
    v.min = Math.max(0.2, Math.min(whole * 0.92, w / 2100));
    v.max = 1.5;
    if (!this.fitted) {
      this.fitted = true;
      v.jump(1040, 1300, w > h ? Math.max(0.42, w / 2700) : Math.max(whole, 0.32));
      if (w > h) v.jump(1040, 1080);
    }
  }
  /** Destello de obra terminada. */
  spark(b: BuildingId): void {
    this.flash.set(b, performance.now());
    const [x, y, r] = ART.solar[b];
    for (let i = 0; i < 46; i++) {
      const a = rnd(Math.PI * 2);
      this.fx.put({ x: x + Math.cos(a) * r * rnd(0.3, 1), y: y + Math.sin(a) * r * 0.5, z: rnd(60), vx: Math.cos(a) * rnd(60), vy: Math.sin(a) * 20, vz: rnd(60, 230), life: rnd(0.8, 1.7), s0: rnd(8, 20), s1: 0, c0: [1, 0.86, 0.5], c1: [1, 0.35, 0.08], add: 1, tex: "glow", drag: 0.8 });
      if (i % 2) this.fx.put({ x: x + Math.cos(a) * r * 0.8, y: y + Math.sin(a) * r * 0.45, z: 4, vx: Math.cos(a) * 60, vy: Math.sin(a) * 26, vz: rnd(10, 40), life: rnd(0.8, 1.5), s0: 34, s1: 110, c0: [0.72, 0.66, 0.6], a: 0.4, drag: 2 });
    }
  }
  focus(b: BuildingId, z?: number): void {
    const [x, y] = ART.solar[b];
    const k = z ?? Math.max(this.view.z, Math.min(0.85, this.view.min * 2.1));
    this.view.fly(x, y - 90, k);
  }
  /** Despega y da una vuelta. */
  flyLap(now = performance.now() / 1000): void {
    if (!this.lap) this.lap = now;
  }

  private rectOf(b: BuildingId): [number, number, number, number] | null {
    const l = app.city().b[b];
    const p = l > 0 ? ART.ciudad[buildingArt(b, l)] : null;
    return p ? [p.x, p.y, p.x + p.w, p.y + p.h] : null;
  }
  hit(px: number, py: number): BuildingId | null {
    const [x, y] = this.view.world(px, py);
    let best: BuildingId | null = null;
    let by = -1;
    for (const b of BUILDING_IDS) {
      const [cx, cy, r] = ART.solar[b];
      const q = this.rectOf(b);
      let ok = Math.hypot((x - cx) / r, (y - cy) / (r * 0.72)) < 1.05;
      if (!ok && q && b !== "muralla") ok = x > q[0] + (q[2] - q[0]) * 0.1 && x < q[2] - (q[2] - q[0]) * 0.18 && y > q[1] + (q[3] - q[1]) * 0.06 && y < q[3];
      if (b === "muralla" && !ok && q) {
        const u = Math.abs(x - 1024) / 960;
        const edge = 2090 - 560 * u * u;
        ok = u < 1 && y > edge - 150 && y < edge + 70;
      }
      if (ok && cy > by) {
        by = cy;
        best = b;
      }
    }
    return best;
  }
  tap(x: number, y: number): void {
    this.onTap(this.hit(x, y));
  }
  hover(x: number, y: number): boolean {
    return !!this.hit(x, y);
  }

  frame(g: GL, t: number, dt: number): void {
    if (!app.s) return;
    const c = app.city();
    const v = this.view;
    const now = app.now();
    this.born ||= t;
    this.fx.step(dt);
    g.cam(v.x, v.y, v.z, v.ox, v.oy);
    const beacon: [number, number, number, number][] = [[1024, 700, 620, 0.35]];
    g.mist(t, MIST_HI, MIST_LO, beacon, 0, Math.max(0.42, v.z));
    g.draw(g.img(url("ciudad/base")), 1024, 1280, 2048, 2560);
    // orden de pintado: de atrás hacia adelante
    const work = new Map(c.builds.map((j) => [j.b, j]));
    const list: { y: number; f: () => void }[] = [];
    for (const b of BUILDING_IDS) {
      const [cx, cy, r] = ART.solar[b];
      const lvl = c.b[b];
      const job = work.get(b);
      const on = this.point === b || this.open === b;
      if (on) list.push({ y: cy - r, f: () => this.ring(g, t, cx, cy, r, this.point === b) });
      if (lvl > 0) {
        const name = buildingArt(b, lvl);
        const p = ART.ciudad[name]!;
        const fl = this.flash.get(b);
        const k = fl ? Math.max(0, 1 - (performance.now() - fl) / 900) : 0;
        const col: Color | null = k > 0 ? [1 + k * 1.3, 1 + k, 1 + k * 0.6] : null;
        list.push({
          y: b === "muralla" ? 2000 : cy,
          f: () => {
            g.draw(g.img(url(`ciudad/${name}`)), p.x + p.w / 2, p.y + p.h / 2, p.w, p.h, 0, 0, 1, 1, 1, col);
            p.f.forEach((q, i) => flame(g, t, p.x + q[0]!, p.y + q[1]!, q[2]!, !!q[3], i + cx));
            for (const [sx, sy] of SMOKE[b] ?? []) if (Math.random() < dt * 2.4) this.fx.put({ x: p.x + p.w * sx, y: p.y + p.h * sy, vx: rnd(4, 16), vz: rnd(26, 44), life: rnd(2.6, 4.2), s0: 12, s1: 62, c0: [0.78, 0.74, 0.76], c1: [0.6, 0.56, 0.62], a: 0.2 });
            if (b === "nido") this.nest(g, t, cx, cy);
          },
        });
      } else if (!job) list.push({ y: cy - 2, f: () => undefined });
      if (job) {
        const s = ART.ciudad.andamio1;
        if (s) {
          const k = (r * 2.05) / s.w;
          list.push({ y: cy + 1, f: () => g.draw(g.img(url("ciudad/andamio1")), cx, cy - s.h * k * 0.5 + r * 0.42, s.w * k, s.h * k) });
        }
        if (Math.random() < dt * 5) this.fx.put({ x: cx + rnd(-r, r) * 0.6, y: cy + rnd(-r, r) * 0.3, z: rnd(40), vx: rnd(-16, 16), vz: rnd(12, 40), life: rnd(0.8, 1.6), s0: 14, s1: 60, c0: [0.76, 0.69, 0.6], a: 0.3 });
      }
    }
    for (const w of this.walkers) {
      const p = this.walk(w, dt);
      list.push({ y: p[1], f: () => this.person(g, w, p) });
    }
    this.troops(g, t, list);
    list.sort((a, b) => a.y - b.y);
    for (const o of list) o.f();
    this.fx.draw(g, (x, y, z) => [x, y - z]);
    this.sky(g, t, dt);
    // velo de niebla que pasa por delante, más abajo que arriba
    g.mist(t * 1.4 + 40, [0.72, 0.64, 0.76], [0.42, 0.34, 0.47], [], 0.34, Math.max(0.5, v.z * 1.2));
    if (this.place) {
      for (const b of BUILDING_IDS) {
        const [cx, cy, r] = ART.solar[b];
        const [x, y] = v.at(cx, cy + r * 0.52);
        this.place(b, x, y, v.z);
      }
    }
    void now;
  }
  private ring(g: GL, t: number, x: number, y: number, r: number, hot: boolean): void {
    const k = 1 + 0.05 * Math.sin(t * 4);
    const col: Color = hot ? [1, 0.7, 0.25] : [0.95, 0.86, 1];
    g.draw(g.glow, x, y, r * 3.3 * k, r * 2.3 * k, 0, 0, 1, 1, hot ? 0.6 : 0.34, col, 0.85);
  }
  private nest(g: GL, t: number, cx: number, cy: number): void {
    const d = app.city().dragon;
    const y = cy + 26;
    if (!d.born) {
      const e = ART.anexos.includes("huevo_nido") ? g.img(url("anexos/huevo_nido")) : null;
      const k = 1 + 0.02 * Math.sin(t * 2.2);
      g.draw(g.glow, cx, y - 40, 330 * k, 260 * k, 0, 0, 1, 1, 0.5, [1, 0.45, 0.15], 1);
      if (e) g.stand(e, cx, y + 26, 118);
      else {
        g.draw(g.soft, cx, y - 40, 84, 116, 0, 0, 1, 1, 1, [0.5, 0.18, 0.14]);
        g.draw(g.glow, cx - 10, y - 56, 60, 80, 0, 0, 1, 1, 0.7, [1, 0.5, 0.2], 1);
      }
      if (Math.random() < 0.06) this.fx.put({ x: cx + rnd(-40, 40), y, z: 30, vz: rnd(20, 60), life: 1.8, s0: 8, s1: 0, c0: [1, 0.6, 0.2], c1: [1, 0.2, 0.05], add: 1, tex: "glow" });
      return;
    }
    if (d.out || this.lap) return;
    const v = dragonArt(d);
    const s = stageOf(d.lvl);
    const w = [0, 190, 250, 300, 330][s]!;
    const q = ART.dra[v]?.nido ?? [523, 352];
    const im = g.img(url(`dra/${v}_nido`));
    const b = Math.sin(t * 1.35);
    const h = (w * q[1]) / q[0];
    // sombra y respiración: el lomo sube y baja apenas
    g.draw(g.soft, cx + 8, y + 4, w * 0.86, w * 0.3, 0, 0, 1, 1, 0.42, [0.05, 0.03, 0.06]);
    g.draw(im, cx, y + 20 - (h * (1 + 0.014 * b)) / 2, w * (1 - 0.004 * b), h * (1 + 0.014 * b), 0, 0, 1, 1, 1, d.hp < 0.35 ? [0.72, 0.68, 0.74] : null);
    if (b > 0.96 && Math.random() < 0.5) this.fx.put({ x: cx + w * 0.45, y: y - 1, z: h * 0.52, vx: rnd(14, 40), vz: rnd(4, 16), life: rnd(1.2, 2.2), s0: 6, s1: 38, c0: [0.8, 0.74, 0.76], a: 0.34 });
  }
  private pointAt(w: Walker): [number, number, number, number] {
    const l = ART.via[w.via]!;
    const f = Math.max(0, Math.min(1, w.at)) * (l.length - 1);
    const i = Math.min(l.length - 2, Math.floor(f));
    const a = l[i]!;
    const b = l[i + 1]!;
    const k = f - i;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) * w.dir, (b[1] - a[1]) * w.dir];
  }
  private walk(w: Walker, dt: number): [number, number, number, number] {
    if (w.wait > 0) w.wait -= dt;
    else {
      const l = ART.via[w.via]!;
      let len = 0;
      for (let i = 1; i < l.length; i++) len += Math.hypot(l[i]![0] - l[i - 1]![0], l[i]![1] - l[i - 1]![1]);
      w.at += (w.dir * w.v * dt) / Math.max(1, len);
      w.ph += (dt * w.v) / 13;
      if (w.at <= 0 || w.at >= 1) {
        w.at = Math.max(0, Math.min(1, w.at));
        // en cada cruce escoge otro camino que empiece cerca
        const p = this.pointAt(w);
        const near: [number, 1 | -1][] = [];
        ART.via.forEach((q, i) => {
          for (const [e, d] of [[q[0]!, 1], [q[q.length - 1]!, -1]] as const) if (Math.hypot(e[0] - p[0], e[1] - p[1]) < 60) near.push([i, d]);
        });
        const o = near[Math.floor(rnd(near.length))];
        if (o && rnd() < 0.8) {
          w.via = o[0];
          w.dir = o[1];
          w.at = o[1] > 0 ? 0 : 1;
        } else w.dir = -w.dir as 1 | -1;
        w.wait = rnd(0.2, 3.4);
      }
    }
    return this.pointAt(w);
  }
  private person(g: GL, w: Walker, p: [number, number, number, number]): void {
    const side = Math.abs(p[2]) > Math.abs(p[3]) * 0.8;
    const row = side ? 1 : p[3] < 0 ? 0 : 2;
    g.draw(g.soft, p[0] + 3, p[1], 24, 11, 0, 0, 1, 1, 0.4, [0.05, 0.03, 0.05]);
    drawUnit(g, w.u, w.wait > 0 ? 0 : Math.floor(w.ph) % 4, row, p[0], p[1], M * 0.82, side && p[2] > 0);
  }
  /** Tu tropa formada frente al Cuartel: se nota cuando crece el ejército. */
  private troops(g: GL, t: number, list: { y: number; f: () => void }[]): void {
    const c = app.city();
    if (c.b.cuartel < 1) return;
    const [cx, cy] = ART.solar.cuartel;
    const l: TroopId[] = ["recluta", "arquero", "alabardero", "caballero", "mago", "minotauro", "golem", "aguila"];
    let row = 0;
    for (const u of l) {
      const n = c.troops[u] ?? 0;
      if (!n || !ART.uni[u]) continue;
      const k = Math.min(u === "golem" || u === "minotauro" || u === "caballero" ? 4 : 7, Math.ceil(Math.sqrt(n / 3)));
      for (let i = 0; i < k; i++) {
        const x = cx - 150 + i * (u === "golem" || u === "caballero" ? 62 : 36) + (row % 2) * 14;
        const y = cy + 118 + row * 30;
        const idle = Math.sin(t * 0.9 + i * 1.7 + row) > 0.985;
        list.push({
          y,
          f: () => {
            g.draw(g.soft, x + 3, y, 26, 11, 0, 0, 1, 1, 0.38, [0.05, 0.03, 0.05]);
            drawUnit(g, u, idle ? 1 : 0, 2, x, y, M * 0.82);
          },
        });
      }
      if (++row > 3) break;
    }
  }
  /** Vuelta de la dragona alrededor de la ciudad, y aves lejanas. */
  private sky(g: GL, t: number, dt: number): void {
    const d = app.city().dragon;
    if (!this.nextLap) this.nextLap = t + rnd(16, 30);
    if (d.born && !d.out && d.hp > 0.6 && !this.lap && t > this.nextLap) this.lap = t;
    if (this.lap) {
      const [nx, ny] = ART.solar.nido;
      const T = 17;
      const k = (t - this.lap) / T;
      if (k >= 1 || d.out) {
        this.lap = 0;
        this.nextLap = t + rnd(45, 90);
      } else {
        // sale del nido, rodea el risco y vuelve
        const a = -0.35 + k * Math.PI * 2;
        const s = Math.min(1, Math.min(k, 1 - k) * 6);
        const e = s * s * (3 - 2 * s);
        const ex = 1024 + Math.cos(a) * 980;
        const ey = 1130 + Math.sin(a) * 760;
        const x = nx + (ex - nx) * e;
        const y = ny + (ey - ny) * e - 180 * e;
        const dx = -Math.sin(a) * 980;
        const dy = Math.cos(a) * 760;
        const dir = Math.abs(dx) > Math.abs(dy) * 0.9 ? (dx > 0 ? 1 : 3) : dy < 0 ? 0 : 2;
        const lean = dir === 1 ? Math.atan2(dy, dx) * 0.45 : dir === 3 ? Math.atan2(-dy, -dx) * 0.45 : dir === 0 ? Math.atan2(dx, -dy) * 0.55 : -Math.atan2(dx, dy) * 0.55;
        const size = [0, 0.86, 0.9, 1, 1.06][stageOf(d.lvl)]! * M;
        const v = dragonArt(d);
        drawFlight(g, v, t * 1.05, dir, x + 60 * e, y + 330 * e, size * 0.8, 0.3 * e, [0.04, 0.02, 0.06], lean);
        drawFlight(g, v, t * 1.05, dir, x, y, size, 1, null, lean);
      }
    }
    for (let i = 0; i < 5; i++) {
      const k = ((t * 0.012 + i * 0.013) % 1) * 3200 - 500;
      const y = 330 + i * 26 + Math.sin(t * 0.3 + i) * 30;
      const f = Math.sin(t * 7 + i * 2);
      g.line(k - 12, y - 5 * f, k, y, 2.4, [0.16, 0.12, 0.19], 0.75);
      g.line(k, y, k + 12, y - 5 * f, 2.4, [0.16, 0.12, 0.19], 0.75);
    }
    void dt;
  }
}
