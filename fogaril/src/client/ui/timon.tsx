/** El timón de Yesca, los cofres que devuelve la Marea y lo que se guarda para usar después. */
import { useEffect, useRef, useState } from "preact/hooks";
import { COIN_NAME } from "../../core/data.ts";
import { BOON_IDS, BOONS, CHEST, CHEST_AT_ONCE, CHEST_DRAWS, has, ITEM_IDS, ITEMS, live, TRUCE, VELA_IDS, WHEEL, type Prize, type Slot } from "../../core/premios.ts";
import { dayOf, nextDay, QUESTS } from "../../core/quests.ts";
import type { BoonId, City, Coin, ItemId } from "../../core/types.ts";
import { app } from "../app.ts";
import { ART, url } from "../art.ts";
import { snd } from "../audio/sound.ts";
import { Icon } from "./icons.tsx";
import { CoinPic, dur, full, ItemPic, Sheet, span, Sure, Tell } from "./kit.tsx";
import { hint, leads, nav } from "./nav.ts";

/** Yesca presenta el timón en este encargo. Antes no estorba. */
const FIRST = QUESTS.findIndex((q) => q.id === "timon");
export const wheelOpen = (c: City): boolean => c.quest >= FIRST || c.b.fortaleza >= 3;
/** Todavía no gira el de hoy. */
export function canSpin(): boolean {
  const c = app.city();
  return wheelOpen(c) && !(c.spin.got && c.spin.d === dayOf(app.now()));
}

/* ----------------------------------------------------------- cómo se llama cada cosa */

const PLURAL = /^(Vela|Llave|Tregua)/;
/** «Vela de una hora», «2 velas de 5 minutos». */
const many = (id: ItemId, n = 1): string => (n === 1 ? ITEMS[id].name : `${full(n)} ${PLURAL.test(ITEMS[id].name) ? ITEMS[id].name.toLowerCase().replace(/^\w+/, "$&s") : `de ${ITEMS[id].name.toLowerCase()}`}`);
const slotName = (s: Slot): string => (s.it ? many(s.it, s.n) : s.asc ? "Ascuas" : `Un recurso: lo que produces en ${s.hours} horas`);
const pay = (p: Prize): [Coin, number][] => Object.entries(p.bag ?? {}) as [Coin, number][];
export const prizeName = (p: Prize): string => (p.it ? many(p.it, p.n) : pay(p).map(([k, n]) => `${full(n)} de ${COIN_NAME[k].toLowerCase()}`).join(", ").replace(/ de ascuas/, " ascuas"));

function SlotPic({ s, z }: { s: Slot; z: number }) {
  return s.it ? <ItemPic id={s.it} s={z} /> : <CoinPic c={s.asc ? "asc" : "com"} s={z} />;
}
function PrizePic({ p, s }: { p: Prize; s: number }) {
  return p.it ? <ItemPic id={p.it} s={s} /> : <CoinPic c={pay(p)[0]?.[0] ?? "asc"} s={s} />;
}
/** Las probabilidades de verdad: salen de la misma tabla con que sortea el servidor. */
function Odds({ l }: { l: readonly Slot[] }) {
  return (
    <div class="datos">
      {[...l].sort((a, b) => b.w - a.w).map((s) => (
        <div key={slotName(s)}>
          <span class="fila"><SlotPic s={s} z={28} />{slotName(s)}</span>
          <b class="num">{s.w}%</b>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- el timón */

/** Dónde empieza y dónde acaba cada gajo, en grados desde arriba: miden lo que vale su probabilidad. */
const CUTS = WHEEL.reduce<{ a: number; b: number }[]>((l, s) => [...l, { a: l.at(-1)?.b ?? 0, b: (l.at(-1)?.b ?? 0) + s.w * 3.6 }], []);
const TONE = ["#23655c", "#4a3a56", "#8f1c35", "#5b3f22", "#2f5a6b", "#7a2440", "#2b6a52", "#a5711b"];
const at = (r: number, deg: number): string => `${(200 + r * Math.sin((deg * Math.PI) / 180)).toFixed(1)} ${(200 - r * Math.cos((deg * Math.PI) / 180)).toFixed(1)}`;
const wedge = ({ a, b }: { a: number; b: number }): string => `M200 200L${at(140, a)}A140 140 0 0 1 ${at(140, b)}Z`;
/** El gajo que queda bajo la uña con el timón girado `deg` grados. */
const under = (deg: number): number => {
  const x = (((-deg % 360) + 360) % 360);
  return Math.max(0, CUTS.findIndex((c) => x >= c.a && x < c.b));
};
const SPIN_MS = 5600;

function Wheel({ rest, run, done }: { rest: number | null; run: number | null; done: () => void }) {
  const disc = useRef<HTMLDivElement>(null);
  const claw = useRef<HTMLDivElement>(null);
  const deg = useRef(rest === null ? 0 : -(CUTS[rest]!.a + CUTS[rest]!.b) / 2);
  const put = (x: number, flick: number): void => {
    if (disc.current) disc.current.style.transform = `rotate(${x.toFixed(2)}deg)`;
    if (claw.current) claw.current.style.transform = `rotate(${(-flick * 17).toFixed(1)}deg)`;
  };
  useEffect(() => put(deg.current, 0), []);
  useEffect(() => {
    if (run === null) return;
    const { a, b } = CUTS[run]!;
    const from = deg.current;
    // se detiene en cualquier punto del gajo que tocó, nunca sobre la raya
    const want = -(a + (b - a) * (0.18 + Math.random() * 0.64));
    const to = from + 1800 + ((((want - from) % 360) + 360) % 360);
    const ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : SPIN_MS;
    const t0 = performance.now();
    let id = 0;
    let slice = under(from);
    let flick = 0;
    const step = (now: number): void => {
      const k = Math.min(1, (now - t0) / ms);
      const push = Math.min(1, k / 0.12);
      deg.current = from + (to - from) * (1 - (1 - k) ** 3.1) * push * push * (3 - 2 * push);
      const s = under(deg.current);
      flick *= 0.82;
      if (s !== slice) {
        slice = s;
        flick = 1;
        snd.play("tic", 0.5 + 0.5 * k);
      }
      put(deg.current, k < 1 ? flick : 0);
      if (k < 1) id = requestAnimationFrame(step);
      else done();
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [run]);
  const rim = ART.anexos.includes("timon");
  return (
    <div class="rueda" role="img" aria-label="El timón, con ocho premios. Cada gajo mide lo que vale su probabilidad.">
      <div class="gira" ref={disc}>
        <svg viewBox="0 0 400 400" aria-hidden="true">
          <defs>
            <radialGradient id="rueda-luz" gradientUnits="userSpaceOnUse" cx="200" cy="200" r="140">
              <stop offset=".2" stop-color="#000" stop-opacity=".5" />
              <stop offset=".45" stop-color="#fff" stop-opacity=".1" />
              <stop offset=".82" stop-color="#fff" stop-opacity=".02" />
              <stop offset="1" stop-color="#000" stop-opacity=".55" />
            </radialGradient>
          </defs>
          {CUTS.map((c, i) => <path key={i} d={wedge(c)} fill={TONE[i]} />)}
          <circle cx="200" cy="200" r="140" fill="url(#rueda-luz)" />
          {CUTS.map((c, i) => <path key={i} d={`M${at(30, c.a)}L${at(140, c.a)}`} stroke="#e0b25a" stroke-width="3.200" />)}
          {rim ? null : <><circle cx="200" cy="200" r="150" fill="none" stroke="#6b4326" stroke-width="24" /><circle cx="200" cy="200" r="28" fill="#c89443" /></>}
        </svg>
        {CUTS.map((c, i) => (
          <span key={i} class={`premio ${WHEEL[i]!.w < 9 ? "fino" : ""}`} style={{ transform: `rotate(${(c.a + c.b) / 2}deg)` }}><SlotPic s={WHEEL[i]!} z={46} /></span>
        ))}
        {rim ? <img class="aro" src={url("anexos/timon")} alt="" /> : null}
      </div>
      <div class="una" ref={claw}>{ART.anexos.includes("una") ? <img src={url("anexos/una")} alt="" /> : <svg viewBox="0 0 40 60"><path d="M20 58 6 8h28Z" fill="#e2a32a" stroke="#1b1520" stroke-width="3" /></svg>}</div>
    </div>
  );
}
function Helm() {
  const c = app.city();
  const now = app.now();
  const [run, setRun] = useState<number | null>(null);
  const [busy, set] = useState(false);
  const [got, setGot] = useState<Prize | null>(null);
  const today = c.spin.d === dayOf(now) ? c.spin.got : null;
  const show = busy ? null : got ?? today;
  const card = useRef<HTMLDivElement>(null);
  const h = hint();
  // si se cierra la hoja a media vuelta, el premio ya es suyo: solo falta ponerse al día
  useEffect(() => () => app.wake(), []);
  const go = async (): Promise<void> => {
    set(true);
    setGot(null);
    const r = await app.op("spin");
    if (!r.spin) return set(false);
    setGot(r.spin.got);
    setRun(r.spin.i);
  };
  const done = (): void => {
    set(false);
    snd.play("moneda");
    app.wake();
    // en pantallas chicas el premio queda debajo del timón: que se vea solo
    requestAnimationFrame(() => card.current?.scrollIntoView({ block: "end", behavior: "smooth" }));
  };
  return {
    body: (
      <>
        <Wheel rest={today ? c.spin.i : null} run={run} done={done} />
        {show ? <div ref={card}><Won p={show} /></div> : <p class="nota centro">{busy ? "A ver qué rumbo encuentra…" : "Era el timón del barco de Yesca. Sigue buscando el rumbo, y una vez al día lo encuentra."}</p>}
        <div class="bloque">
          <h3>Qué puede salir</h3>
          <Odds l={WHEEL} />
          <p class="nota chica bloque">Cada gajo mide lo que vale su probabilidad. El sorteo lo hace el servidor, y las vueltas no se venden.</p>
        </div>
      </>
    ),
    foot: (
      <button type="button" class={`btn rojo ancho ${leads(h) && h!.btn === "timon" && !busy && !show ? "guia" : ""}`} disabled={busy || !!show} onClick={() => void go()}>
        <Icon n="timon" s={22} />
        {busy ? "Girando…" : show ? `Vuelve a girar en ${dur(nextDay(now) - now)}` : "Girar"}
      </button>
    ),
  };
}
/** Lo que salió hoy y qué se puede hacer con eso. */
function Won({ p }: { p: Prize }) {
  const c = app.city();
  const boon = p.it && BOON_IDS.includes(p.it as BoonId) ? (p.it as BoonId) : p.it === "tregua" ? p.it : null;
  return (
    <div class="gano">
      <PrizePic p={p} s={64} />
      <div class="crece">
        <small>Hoy te salió</small>
        <b>{prizeName(p)}</b>
        <span class="nota chica">{boon ? ITEMS[boon].desc : p.it === "llave" ? "Abre un cofre hundido con ella." : p.it ? "Enciéndela junto a lo que esté en marcha." : "Ya está en tu bolsa."}</span>
        {boon && has(c, boon) ? <Use id={boon} /> : p.it === "llave" && has(c, "llave") ? <button type="button" class="btn claro chico" onClick={() => nav.open({ k: "timon", tab: 1 })}>Abrir un cofre</button> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------ los cofres */

/** Junta lo repetido: treinta premios sueltos no se leen. */
function sum(l: readonly Prize[]): Prize[] {
  const it = new Map<ItemId, number>();
  const bag = new Map<Coin, number>();
  for (const p of l) {
    if (p.it) it.set(p.it, (it.get(p.it) ?? 0) + (p.n ?? 1));
    for (const [k, n] of pay(p)) bag.set(k, (bag.get(k) ?? 0) + n);
  }
  return [...ITEM_IDS.filter((x) => it.has(x)).reverse().map((x) => ({ it: x, n: it.get(x)! })), ...[...bag].map(([k, n]) => ({ bag: { [k]: n } }))];
}
const KEYS: [string, string][] = [
  ["Cobra los tres encargos del día", "1"], ["Resiste cada quinta Marea", "1"], ["Pégale a Nácar", "1, o 2 si se hunde"], ["Gira el timón", `${WHEEL.find((s) => s.it === "llave")!.w}% cada día`],
];
function Chest() {
  const c = app.city();
  const keys = has(c, "llave");
  const [busy, set] = useState(false);
  const [got, setGot] = useState<Prize[] | null>(null);
  // si se pierde la respuesta, se vuelve a pedir el mismo cofre: el servidor no gasta otra llave
  const ask = useRef("");
  const h = hint();
  const go = async (n: number): Promise<void> => {
    set(true);
    setGot(null);
    ask.current ||= Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    const [r] = await Promise.all([app.op("chest", { i: ask.current, n }), new Promise((f) => setTimeout(f, 650))]);
    if (!app.down) ask.current = "";
    set(false);
    if (!r.got) return;
    snd.play("cofre");
    setGot(sum(r.got));
    app.wake();
  };
  const pic = ART.anexos.includes("cofre");
  const lot = Math.min(CHEST_AT_ONCE, keys);
  return {
    body: (
      <>
        <div class={`cofre ${busy ? "tiembla" : ""} ${got ? "abierto" : ""}`}>
          {pic ? <><img class="tapado" src={url("anexos/cofre")} alt="Un cofre hundido, cerrado" /><img class="destapado" src={url("anexos/cofre_abierto")} alt="" /></> : <Icon n="cofre" s={120} />}
        </div>
        {got ? (
          <div class="premios" aria-live="polite">
            {got.map((p, i) => (
              <div key={prizeName(p)} class="carta" style={{ animationDelay: `${0.12 + i * 0.09}s` }}>
                <PrizePic p={p} s={48} />
                <b>{prizeName(p)}</b>
              </div>
            ))}
          </div>
        ) : (
          <p class="nota centro">La Bruma devuelve cofres de los barcos que se tragó. Cada llave abre uno, y adentro hay {CHEST_DRAWS === 3 ? "tres" : CHEST_DRAWS} cosas.</p>
        )}
        <div class="bloque">
          <h3>Cada una de las tres puede ser</h3>
          <Odds l={CHEST} />
          <p class="nota chica bloque">Un cofre nunca trae tropa ni nada que pegue más fuerte: solo tiempo y recursos. El sorteo lo hace el servidor.</p>
        </div>
        <div class="bloque">
          <h3>De dónde salen las llaves</h3>
          <div class="datos">{KEYS.map(([t, n]) => <div key={t}><span class="nota">{t}</span><b class="num">{n}</b></div>)}</div>
        </div>
      </>
    ),
    foot: keys ? (
      <div class="botones">
        {lot > 1 ? <button type="button" class="btn claro" disabled={busy} onClick={() => void go(lot)}>Abrir {lot}</button> : null}
        <button type="button" class={`btn rojo ${leads(h) && h!.btn === "cofre" && !busy ? "guia" : ""}`} disabled={busy} onClick={() => void go(1)}>
          <ItemPic id="llave" s={24} />
          {busy ? "Abriendo…" : got ? "Abrir otro" : "Abrir uno"}
        </button>
      </div>
    ) : busy ? undefined : (
      <Tell n="llave">No te quedan llaves. La próxima sale de los tres encargos de hoy.</Tell>
    ),
  };
}

/* ---------------------------------------------------------------------- lo guardado */

const ASK: Record<BoonId | "tregua", string> = { cosecha: "¿Empezar ya?", viento: "¿Que sople ya?", filo: "¿Afilar ya?", temple: "¿Templar ya?", tregua: "¿Pedirla ya?" };
function Use({ id }: { id: BoonId | "tregua" }) {
  return (
    <Sure c="chico" ask={ASK[id]} go={() => {
      if (!app.do({ t: "use", id })) return;
      snd.play("listo");
      app.toast(id === "tregua" ? `Tregua por ${span(app.city().shield - app.now())}.` : `${ITEMS[id].name} por ${span(app.city().boon[id]! - app.now())}.`, "gold");
    }}>Usar</Sure>
  );
}
/** Lo que más tarda en acabar entre lo que está en marcha. */
function busiest(c: City): (() => void) | null {
  const b = [...c.builds].sort((x, y) => y.t1 - x.t1)[0];
  if (b) return () => nav.building(b.b, { tab: 1 });
  return c.study ? () => nav.building("academia", { tab: 0 }) : c.train.length ? () => nav.building("cuartel", { tab: 0 }) : c.heal ? () => nav.building("enfermeria", { tab: 0 }) : null;
}
function Kept() {
  const c = app.city();
  const now = app.now();
  const on = BOON_IDS.filter((b) => live(c, b));
  const calm = c.shield > now;
  const own = [...BOON_IDS, "tregua" as const].filter((id) => has(c, id));
  const velas = VELA_IDS.filter((v) => has(c, v));
  const keys = has(c, "llave");
  const go = busiest(c);
  return {
    body: (
      <>
        {on.length || calm ? (
          <div class="lista">
            <h3 class="titulo">Encendido</h3>
            {on.map((b) => <div key={b} class="renglon"><ItemPic id={b} s={36} /><span class="crece"><b>{ITEMS[b].name}</b><small class="linea">{ITEMS[b].desc}</small></span><b class="num">{dur(c.boon[b]! - now)}</b></div>)}
            {calm ? <div class="renglon"><ItemPic id="tregua" s={36} /><span class="crece"><b>Tregua</b><small class="linea">Nadie puede atacar tu ciudad. Se acaba antes si atacas a otra persona.</small></span><b class="num">{dur(c.shield - now)}</b></div> : null}
          </div>
        ) : null}
        {own.length ? (
          <div class="lista bloque">
            <h3 class="titulo">Para usar cuando quieras</h3>
            {own.map((id) => (
              <div key={id} class="renglon">
                <ItemPic id={id} s={40} />
                <span class="crece"><b>{ITEMS[id].name}{has(c, id) > 1 ? <span class="nota num"> ×{full(has(c, id))}</span> : null}</b><small class="linea">{ITEMS[id].desc}</small></span>
                <Use id={id} />
              </div>
            ))}
          </div>
        ) : null}
        {velas.length ? (
          <div class="bloque">
            <h3>Velas</h3>
            <div class="premios quietos">{velas.map((v) => <div key={v} class="carta"><ItemPic id={v} s={44} /><b>{many(v, has(c, v))}</b></div>)}</div>
            <p class="nota chica bloque">Se encienden junto a una obra, un estudio, una tanda o la Enfermería, y le quitan ese tiempo a la espera.</p>
            {go ? <button type="button" class="btn claro ancho bloque" onClick={go}><Icon n="vela" s={20} />Ir a lo que está en marcha</button> : null}
          </div>
        ) : null}
        {keys ? <button type="button" class="renglon bloque" onClick={() => nav.open({ k: "timon", tab: 1 })}><ItemPic id="llave" s={40} /><span class="crece"><b>{many("llave", keys)}</b><small class="linea">Cada una abre un cofre hundido.</small></span><Icon n="der" s={18} /></button> : null}
        {on.length || calm || own.length || velas.length || keys ? null : <p class="vacio">Todavía no guardas nada. El timón da algo todos los días.</p>}
      </>
    ),
    foot: undefined,
  };
}

export function Timon({ tab = 0 }: { tab?: number | undefined }) {
  const c = app.city();
  const T = [Helm, Chest, Kept][tab] ?? Helm;
  return <Page key={tab} T={T} tab={tab} keys={has(c, "llave")} />;
}
/** Vive aparte para que cada pestaña tenga su propia memoria: cambiar de una a otra no mezcla sus estados. */
function Page({ T, tab, keys }: { T: typeof Helm | typeof Chest | typeof Kept; tab: number; keys: number }) {
  const v = T();
  return (
    <Sheet title="Timón y cofres" tabs={["Timón", ["Cofres", keys], "Guardado"]} tab={tab} onTab={(i) => nav.open({ k: "timon", tab: i })} foot={v.foot}>
      {v.body}
    </Sheet>
  );
}
export const BOON_TIME = (id: BoonId | "tregua"): string => span(id === "tregua" ? TRUCE : BOONS[id].hours * 3_600_000);
