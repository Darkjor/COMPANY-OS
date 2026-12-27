/** Partículas: humo, pavesas, chispas, polvo. Posiciones en el espacio que use la escena; z es altura. */
import type { Color, GL, Tex } from "../gl.ts";

export interface Bit {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  t: number; life: number;
  s0: number; s1: number;
  c0: Color; c1: Color;
  a: number; add: number; g: number; drag: number; rot: number; spin: number;
  tex: "glow" | "soft" | "white";
}
const mix = (a: Color, b: Color, k: number): Color => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const rnd = (a = 1, b?: number): number => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

export class Fx {
  l: Bit[] = [];
  max = 900;
  put(b: Partial<Bit> & { x: number; y: number }): void {
    if (this.l.length >= this.max) this.l.shift();
    this.l.push({ z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 1, s1: 0, c0: [1, 1, 1], c1: b.c0 ?? [1, 1, 1], a: 1, add: 0, g: 0, drag: 0, rot: 0, spin: 0, tex: "soft", ...b });
  }
  step(dt: number): void {
    const l = this.l;
    let n = 0;
    for (const b of l) {
      b.t += dt;
      if (b.t >= b.life) continue;
      b.vz -= b.g * dt;
      if (b.drag) {
        const f = Math.exp(-b.drag * dt);
        b.vx *= f;
        b.vy *= f;
        b.vz *= f;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.z < 0 && b.g > 0) {
        b.z = 0;
        b.vz *= -0.3;
      }
      b.rot += b.spin * dt;
      l[n++] = b;
    }
    l.length = n;
  }
  /** at: de posición de escena a unidades de la cámara; k: tamaño de una unidad. */
  draw(g: GL, at: (x: number, y: number, z: number) => [number, number], k = 1, low = -1e9, high = 1e9): void {
    for (const b of this.l) {
      if (b.y < low || b.y >= high) continue;
      const q = b.t / b.life;
      const [x, y] = at(b.x, b.y, b.z);
      const s = (b.s0 + (b.s1 - b.s0) * q) * k;
      const fade = q < 0.12 ? q / 0.12 : 1 - (q - 0.12) / 0.88;
      const t: Tex = b.tex === "glow" ? g.glow : b.tex === "white" ? g.white : g.soft;
      g.draw(t, x, y, s, s, 0, 0, 1, 1, b.a * fade, mix(b.c0, b.c1, q), b.add, b.rot);
    }
  }
}

const HOT0: Color = [1.0, 0.72, 0.30];
const HOT1: Color = [0.85, 0.16, 0.03];
const COLD0: Color = [0.55, 1.0, 0.82];
const COLD1: Color = [0.03, 0.42, 0.36];
/** Llama viva: lenguas que suben, un halo y alguna chispa. r: tamaño en unidades de la escena. */
export function flame(g: GL, t: number, x: number, y: number, r: number, cold = false, seed = 0): void {
  const [a, b] = cold ? [COLD0, COLD1] : [HOT0, HOT1];
  const f = 0.86 + 0.14 * Math.sin(t * 11 + seed * 7) * Math.sin(t * 7.3 + seed);
  g.draw(g.glow, x, y - r * 0.5, r * 9 * f, r * 9 * f, 0, 0, 1, 1, 0.34, b, 1);
  for (let i = 0; i < 6; i++) {
    const p = (t * (1.05 + (i % 3) * 0.16) + i / 6 + seed * 0.37) % 1;
    const w = r * (1.75 - p * 1.35);
    const sx = Math.sin(t * 5 + i * 2.4 + seed * 3) * r * 0.34 * p;
    g.draw(g.soft, x + sx, y - p * r * 3.1, w, w * 1.5, 0, 0, 1, 1, (1 - p) * 0.85, mix(a, b, Math.min(1, p * 1.25)), 0.85);
  }
  g.draw(g.glow, x, y - r * 0.35, r * 2.3, r * 2.3, 0, 0, 1, 1, 0.75 * f, [1, 0.92, 0.72], 1);
}
