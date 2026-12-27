/** Sustituto del dibujante WebGL para las pruebas. Sin LIENZO solo cuenta; con LIENZO=<carpeta de @napi-rs/canvas> guarda fotos de las escenas. */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";

export interface Tex { t: unknown; w: number; h: number; ok: boolean; url?: string; kind?: "white" | "glow" | "soft" | "ring" | "hoja" }
export type Color = readonly [number, number, number];
// biome-ignore lint: biblioteca opcional
let lib: any = null;
if (process.env.LIENZO) lib = createRequire(resolve(process.env.LIENZO, "x.js"))("@napi-rs/canvas");
const pics = new Map<string, any>();
const S = 2;

export const vista = { W: 390, H: 844, urls: new Set<string>(), faltan: new Set<string>(), draws: 0, frames: 0 };
let ctx: any = null;
let cv: any = null;
export const canPhoto = !!lib;
export function openPhoto(): void {
  cv = lib.createCanvas(vista.W * S, vista.H * S);
  ctx = cv.getContext("2d");
  ctx.scale(S, S);
}
export function savePhoto(file: string): void {
  writeFileSync(file, cv.toBuffer("image/png"));
  ctx = null;
}
export async function loadAll(): Promise<void> {
  for (const u of vista.urls) {
    if (pics.has(u)) continue;
    try {
      pics.set(u, await lib.loadImage(resolve("public", u.replace(/^\/+/, ""))));
    } catch {
      vista.faltan.add(u);
      pics.set(u, null);
    }
  }
}
const css = (c: Color, a: number): string => `rgba(${c.map((x) => Math.round(Math.min(1, x) * 255)).join(",")},${a})`;

/** Si al dibujante de verdad le sale un método nuevo, aquí truena el chequeo de tipos y no una prueba a medias. */
export class GL implements Record<keyof import("../src/client/gl.ts").GL, unknown> {
  g = { isContextLost: () => false };
  W = 1; H = 1; dpr = 1; cap = 2; cx = 0; cy = 0; z = 1; ox = 0; oy = 0; draws = 0;
  white: Tex = { t: 0, w: 4, h: 4, ok: true, kind: "white" };
  glow: Tex = { t: 0, w: 128, h: 128, ok: true, kind: "glow" };
  soft: Tex = { t: 0, w: 64, h: 64, ok: true, kind: "soft" };
  ring: Tex = { t: 0, w: 256, h: 256, ok: true, kind: "ring" };
  private cache = new Map<string, Tex>();
  cv: HTMLCanvasElement;
  constructor(c: HTMLCanvasElement) { this.cv = c; }
  make(size: number, fn: (c: CanvasRenderingContext2D) => void, h = size): Tex {
    if (!lib) return { t: 0, w: size, h, ok: true, kind: "soft" };
    const c = lib.createCanvas(size, h);
    fn(c.getContext("2d"));
    const url = `hecha:${pics.size}`;
    pics.set(url, c);
    return { t: 0, w: size, h, ok: true, url };
  }
  private kept = new Map<string, Tex>();
  keep(id: string, size: number, fn: (c: CanvasRenderingContext2D) => void): Tex {
    let t = this.kept.get(id);
    if (!t) this.kept.set(id, (t = this.make(size, fn)));
    return t;
  }
  repeat(): void { /* nada */ }
  img(url: string): Tex {
    vista.urls.add(url);
    let t = this.cache.get(url);
    const p = pics.get(url);
    if (!t) this.cache.set(url, (t = { t: 0, w: 100, h: 100, ok: true, url }));
    if (p) { t.w = p.width; t.h = p.height; }
    return t;
  }
  async ready(url: string): Promise<Tex> { return this.img(url); }
  resize(): boolean {
    if (this.W === vista.W && this.H === vista.H) return false;
    this.W = vista.W; this.H = vista.H;
    return true;
  }
  begin(): void { vista.frames++; this.draws = 0; this.screen(); if (ctx) { ctx.fillStyle = "#1b1520"; ctx.fillRect(0, 0, this.W, this.H); } }
  screen(): void { this.cx = this.cy = this.ox = this.oy = 0; this.z = 1; }
  cam(x: number, y: number, z: number, ox = this.W / 2, oy = this.H / 2): void { this.cx = x; this.cy = y; this.z = z; this.ox = ox; this.oy = oy; }
  draw(t: Tex, x: number, y: number, w: number, h: number, u0 = 0, v0 = 0, u1 = 1, v1 = 1, a = 1, col?: Color | null, add = 0, rot = 0): void {
    vista.draws++;
    if (![x, y, w, h, u0, v0, u1, v1, a, rot].every(Number.isFinite)) throw new Error(`dibujo con números rotos: ${JSON.stringify([t.url ?? t.kind, x, y, w, h, u0, v0, u1, v1, a, rot])}`);
    if (!ctx || a <= 0.003) return;
    const X = (x - this.cx) * this.z + this.ox;
    const Y = (y - this.cy) * this.z + this.oy;
    ctx.save();
    ctx.translate(X, Y);
    if (rot) ctx.rotate(rot);
    ctx.globalAlpha = Math.min(1, a);
    if (add > 0.5) ctx.globalCompositeOperation = "lighter";
    const W = w * this.z;
    const H = h * this.z;
    if (t.kind) {
      const c = col ?? [1, 1, 1];
      if (t.kind === "white") { ctx.fillStyle = css(c, 1); ctx.fillRect(-W / 2, -H / 2, W, H); }
      else if (t.kind !== "hoja") {
        ctx.scale(W / 2, H / 2);
        const g = ctx.createRadialGradient(0, 0, t.kind === "ring" ? 0.7 : 0, 0, 0, 1);
        if (t.kind === "ring") { g.addColorStop(0, css(c, 0)); g.addColorStop(0.8, css(c, 1)); g.addColorStop(1, css(c, 0)); }
        else { g.addColorStop(0, css(c, 1)); g.addColorStop(t.kind === "glow" ? 0.25 : 0.55, css(c, t.kind === "glow" ? 0.55 : 0.75)); g.addColorStop(1, css(c, 0)); }
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
      }
    } else {
      const p = pics.get(t.url!);
      if (p) {
        ctx.scale(u1 < u0 ? -1 : 1, v1 < v0 ? -1 : 1);
        ctx.drawImage(p, Math.min(u0, u1) * p.width, Math.min(v0, v1) * p.height, Math.abs(u1 - u0) * p.width, Math.abs(v1 - v0) * p.height, -W / 2, -H / 2, W, H);
      }
    }
    ctx.restore();
  }
  stand(t: Tex, x: number, y: number, w: number, a = 1, col?: Color | null, add = 0): void { const h = (w * t.h) / t.w; this.draw(t, x, y - h / 2, w, h, 0, 0, 1, 1, a, col, add); }
  rect(x: number, y: number, w: number, h: number, col: Color, a = 1): void { this.draw(this.white, x + w / 2, y + h / 2, w, h, 0, 0, 1, 1, a, col); }
  line(x0: number, y0: number, x1: number, y1: number, w: number, col: Color, a = 1, add = 0): void { const dx = x1 - x0; const dy = y1 - y0; this.draw(this.white, (x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(dx, dy), w, 0.3, 0.3, 0.7, 0.7, a, col, add, Math.atan2(dy, dx)); }
  flush(): void { /* nada */ }
  mist(_t: number, hi: Color, lo: Color, lights: readonly [number, number, number, number][] = [], over = 0): void {
    if (!ctx) return;
    if (over > 0) return;
    const g = ctx.createLinearGradient(0, 0, 0, this.H);
    g.addColorStop(0, css(lo, 1)); g.addColorStop(0.5, css([(hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2, (hi[2] + lo[2]) / 2], 1)); g.addColorStop(1, css(lo, 1));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.W, this.H);
    for (const [x, y, r] of lights) this.draw(this.glow, x, y, r * 3, r * 2.4, 0, 0, 1, 1, 0.35, [1, 0.52, 0.2], 1);
  }
  text(s: string, x: number, y: number, size: number, col: Color = [1, 1, 1], a = 1, align = 0.5): void {
    if (!ctx) return;
    const k = size * this.z;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    ctx.font = `600 ${k}px sans-serif`;
    ctx.textAlign = align === 0.5 ? "center" : align ? "right" : "left";
    const X = (x - this.cx) * this.z + this.ox;
    const Y = (y - this.cy) * this.z + this.oy;
    ctx.lineWidth = k / 5; ctx.strokeStyle = "rgba(20,12,24,.92)"; ctx.strokeText(s, X, Y);
    ctx.fillStyle = css(col, 1); ctx.fillText(s, X, Y);
    ctx.restore();
  }
  fonts(): void { /* nada */ }
}
