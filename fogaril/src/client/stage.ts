/** El lienzo: un solo WebGL con la escena que toque, y los dedos (arrastrar, pellizcar, tocar). */
import { GL } from "./gl.ts";

export class View {
  x = 0;
  y = 0;
  z = 1;
  min = 0.3;
  max = 1.4;
  /** Límites del mundo: x0, y0, x1, y1. */
  box: [number, number, number, number] = [-1e9, -1e9, 1e9, 1e9];
  /** Centro de la vista en pantalla, para dejar libre lo que tapan los paneles. */
  ox = 0;
  oy = 0;
  W = 1;
  H = 1;
  /** Lo que tapa del todo un panel abierto, a la derecha y abajo: ahí no importa que se acabe el mundo. */
  cr = 0;
  cb = 0;
  private to: { x: number; y: number; z: number } | null = null;
  vx = 0;
  vy = 0;
  held = false;

  fly(x: number, y: number, z = this.z): void {
    this.to = { x, y, z: Math.max(this.min, Math.min(this.max, z)) };
    this.vx = this.vy = 0;
  }
  jump(x: number, y: number, z = this.z): void {
    this.to = null;
    this.vx = this.vy = 0;
    this.x = x;
    this.y = y;
    this.z = Math.max(this.min, Math.min(this.max, z));
    this.clamp();
  }
  pan(dx: number, dy: number): void {
    this.to = null;
    this.x -= dx / this.z;
    this.y -= dy / this.z;
    this.clamp();
  }
  zoom(f: number, px: number, py: number): void {
    this.to = null;
    const [wx, wy] = this.world(px, py);
    this.z = Math.max(this.min, Math.min(this.max, this.z * f));
    this.x = wx - (px - this.ox) / this.z;
    this.y = wy - (py - this.oy) / this.z;
    this.clamp();
  }
  world(px: number, py: number): [number, number] {
    return [this.x + (px - this.ox) / this.z, this.y + (py - this.oy) / this.z];
  }
  at(x: number, y: number): [number, number] {
    return [(x - this.x) * this.z + this.ox, (y - this.y) * this.z + this.oy];
  }
  private lim(v: number, a: number, b: number, before: number, after: number): number {
    const lo = a + before / this.z;
    const hi = b - after / this.z;
    return lo > hi ? (a + b) / 2 + (before - after) / 2 / this.z : Math.max(lo, Math.min(hi, v));
  }
  clamp(): void {
    this.x = this.lim(this.x, this.box[0], this.box[2], this.ox, this.W - this.cr - this.ox);
    this.y = this.lim(this.y, this.box[1], this.box[3], this.oy, this.H - this.cb - this.oy);
  }
  step(dt: number): boolean {
    if (this.to) {
      const k = 1 - Math.exp(-dt * 6.5);
      this.x += (this.to.x - this.x) * k;
      this.y += (this.to.y - this.y) * k;
      this.z += (this.to.z - this.z) * k;
      const near = Math.abs(this.to.x - this.x) * this.z < 0.6 && Math.abs(this.to.y - this.y) * this.z < 0.6 && Math.abs(this.to.z / this.z - 1) < 0.004;
      this.clamp();
      if (near) this.to = null;
      return true;
    }
    if (!this.held && Math.abs(this.vx) + Math.abs(this.vy) > 8) {
      this.x -= (this.vx * dt) / this.z;
      this.y -= (this.vy * dt) / this.z;
      const f = Math.exp(-dt * 4.2);
      this.vx *= f;
      this.vy *= f;
      this.clamp();
      return true;
    }
    this.vx = this.held ? this.vx : 0;
    this.vy = this.held ? this.vy : 0;
    return this.held;
  }
}

export interface Scene {
  view: View;
  /** Cuadros por segundo cuando nadie toca nada. */
  calm: number;
  size?(w: number, h: number): void;
  frame(g: GL, t: number, dt: number): void;
  tap?(x: number, y: number): void;
  hover?(x: number, y: number): boolean;
  /** Devuelve verdadero si la escena se queda con el dedo (apuntar en batalla). */
  down?(x: number, y: number): boolean;
  move?(x: number, y: number): void;
  up?(x: number, y: number, cancel: boolean): void;
  /** Que no se pueda arrastrar ni acercar. */
  fixed?: boolean;
}

class Stage {
  gl: GL | null = null;
  scene: Scene | null = null;
  /** Lo que tapan los paneles: arriba, derecha, abajo, izquierda. */
  pad: [number, number, number, number] = [0, 0, 0, 0];
  private cover: [number, number] = [0, 0];
  private pts = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number }>();
  private grab = false;
  private last = 0;
  private busy = 0;
  private dist = 0;
  fps = 60;
  after: (() => void) | null = null;
  /** El navegador le quitó la tarjeta gráfica a la página (pasa al cambiar de aplicación en algunos teléfonos). */
  lost = false;
  onLost: (() => void) | null = null;
  /** Baja la nitidez sola si no alcanzan los cuadros. */
  auto = true;
  private lag = 0;
  private eco = false;
  get saver(): boolean {
    return this.eco;
  }
  /** Ahorro de batería: menos nitidez y menos cuadros. */
  set saver(on: boolean) {
    this.eco = on;
    try {
      localStorage.setItem("fogaril.ahorro", on ? "1" : "");
    } catch {
      /* sin almacenamiento: dura lo que la visita */
    }
    if (this.gl) this.gl.cap = on ? 1 : 2;
  }

  open(cv: HTMLCanvasElement): boolean {
    try {
      this.gl = new GL(cv);
    } catch {
      return false;
    }
    try {
      this.eco = localStorage.getItem("fogaril.ahorro") === "1";
    } catch {
      this.eco = false;
    }
    if (this.eco) this.gl.cap = 1;
    cv.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
      this.onLost?.();
    });
    cv.addEventListener("webglcontextrestored", () => {
      const cap = this.gl!.cap;
      try {
        this.gl = new GL(cv);
      } catch {
        return;
      }
      this.gl.cap = cap;
      this.lost = false;
      void document.fonts?.ready.then(() => this.gl?.fonts());
      this.layout();
      this.onLost?.();
    });
    cv.addEventListener("pointerdown", this.down);
    cv.addEventListener("pointermove", this.move);
    cv.addEventListener("pointerup", this.up);
    cv.addEventListener("pointercancel", this.up);
    cv.addEventListener("wheel", this.wheel, { passive: false });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("keydown", this.key);
    void document.fonts?.ready.then(() => this.gl?.fonts());
    requestAnimationFrame(this.loop);
    return true;
  }
  set(s: Scene | null): void {
    this.scene = s;
    this.pts.clear();
    this.grab = false;
    this.layout();
  }
  layout(): void {
    const g = this.gl;
    const s = this.scene;
    if (!g || !s) return;
    g.resize();
    const v = s.view;
    v.W = g.W;
    v.H = g.H;
    const [t, r, b, l] = this.pad;
    v.ox = l + (g.W - l - r) / 2;
    v.oy = t + (g.H - t - b) / 2;
    [v.cr, v.cb] = this.cover;
    s.size?.(g.W, g.H);
    v.clamp();
  }
  setPad(p: [number, number, number, number], cover: [number, number] = [0, 0]): void {
    if (p.every((x, i) => x === this.pad[i]) && cover.every((x, i) => x === this.cover[i])) return;
    this.pad = p;
    this.cover = cover;
    this.layout();
  }
  private loop = (t: number): void => {
    requestAnimationFrame(this.loop);
    const g = this.gl;
    const s = this.scene;
    if (!g || !s || document.hidden || g.g.isContextLost()) return;
    if (g.resize()) this.layout();
    const dt = Math.min(0.1, (t - this.last) / 1000);
    const live = this.pts.size > 0 || this.busy > t;
    if (!live && dt < 1 / (this.eco ? Math.min(20, s.calm) : s.calm) - 0.004) return;
    this.last = t;
    this.lag = dt > 0.05 ? this.lag + 1 : Math.max(0, this.lag - 2);
    if (this.auto && !this.eco && this.lag > 40 && g.cap > 1) {
      // más vale un poco menos nítido que a tirones
      g.cap = Math.max(1, Math.min(g.cap, devicePixelRatio || 1) - 0.5);
      this.lag = 0;
    }
    this.fps += (1 / Math.max(0.001, dt) - this.fps) * 0.05;
    if (s.view.step(dt)) this.busy = t + 250;
    g.begin();
    s.frame(g, t / 1000, dt);
    g.flush();
    this.after?.();
  };
  private xy(e: PointerEvent | WheelEvent): [number, number] {
    const r = this.gl!.cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  private down = (e: PointerEvent): void => {
    const s = this.scene;
    if (!s) return;
    const [x, y] = this.xy(e);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    this.pts.set(e.pointerId, { x, y, x0: x, y0: y, t0: performance.now() });
    if (this.pts.size === 1) {
      this.grab = !!s.down?.(x, y);
      s.view.held = true;
      s.view.vx = s.view.vy = 0;
    } else {
      if (this.grab) s.up?.(x, y, true);
      this.grab = false;
      const [a, b] = [...this.pts.values()];
      this.dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    }
  };
  private move = (e: PointerEvent): void => {
    const s = this.scene;
    if (!s) return;
    const [x, y] = this.xy(e);
    const p = this.pts.get(e.pointerId);
    if (!p) {
      if (e.pointerType === "mouse" && s.hover) this.gl!.cv.style.cursor = s.hover(x, y) ? "pointer" : "";
      return;
    }
    const dx = x - p.x;
    const dy = y - p.y;
    p.x = x;
    p.y = y;
    if (this.grab) {
      s.move?.(x, y);
      return;
    }
    if (s.fixed) return;
    if (this.pts.size === 1) {
      if (Math.hypot(x - p.x0, y - p.y0) < 5) return;
      s.view.pan(dx, dy);
      const k = 0.35;
      s.view.vx = s.view.vx * (1 - k) + dx * 60 * k;
      s.view.vy = s.view.vy * (1 - k) + dy * 60 * k;
    } else {
      const [a, b] = [...this.pts.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      s.view.pan(dx / 2, dy / 2);
      if (this.dist > 0) s.view.zoom(d / this.dist, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
      this.dist = d;
    }
  };
  private up = (e: PointerEvent): void => {
    const s = this.scene;
    const p = this.pts.get(e.pointerId);
    this.pts.delete(e.pointerId);
    if (!s || !p) return;
    const [x, y] = this.xy(e);
    if (!this.pts.size) {
      s.view.held = false;
      if (performance.now() - this.last > 90) s.view.vx = s.view.vy = 0;
    } else if (this.pts.size === 1) this.dist = 0;
    if (this.grab) {
      if (!this.pts.size) {
        this.grab = false;
        s.up?.(x, y, e.type === "pointercancel");
      }
      return;
    }
    if (e.type !== "pointercancel" && Math.hypot(x - p.x0, y - p.y0) < 8 && performance.now() - p.t0 < 500 && !this.pts.size) s.tap?.(x, y);
  };
  private wheel = (e: WheelEvent): void => {
    const s = this.scene;
    e.preventDefault();
    if (!s || s.fixed) return;
    const [x, y] = this.xy(e);
    s.view.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014)), x, y);
    this.busy = performance.now() + 250;
  };
  private key = (e: KeyboardEvent): void => {
    const s = this.scene;
    if (!s || s.fixed || (e.target as Element | null)?.closest?.("input,textarea,select,[role=dialog]")) return;
    const v = s.view;
    const d: Record<string, [number, number]> = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] };
    const m = d[e.key];
    if (m) v.pan(...m);
    else if (e.key === "+" || e.key === "=") v.zoom(1.18, v.ox, v.oy);
    else if (e.key === "-") v.zoom(1 / 1.18, v.ox, v.oy);
    else return;
    e.preventDefault();
    this.busy = performance.now() + 250;
  };
}
/** Pantalla de computadora o tableta acostada. Un teléfono acostado es ancho, pero no tiene alto: usa su propio acomodo. */
export const roomy = (): boolean => innerWidth >= 860 && innerHeight > 480;
export const stage = new Stage();
