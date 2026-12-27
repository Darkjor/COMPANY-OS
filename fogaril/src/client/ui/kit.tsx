/** Piezas sueltas de la interfaz: números, tiempos, costos, barras, hojas y deslizadores. */
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { coinsOf } from "../../core/city.ts";
import { COIN_NAME, ROLE_NAME, rushCost, UNITS, type Role } from "../../core/data.ts";
import { ITEM_IDS, ITEMS, VELA_IDS, VELAS } from "../../core/premios.ts";
import type { Army, Bag, Coin, Cost, ItemId, Items, JobRef, UnitId, VelaId } from "../../core/types.ts";
import { app } from "../app.ts";
import { ART, coinArt, portrait, sheetOf, url } from "../art.ts";
import { snd } from "../audio/sound.ts";
import { roomy, stage } from "../stage.ts";
import { Icon, type IconName } from "./icons.tsx";
import { nav } from "./nav.ts";

const MX = new Intl.NumberFormat("es-MX");
export const full = (n: number): string => MX.format(Math.floor(n));
/** Número corto para espacios chicos. */
export function fmt(n: number): string {
  const x = Math.floor(n);
  if (x < 10_000) return MX.format(x);
  if (x < 1_000_000) return `${x < 100_000 ? Math.floor(x / 100) / 10 : Math.floor(x / 1000)}\u00a0k`;
  return `${x < 100_000_000 ? Math.floor(x / 100_000) / 10 : Math.floor(x / 1_000_000)}\u00a0M`;
}
/** Lo que falta, corto: 45 s, 3:05, 2 h 05 m, 1 d 4 h. */
export function dur(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s} s`;
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${String(m).padStart(2, "0")} m`;
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
/** Duración para leer dentro de una frase. */
export const span = (ms: number): string => {
  const x = dur(ms);
  return x.includes(":") ? `${x} min` : x;
};
export function ago(t: number): string {
  const s = Math.max(0, (app.now() - t) / 1000);
  if (s < 60) return "ahora";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86_400) return `hace ${Math.floor(s / 3600)} h`;
  return `hace ${Math.floor(s / 86_400)} d`;
}
/** Distancia en el mapa. */
export const cells = (n: number): string => `${full(n)} ${n === 1 ? "celda" : "celdas"}`;
export const pct = (x: number, d = 0): string => `${(x * 100).toFixed(d)}%`;
export const ROLE_ICON: Record<Role, IconName> = { carga: "carga", linea: "espada", tiro: "arco", monta: "monta", apoyo: "marea", mole: "mole", aire: "aire", jefe: "jefe" };

export function CoinPic({ c, s = 24 }: { c: Coin; s?: number }) {
  return ART.ico.includes(c) ? <img src={coinArt(c)} width={s} height={s} alt="" /> : <Icon n={c} s={s} c={`co-${c}`} />;
}
const ITEM_ICON: Record<ItemId, IconName> = { v5: "vela", v15: "vela", v60: "vela", v180: "vela", v480: "vela", cosecha: "com", viento: "viento", filo: "espada", temple: "escudo", tregua: "bandera", llave: "llave" };
export const itemIcon = (id: ItemId): IconName => ITEM_ICON[id];
/** Algo que se guarda: su pintura, o su silueta mientras no la tenga. */
export function ItemPic({ id, s = 24 }: { id: ItemId; s?: number }) {
  return ART.ico.includes(id) ? <img src={url(`ico/${id}`)} width={s} height={s} alt="" /> : <Icon n={ITEM_ICON[id]} s={s} c={`co-${id}`} />;
}
/** Llaves, velas y mejoras que se ganan. */
export function Things({ it, s = 24 }: { it: Items; s?: number }) {
  return (
    <span class="costos">
      {ITEM_IDS.filter((id) => it[id]).map((id) => (
        <span key={id} class="costo num" title={ITEMS[id].name}>
          <ItemPic id={id} s={s} />
          {full(it[id]!)} {ITEMS[id].name.toLowerCase()}
        </span>
      ))}
    </span>
  );
}
export function Costs({ c, have }: { c: Cost; have?: Bag }) {
  const l = coinsOf(c);
  if (!l.length) return <span class="costo">Gratis</span>;
  return (
    <span class="costos">
      {l.map(([k, n]) => (
        <span key={k} class={`costo num ${have && have[k] < n ? "falta" : ""}`} title={COIN_NAME[k]}>
          <CoinPic c={k} />
          <span class="oculto">{COIN_NAME[k]}</span>
          {fmt(n)}
        </span>
      ))}
    </span>
  );
}
export function Bar({ v, text, c = "" }: { v: number; text?: string; c?: string }) {
  return (
    <div class={`barra ${c}`}>
      <i style={{ width: pct(Math.max(0, Math.min(1, v)), 1) }} />
      {text ? <span class="num">{text}</span> : null}
    </div>
  );
}
export const bg = (src: string): { backgroundImage: string } => ({ backgroundImage: `url(${src})` });
/** Dragona de cuerpo entero sobre el resplandor de su lumbre. */
export const tall = (v: string): { backgroundImage: string } => ({ backgroundImage: `url(${url(`dra/${v}_alta`)}), radial-gradient(circle at 56% 62%, ${v.startsWith("tormenta") ? "#24406b" : v.startsWith("nacar") ? "#1d5a55" : "#74301c"}, #120d16 70%)` });
/** Retrato de una unidad; si aún no hay pintura, su figura del campo, y si tampoco, la silueta de su papel. */
export function Face({ u, children, c = "", onClick, on, label }: { u: UnitId; children?: ComponentChildren; c?: string; onClick?: () => void; on?: boolean; label?: string }) {
  const have = ART.ret.includes(u);
  const p = {
    class: `${c} ${on ? "on" : ""}`,
    style: have ? bg(portrait(u)) : undefined,
    children: [have ? null : ART.uni[sheetOf(u)] ? <i key="i" class="figura" style={bg(url(`uni/${sheetOf(u)}`))} /> : <Icon key="i" n={ROLE_ICON[UNITS[u].role]} s={46} c="silueta" />, children],
  };
  return onClick ? <button type="button" aria-label={label} aria-pressed={on} onClick={onClick} {...p} /> : <div {...p} title={label} />;
}
/** Un ejército en cuadritos. dead: caídos de cada tipo. */
export function Squad({ a, dead, hurt }: { a: Army; dead?: Army | undefined; hurt?: Army | undefined }) {
  const l = (Object.keys(a) as UnitId[]).filter((u) => (a[u] ?? 0) > 0);
  if (!l.length) return <p class="nota">Nadie.</p>;
  return (
    <div class="bajas">
      {l.map((u) => (
        <Face key={u} u={u} c="baja" label={`${UNITS[u].name}: ${full(a[u]!)}`}>
          <span class="num">
            {fmt(a[u]!)}
            {dead?.[u] ? <em>−{fmt(dead[u]!)}</em> : null}
            {hurt?.[u] ? <em class="cura">+{fmt(hurt[u]!)}</em> : null}
          </span>
        </Face>
      ))}
    </div>
  );
}
export const roleOf = (u: UnitId): string => ROLE_NAME[UNITS[u].role];

/** Hoja: panel que sube desde abajo en el teléfono y vive a la derecha en pantallas anchas. */
export function Sheet(p: { title: string; lvl?: string | undefined; art?: string | undefined; tabs?: (string | [string, number])[] | undefined; tab?: number; onTab?: (i: number) => void; foot?: ComponentChildren; short?: boolean; /** Lo que está elegido en la lista: al cambiar, se trae a la vista. */ show?: string | undefined; children?: ComponentChildren }) {
  const el = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const n = el.current!;
    const fit = (): void => {
      const w = innerWidth;
      const r = n.getBoundingClientRect();
      if (roomy()) stage.setPad([100, w - r.left + 16, 90, 0], [0, 0]);
      else if (innerHeight <= 480) stage.setPad([60, w - r.left, 0, 0], [w - r.left, 0]);
      else stage.setPad([76, 0, r.height, 0], [0, r.height - 20]);
    };
    fit();
    const o = new ResizeObserver(fit);
    o.observe(n);
    addEventListener("resize", fit);
    return () => {
      o.disconnect();
      removeEventListener("resize", fit);
    };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (e.key === "Escape") nav.back();
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);
  // al cambiar de panel, arriba otra vez
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => void body.current?.scrollTo(0, 0), [p.title, p.tab]);
  useEffect(() => {
    const b = body.current;
    const x = p.show ? b?.querySelector(".elegido") : null;
    if (!b || !x) return;
    const [r, y] = [b.getBoundingClientRect(), x.getBoundingClientRect()];
    if (y.top < r.top || y.bottom > r.bottom) b.scrollTo(0, b.scrollTop + y.top - r.top - 70);
  }, [p.show, p.tab]);
  return (
    <section ref={el} class={`hoja ${p.short ? "corta" : ""}`} role="dialog" aria-label={p.title}>
      <header class={`cabeza ${p.art ? "con" : ""}`}>
        {p.art ? <img class="dibujo" src={p.art} alt="" /> : null}
        {nav.deep ? (
          <button type="button" class="redondo cierra" aria-label="Regresar" onClick={() => nav.back()}>
            <Icon n="izq" />
          </button>
        ) : null}
        <h2>
          {p.title}
          {p.lvl ? <span class="nv">{p.lvl}</span> : null}
        </h2>
        <button type="button" class="redondo cierra" aria-label="Cerrar" onClick={() => nav.close()}>
          <Icon n="no" s={20} />
        </button>
      </header>
      {p.tabs ? (
        <div class="tabs" role="tablist">
          {p.tabs.map((t, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === p.tab} class={i === p.tab ? "on" : ""} onClick={() => p.onTab?.(i)}>
              {typeof t === "string" ? t : t[0]}
              {typeof t !== "string" && t[1] ? <span class="aviso num">{t[1]}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div class="cuerpo" ref={body}>
        {p.children}
      </div>
      {p.foot ? <footer class="pie">{p.foot}</footer> : null}
    </section>
  );
}

export function Slide({ v, max, set, label }: { v: number; max: number; set: (n: number) => void; label: string }) {
  const put = (n: number): void => set(Math.max(0, Math.min(max, Math.floor(n) || 0)));
  return (
    <div class="desliza">
      <button type="button" class="mm" aria-label={`Quitar uno: ${label}`} onClick={() => put(v - 1)}>
        <Icon n="resta" s={18} />
      </button>
      <input type="range" min={0} max={Math.max(1, max)} value={v} disabled={!max} aria-label={label} style={{ "--p": pct(max ? v / max : 0, 1) }} onInput={(e) => put(Number(e.currentTarget.value))} />
      <button type="button" class="mm" aria-label={`Agregar uno: ${label}`} onClick={() => put(v + 1)}>
        <Icon n="suma" s={18} />
      </button>
      <input type="text" inputMode="numeric" value={v} aria-label={`Cantidad: ${label}`} onFocus={(e) => e.currentTarget.select()} onInput={(e) => put(Number(e.currentTarget.value.replace(/\D/g, "")))} />
    </div>
  );
}
export function Switch({ on, set, children, off }: { on: boolean; set: (v: boolean) => void; children: ComponentChildren; off?: boolean | undefined }) {
  return (
    <button type="button" class="interruptor" role="switch" aria-checked={on} disabled={off} onClick={() => set(!on)}>
      <span class="crece">{children}</span>
      <span class="riel" />
    </button>
  );
}
export function Tell({ n, c = "", children }: { n: IconName; c?: string; children: ComponentChildren }) {
  return (
    <div class={`aviso-linea ${c}`}>
      <Icon n={n} s={20} />
      <div class="crece">{children}</div>
    </div>
  );
}
export function Rows({ l }: { l: ([string, ComponentChildren] | null | false)[] }) {
  return (
    <div class="datos">
      {l.map((x) =>
        x ? (
          <div key={x[0]}>
            <span class="nota">{x[0]}</span>
            <b class="num">{x[1]}</b>
          </div>
        ) : null,
      )}
    </div>
  );
}
/** Antes → después. */
export function Next({ a, b }: { a: string; b: string | null }) {
  return b === null || a === b ? (
    <span>{a}</span>
  ) : (
    <span>
      <span class="antes">{a}</span>
      <Icon n="der" s={13} c="flecha" />
      <span class="mejor">{b}</span>
    </span>
  );
}
/** Botón para terminar en el acto: gratis si falta casi nada, si no con ascuas. */
export function Rush({ ms, go, hot }: { ms: number; go: () => void; hot?: boolean }) {
  const n = rushCost(ms);
  const have = app.s?.city.bag.asc ?? 0;
  return (
    <button type="button" class={`btn oro ${hot ? "guia" : ""}`} disabled={have < n} onClick={go}>
      {n ? (
        <>
          Terminar ya
          <span class="costo num">
            <CoinPic c="asc" s={20} />
            {full(n)}
          </span>
        </>
      ) : (
        "Terminar gratis"
      )}
    </button>
  );
}
/** «15 min», «3 h». */
export const velaTime = (v: VelaId): string => (VELAS[v] < 3_600_000 ? `${VELAS[v] / 60_000} min` : `${VELAS[v] / 3_600_000} h`);
function Vela({ v, n, ms, go, hot }: { v: VelaId; n: number; ms: number; go: () => void; hot: boolean }) {
  // si le sobra más de la mitad, pregunta antes de gastarla
  const much = VELAS[v] > ms * 2 && VELAS[v] > 600_000;
  const [sure, set] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => set(false), 3500);
    return () => clearTimeout(t);
  }, [sure]);
  return (
    <button type="button" class={`vela ${sure ? "sobra" : ""} ${hot ? "guia" : ""}`} aria-label={`${ITEMS[v].name}: tienes ${n}`} onClick={() => (much && !sure ? set(true) : (set(false), go()))}>
      <ItemPic id={v} s={26} />
      <b class="num">{sure ? "¿Gastarla?" : velaTime(v)}</b>
      {sure ? null : <small class="num">×{full(n)}</small>}
    </button>
  );
}
/** Las velas que tienes, junto a lo que está en marcha: cada toque enciende una. */
export function Velas({ ms, job, hot = false }: { ms: number; job: JobRef; hot?: boolean }) {
  const c = app.city();
  const l = VELA_IDS.filter((v) => c.it[v]);
  if (!l.length || ms < 60_000) return null;
  // la guía señala la que mejor le queda
  const best = [...l].reverse().find((v) => VELAS[v] <= ms) ?? l[0];
  return (
    <div class="velas" role="group" aria-label="Encender una vela">
      {l.map((v) => <Vela key={v} v={v} n={c.it[v]!} ms={ms} hot={hot && v === best} go={() => void (app.do({ t: "burn", v, x: 1, ...job }) && snd.play("vela"))} />)}
    </div>
  );
}
/** Botón que pide un segundo toque antes de hacer algo que no se deshace. */
export function Sure({ children, ask, go, c = "" }: { children: ComponentChildren; ask: string; go: () => void; c?: string }) {
  const [on, set] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => set(false), 3500);
    return () => clearTimeout(t);
  }, [on]);
  return (
    <button type="button" class={`btn ${on ? "rojo" : "claro"} ${c}`} onClick={() => (on ? (set(false), go()) : set(true))}>
      {on ? ask : children}
    </button>
  );
}
/** Hexágono de puntas arriba con la esquina de escama, para el escudo y el botón central. */
export function HexBase({ hot, tone = "vino" }: { hot?: boolean; tone?: "vino" | "oro" | "gris" | "verde" }) {
  const c = { vino: ["#cf3350", "#8a142c"], oro: ["#f5c04f", "#cf8412"], gris: ["#5b4a67", "#2c2334"], verde: ["#3ca89a", "#1c6158"] }[tone];
  const id = `hx-${tone}`;
  return (
    <svg class="base" viewBox="0 0 100 108" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color={c[0]} />
          <stop offset="1" stop-color={c[1]} />
        </linearGradient>
      </defs>
      <path d="M50 3 93 27a6 6 0 0 1 3 5.200v44a6 6 0 0 1-3 5.200L53 104a6 6 0 0 1-6 0L7 81.400a6 6 0 0 1-3-5.200v-44A6 6 0 0 1 7 27Z" fill="#1b1520" />
      <path d="M50 8 89 29.800a5 5 0 0 1 2.500 4.300v40a5 5 0 0 1-2.500 4.300L52.500 99a5 5 0 0 1-5 0L11 78.400a5 5 0 0 1-2.500-4.300v-40a5 5 0 0 1 2.500-4.300Z" fill={`url(#${id})`} stroke={hot ? "#ffd06a" : "rgb(255 255 255 / .28)"} stroke-width={hot ? 4 : 1.600} />
    </svg>
  );
}
