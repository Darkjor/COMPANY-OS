/** Dibujante propio sobre WebGL2: miles de estampas por cuadro en una sola pasada, con brillo aditivo y un mar de niebla. */
export interface Tex { t: WebGLTexture; w: number; h: number; ok: boolean }
export type Color = readonly [number, number, number];

const N = 8;
const MAX = 6000;
/**
 * Memoria de video que pueden ocupar las imágenes, en bytes. La ciudad, el mapa y una batalla caben juntos (unos 145 MB);
 * lo que se vaya sumando batalla tras batalla, no: un teléfono modesto cierra la página cuando se le acaba.
 */
const ROOM = 160e6;
/** Lo que nadie ha dibujado en este rato se puede soltar. */
const STALE = 12_000;
const STRIDE = 11;
const VS = `#version 300 es
layout(location=0) in vec2 p; layout(location=1) in vec2 u; layout(location=2) in vec4 c; layout(location=3) in vec3 k;
uniform vec2 s; out vec2 v; out vec4 q; out float g; out float y; flat out int i;
void main(){ v=u; q=c; g=k.y; y=k.z; i=int(k.x+.5); gl_Position=vec4(p.x/s.x*2.-1.,1.-p.y/s.y*2.,0.,1.); }`;
/* El tinte cambia la tela roja por cardenillo y la verde por azul, y deja piel, cuero y metal como estaban: así se ve de quién es cada tropa. */
const FS = `#version 300 es
precision mediump float; in vec2 v; in vec4 q; in float g; in float y; flat in int i; uniform sampler2D T[${N}]; out vec4 o;
void main(){ vec4 t;
${Array.from({ length: N }, (_, i) => `${i ? "else " : ""}if(i==${i}) t=texture(T[${i}],v);`).join("\n")}
if(y>0.){ vec3 h=t.rgb; float m=smoothstep(.42,.66,1.-max(h.g,h.b)/max(h.r,.004))*y;
float n=smoothstep(-.16,-.04,1.-h.r/max(h.g,.004))*smoothstep(.18,.32,1.-h.b/max(h.g,.004))*y;
t.rgb=mix(mix(h,vec3(h.g*.8+h.r*.04,h.r*.74+h.g*.2,h.r*.68+h.b*.2),m),vec3(h.g*.36,h.g*.74,h.g*.84),n); }
o=vec4(t.rgb*q.rgb*q.a, t.a*q.a*(1.-g)); }`;

const MIST_VS = `#version 300 es
layout(location=0) in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
/* La Bruma: capas de ruido que se cruzan, con luz desde arriba y resplandor donde hay fuego. */
const MIST_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform vec2 s, cam; uniform float z, t, mode; uniform vec3 hi, lo; uniform vec4 L[24]; uniform int nL;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5, r=0.; for(int i=0;i<4;i++){ r+=a*n(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return r; }
void main(){
  vec2 w=(vec2(v.x,1.-v.y)-.5)*s/z+cam; vec2 p=w*.0042*vec2(1.,1.5);
  float a=fb(p+vec2(t*.012,t*.004)); float b=fb(p*1.9+vec2(-t*.019,t*.008)+a*1.3); float d=fb(p*.45+vec2(t*.006,-t*.003)+b*.5);
  float m=smoothstep(.18,.86,a*.45+b*.40+d*.35);
  float r=fb(p*1.9+vec2(-t*.019,t*.008)+a*1.3+vec2(.0,.06))-b;
  vec3 c=mix(lo,hi,m)+hi*clamp(-r*1.9,-.16,.42)*m;
  if(mode>.001){ float al=smoothstep(.42,.95,m)*.75*mode; o=vec4(c*al,al); return; }
  for(int i=0;i<nL;i++){ vec2 e=(w-L[i].xy)*vec2(1.,1.35); float q=exp(-dot(e,e)/(L[i].z*L[i].z)); c+=vec3(1.,.52,.20)*q*L[i].w*(.35+.65*m); }
  vec2 vg=v-.5; c*=1.-dot(vg,vg)*.55; o=vec4(c,1.);
}`;

export class GL {
  g: WebGL2RenderingContext;
  cv: HTMLCanvasElement;
  W = 1;
  H = 1;
  /** Cero hasta la primera medida: un lienzo recuperado trae su tamaño viejo y aun así hay que medirlo. */
  dpr = 0;
  /** Tope de nitidez. Baja solo cuando el aparato no alcanza. */
  cap = 2;
  private data = new Float32Array(MAX * 4 * STRIDE);
  private n = 0;
  private prog: WebGLProgram;
  private mistP: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  private quadVao: WebGLVertexArrayObject;
  private uS: WebGLUniformLocation;
  private slots: (Tex | null)[] = new Array(N).fill(null) as null[];
  private used = 0;
  white: Tex;
  glow: Tex;
  soft: Tex;
  ring: Tex;
  /** Cámara: centro del mundo, aumento y desplazamiento en pantalla. */
  cx = 0;
  cy = 0;
  z = 1;
  ox = 0;
  oy = 0;
  draws = 0;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    const g = cv.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
    if (!g) throw new Error("sin webgl2");
    this.g = g;
    this.prog = this.link(VS, FS);
    this.mistP = this.link(MIST_VS, MIST_FS);
    g.useProgram(this.prog);
    g.uniform1iv(g.getUniformLocation(this.prog, "T"), Array.from({ length: N }, (_, i) => i));
    this.uS = g.getUniformLocation(this.prog, "s")!;
    this.vao = g.createVertexArray()!;
    g.bindVertexArray(this.vao);
    this.buf = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, this.buf);
    g.bufferData(g.ARRAY_BUFFER, this.data.byteLength, g.DYNAMIC_DRAW);
    const f = [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 3, 8]] as const;
    for (const [i, n, o] of f) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, n, g.FLOAT, false, STRIDE * 4, o * 4);
    }
    const ix = new Uint16Array(MAX * 6);
    for (let i = 0; i < MAX; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW);
    this.quadVao = g.createVertexArray()!;
    g.bindVertexArray(this.quadVao);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    this.white = this.make(4, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 4, 4);
    });
    this.glow = this.make(128, (c) => {
      const r = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, "rgba(255,255,255,1)");
      r.addColorStop(0.25, "rgba(255,255,255,.55)");
      r.addColorStop(0.6, "rgba(255,255,255,.13)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = r;
      c.fillRect(0, 0, 128, 128);
    });
    this.ring = this.make(256, (c) => {
      const r = c.createRadialGradient(128, 128, 88, 128, 128, 126);
      r.addColorStop(0, "rgba(255,255,255,0)");
      r.addColorStop(0.62, "rgba(255,255,255,.35)");
      r.addColorStop(0.8, "rgba(255,255,255,1)");
      r.addColorStop(0.9, "rgba(255,255,255,.4)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = r;
      c.fillRect(0, 0, 256, 256);
    });
    this.soft = this.make(64, (c) => {
      const r = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgba(255,255,255,1)");
      r.addColorStop(0.55, "rgba(255,255,255,.75)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = r;
      c.fillRect(0, 0, 64, 64);
    });
  }
  private link(vs: string, fs: string): WebGLProgram {
    const g = this.g;
    const p = g.createProgram()!;
    for (const [k, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) {
      const x = g.createShader(k)!;
      g.shaderSource(x, s);
      g.compileShader(x);
      if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x) ?? "sombreador");
      g.attachShader(p, x);
    }
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) ?? "programa");
    return p;
  }
  /** Textura pintada con canvas 2D. */
  make(size: number, fn: (c: CanvasRenderingContext2D) => void, h = size): Tex {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = h;
    fn(c.getContext("2d")!);
    const t = this.blank();
    this.upload(t, c);
    return t;
  }
  private kept = new Map<string, Tex>();
  /** Lo mismo que make, pero se pinta una sola vez por nombre y se rehace si el navegador perdió el lienzo. */
  keep(id: string, size: number, fn: (c: CanvasRenderingContext2D) => void): Tex {
    let t = this.kept.get(id);
    if (!t) this.kept.set(id, (t = this.make(size, fn)));
    return t;
  }
  private blank(): Tex {
    const g = this.g;
    const t = g.createTexture()!;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    return { t, w: 1, h: 1, ok: false };
  }
  private upload(t: Tex, src: TexImageSource & { width: number; height: number }, mip = true): void {
    const g = this.g;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, t.t);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
    if (mip) g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    t.w = src.width;
    t.h = src.height;
    t.ok = true;
  }
  repeat(t: Tex): void {
    const g = this.g;
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, t.t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.REPEAT);
  }
  private cache = new Map<string, { t: Tex; at: number }>();
  /** Pide una imagen; mientras llega se dibuja transparente. Se pide otra vez en cada cuadro: no hay que guardarla, porque se suelta si pasa rato sin usarse. */
  img(url: string): Tex {
    const at = performance.now();
    const had = this.cache.get(url);
    if (had) {
      had.at = at;
      return had.t;
    }
    const t = this.blank();
    const i = new Image();
    i.decoding = "async";
    i.onload = () => {
      void i.decode().catch(() => undefined).then(() => {
        this.upload(t, i);
        this.trim();
      });
    };
    i.src = url;
    this.cache.set(url, { t, at });
    return t;
  }
  /** Bytes de video que ocupan las imágenes, con sus reducciones. */
  weight(): number {
    let n = 0;
    for (const { t } of this.cache.values()) if (t.ok) n += (t.w * t.h * 16) / 3;
    return n;
  }
  /** Si ya no caben, suelta lo que lleva más rato sin dibujarse. La ciudad y el mapa van al final: a ellos siempre se vuelve. */
  private trim(): void {
    let n = this.weight();
    if (n <= ROOM) return;
    const now = performance.now();
    const home = (u: string): number => (/\/(ciudad|mapa)\//.test(u) ? 1 : 0);
    const old = [...this.cache].filter(([, o]) => o.t.ok && now - o.at > STALE).sort(([a, x], [b, y]) => home(a) - home(b) || x.at - y.at);
    for (const [u, { t }] of old) {
      if (n <= ROOM) break;
      n -= (t.w * t.h * 16) / 3;
      this.g.deleteTexture(t.t);
      this.cache.delete(u);
    }
  }

  resize(): boolean {
    const d = Math.min(this.cap, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.cv.clientWidth * d));
    const h = Math.max(1, Math.round(this.cv.clientHeight * d));
    if (w === this.cv.width && h === this.cv.height && d === this.dpr) return false;
    this.cv.width = w;
    this.cv.height = h;
    this.dpr = d;
    this.W = w / d;
    this.H = h / d;
    return true;
  }
  begin(r = 0.106, gg = 0.082, b = 0.125): void {
    const g = this.g;
    g.viewport(0, 0, this.cv.width, this.cv.height);
    g.clearColor(r, gg, b, 1);
    g.clear(g.COLOR_BUFFER_BIT);
    this.draws = 0;
    this.n = 0;
    this.used = 0;
    this.slots.fill(null);
    this.screen();
  }
  /** Coordenadas de pantalla (px CSS). */
  screen(): void {
    this.cx = this.cy = this.ox = this.oy = 0;
    this.z = 1;
  }
  /** Coordenadas de mundo con el centro en (x, y). */
  cam(x: number, y: number, z: number, ox = this.W / 2, oy = this.H / 2): void {
    this.cx = x;
    this.cy = y;
    this.z = z;
    this.ox = ox;
    this.oy = oy;
  }
  private slot(t: Tex): number {
    for (let i = 0; i < this.used; i++) if (this.slots[i] === t) return i;
    if (this.used >= N) this.flush();
    this.slots[this.used] = t;
    return this.used++;
  }
  /** Estampa centrada en (x, y) de w×h, con recorte uv, color, opacidad, brillo aditivo (0–1), giro y tinte del rival (0–1). */
  draw(t: Tex, x: number, y: number, w: number, h: number, u0 = 0, v0 = 0, u1 = 1, v1 = 1, a = 1, col?: Color | null, add = 0, rot = 0, skew = 0, dye = 0): void {
    if (!t.ok || a <= 0.003) return;
    if (this.n >= MAX) this.flush();
    const s = this.slot(t);
    const z = this.z;
    const X = (x - this.cx) * z + this.ox;
    const Y = (y - this.cy) * z + this.oy;
    const hw = (w * z) / 2;
    const hh = (h * z) / 2;
    if (X + Math.abs(hw) + Math.abs(hh) < 0 || X - Math.abs(hw) - Math.abs(hh) > this.W || Y + Math.abs(hw) + Math.abs(hh) < 0 || Y - Math.abs(hw) - Math.abs(hh) > this.H) return;
    const d = this.data;
    let o = this.n * 4 * STRIDE;
    const c = rot ? Math.cos(rot) : 1;
    const k = rot ? Math.sin(rot) : 0;
    const r = col ? col[0] : 1;
    const g = col ? col[1] : 1;
    const b = col ? col[2] : 1;
    for (let i = 0; i < 4; i++) {
      const sx = i & 1 ? hw : -hw;
      const sy = i & 2 ? hh : -hh;
      const px = sx + (i & 2 ? 0 : skew * z);
      d[o] = X + px * c - sy * k;
      d[o + 1] = Y + px * k + sy * c;
      d[o + 2] = i & 1 ? u1 : u0;
      d[o + 3] = i & 2 ? v1 : v0;
      d[o + 4] = r;
      d[o + 5] = g;
      d[o + 6] = b;
      d[o + 7] = a;
      d[o + 8] = s;
      d[o + 9] = add;
      d[o + 10] = dye;
      o += STRIDE;
    }
    this.n++;
  }
  /** Estampa con imagen completa y ancla abajo al centro. */
  stand(t: Tex, x: number, y: number, w: number, a = 1, col?: Color | null, add = 0): void {
    const h = (w * t.h) / t.w;
    this.draw(t, x, y - h / 2, w, h, 0, 0, 1, 1, a, col, add);
  }
  rect(x: number, y: number, w: number, h: number, col: Color, a = 1): void {
    this.draw(this.white, x + w / 2, y + h / 2, w, h, 0, 0, 1, 1, a, col);
  }
  line(x0: number, y0: number, x1: number, y1: number, w: number, col: Color, a = 1, add = 0): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    this.draw(this.white, (x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(dx, dy), w, 0.3, 0.3, 0.7, 0.7, a, col, add, Math.atan2(dy, dx));
  }
  flush(): void {
    const g = this.g;
    if (this.n) {
      g.useProgram(this.prog);
      g.uniform2f(this.uS, this.W, this.H);
      for (let i = 0; i < this.used; i++) {
        g.activeTexture(g.TEXTURE0 + i);
        g.bindTexture(g.TEXTURE_2D, this.slots[i]!.t);
      }
      for (let i = this.used; i < N; i++) {
        g.activeTexture(g.TEXTURE0 + i);
        g.bindTexture(g.TEXTURE_2D, this.white.t);
      }
      g.bindVertexArray(this.vao);
      g.bindBuffer(g.ARRAY_BUFFER, this.buf);
      g.bufferSubData(g.ARRAY_BUFFER, 0, this.data, 0, this.n * 4 * STRIDE);
      g.drawElements(g.TRIANGLES, this.n * 6, g.UNSIGNED_SHORT, 0);
      this.draws++;
    }
    this.n = 0;
    this.used = 0;
    this.slots.fill(null);
  }
  private uni = new Map<string, WebGLUniformLocation | null>();
  private u(n: string): WebGLUniformLocation | null {
    if (!this.uni.has(n)) this.uni.set(n, this.g.getUniformLocation(this.mistP, n));
    return this.uni.get(n)!;
  }
  private fogs: ({ f: WebGLFramebuffer; t: Tex } | null)[] = [null, null];
  /** Mar de Bruma a pantalla completa. over > 0 lo dibuja como velo encima de lo que ya hay.
   *  Se calcula en chico y se estira: la niebla es suave y así corre en cualquier teléfono. */
  mist(time: number, hi: Color, lo: Color, lights: readonly [number, number, number, number][] = [], over = 0, z = this.z): void {
    this.flush();
    const g = this.g;
    const w = Math.max(48, Math.ceil(this.W / 4));
    const h = Math.max(48, Math.ceil(this.H / 4));
    const n = over > 0 ? 1 : 0;
    let b = this.fogs[n];
    if (!b) b = this.fogs[n] = { f: g.createFramebuffer()!, t: this.blank() };
    g.activeTexture(g.TEXTURE0);
    if (b.t.w !== w || b.t.h !== h) {
      g.bindTexture(g.TEXTURE_2D, b.t.t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
      g.bindFramebuffer(g.FRAMEBUFFER, b.f);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, b.t.t, 0);
      b.t.w = w;
      b.t.h = h;
      b.t.ok = true;
    }
    g.bindTexture(g.TEXTURE_2D, this.white.t);
    g.bindFramebuffer(g.FRAMEBUFFER, b.f);
    g.viewport(0, 0, w, h);
    g.disable(g.BLEND);
    g.useProgram(this.mistP);
    g.uniform2f(this.u("s"), this.W, this.H);
    g.uniform2f(this.u("cam"), this.cx + (this.W / 2 - this.ox) / this.z, this.cy + (this.H / 2 - this.oy) / this.z);
    g.uniform1f(this.u("z"), z);
    g.uniform1f(this.u("t"), time);
    g.uniform1f(this.u("mode"), over);
    g.uniform3f(this.u("hi"), ...hi);
    g.uniform3f(this.u("lo"), ...lo);
    const k = Math.min(24, lights.length);
    if (k) g.uniform4fv(this.u("L"), new Float32Array(lights.slice(0, 24).flat()));
    g.uniform1i(this.u("nL"), k);
    g.bindVertexArray(this.quadVao);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.enable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, this.cv.width, this.cv.height);
    const { cx, cy, ox, oy } = this;
    const zz = this.z;
    this.screen();
    this.draw(b.t, this.W / 2, this.H / 2, this.W, this.H, 0, 1, 1, 0);
    this.flush();
    this.cam(cx, cy, zz, ox, oy);
  }

  /* ------------------------------------------------------------------ letras */
  private sheet: { c: CanvasRenderingContext2D; t: Tex; x: number; y: number; dirty: boolean } | null = null;
  private glyphs = new Map<string, { x: number; w: number; y: number; a: number }>();
  /** Letra con borde oscuro, guardada en una hoja común. bold usa la rotulada de los títulos. */
  private glyph(ch: string, big: boolean): { x: number; w: number; y: number; a: number } {
    const id = (big ? "*" : "") + ch;
    const had = this.glyphs.get(id);
    if (had) return had;
    const S = 1024;
    if (!this.sheet) {
      const cv = document.createElement("canvas");
      cv.width = cv.height = S;
      this.sheet = { c: cv.getContext("2d", { willReadFrequently: true })!, t: this.blank(), x: 0, y: 0, dirty: true };
    }
    const q = this.sheet;
    const c = q.c;
    c.font = big ? '600 44px "Grenze Gotisch Variable", serif' : '650 40px "Asap Variable", sans-serif';
    c.textBaseline = "alphabetic";
    const a = c.measureText(ch).width;
    const w = Math.ceil(a) + 14;
    if (q.x + w > S) {
      q.x = 0;
      q.y += 62;
    }
    if (q.y + 62 > S) {
      this.glyphs.clear();
      c.clearRect(0, 0, S, S);
      q.x = q.y = 0;
    }
    c.lineJoin = "round";
    c.lineWidth = 9;
    c.strokeStyle = "rgba(20,12,24,.92)";
    c.strokeText(ch, q.x + 7, q.y + 45);
    c.fillStyle = "#fff";
    c.fillText(ch, q.x + 7, q.y + 45);
    const o = { x: q.x, w, y: q.y, a };
    this.glyphs.set(id, o);
    q.x += w + 2;
    q.dirty = true;
    return o;
  }
  /** Texto dentro del lienzo, con el tamaño en unidades del mundo actual. (x, y) es la línea base. */
  text(s: string, x: number, y: number, size: number, col: Color = [1, 1, 1], a = 1, align = 0.5, big = false): void {
    const k = size / 40;
    const l = [...s].map((ch) => this.glyph(ch, big));
    const t = this.sheet?.t;
    if (!t) return;
    if (this.sheet!.dirty) {
      this.flush();
      this.upload(t, this.sheet!.c.canvas);
      this.sheet!.dirty = false;
    }
    let X = x - l.reduce((q, o) => q + o.a, 0) * k * align;
    for (const o of l) {
      this.draw(t, X + (o.a / 2) * k, y - 14 * k, o.w * k, 62 * k, o.x / 1024, o.y / 1024, (o.x + o.w) / 1024, (o.y + 62) / 1024, a, col);
      X += o.a * k;
    }
  }
  /** Las fuentes llegan tarde: hay que volver a pintar las letras ya guardadas. */
  fonts(): void {
    this.glyphs.clear();
    if (!this.sheet) return;
    this.sheet.c.clearRect(0, 0, 1024, 1024);
    this.sheet.x = this.sheet.y = 0;
  }
}
