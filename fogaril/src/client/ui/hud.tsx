/** El tablero: dragona y recursos arriba, encargo y colas en medio, y la barra de abajo. */
import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { buildBlock, capOf, rate } from "../../core/city.ts";
import { BOON_IDS, ITEMS, live } from "../../core/premios.ts";
import { BUILDING_IDS, BUILDINGS, buildCost, canPay, COIN_NAME, COINS, crewsAt, dragonNeed, MAX_LEVEL, RES } from "../../core/data.ts";
import { questAt, goalText, DAILY, dailyDone } from "../../core/quests.ts";
import type { BuildingId, Res } from "../../core/types.ts";
import { app } from "../app.ts";
import { ART, dragonArt, url, yescaPic } from "../art.ts";
import { snd } from "../audio/sound.ts";
import { roomy } from "../stage.ts";
import { Icon, type IconName } from "./icons.tsx";
import { bg, CoinPic, Costs, dur, fmt, full, HexBase, itemIcon, Things } from "./kit.tsx";
import { newPages } from "./libro.tsx";
import { city, follow, hint, leads, map, nav, nextBuild, type Hint } from "./nav.ts";
import { canSpin, wheelOpen } from "./timon.tsx";

export const YESCA = "Yesca";

function Avatar({ h }: { h: Hint | null }) {
  const d = app.city().dragon;
  const need = dragonNeed(d.lvl);
  const k = d.born ? Math.min(1, d.xp / need) : 0;
  const pic = d.born ? url(`dra/${dragonArt(d)}_retrato`) : ART.anexos.includes("huevo") ? url("anexos/huevo") : null;
  const hungry = d.born && !d.out && app.now() >= d.hungry;
  // el borde del hexágono es la experiencia
  const L = 330;
  return (
    <button type="button" class={`avatar ${leads(h) && h?.b === "nido" && !h.done ? "guia" : ""}`} aria-label={d.born ? `${d.name}, nivel ${d.lvl}` : "Tu huevo"} onClick={() => nav.building("nido", { tab: 0 })}>
      <span class={`foto ${d.born ? "" : "huevo"}`} style={pic ? bg(pic) : undefined}>{pic ? null : <Icon n="asc" s={34} />}</span>
      <svg class="marco" viewBox="0 0 100 106" aria-hidden="true">
        <path d="M50 4 94 29v48L50 102 6 77V29Z" fill="none" stroke="#1b1520" stroke-width="9" />
        <path d="M50 4 94 29v48L50 102 6 77V29Z" fill="none" stroke="#6d5a78" stroke-width="4.500" />
        <path d="M50 4 94 29v48L50 102 6 77V29Z" fill="none" stroke="#ffb340" stroke-width="5.500" pathLength={L} stroke-dasharray={`${k * L} ${L}`} />
      </svg>
      <span class="nivel num">{d.born ? d.lvl : "?"}</span>
      {hungry ? (
        <span class="aviso oro">
          <Icon n="carne" s={13} />
        </span>
      ) : null}
    </button>
  );
}
function Goods() {
  const c = app.city();
  const cap = capOf(c);
  return (
    <div class="bienes">
      {COINS.map((k) => {
        const r = k === "asc" ? null : (k as Res);
        const top = !!r && c.bag[r] >= cap;
        return (
          <button key={k} type="button" class={`bien ${top ? "tope" : ""}`} aria-label={`${COIN_NAME[k]}: ${full(c.bag[k])}${top ? ", almacén lleno" : ""}`} onClick={() => nav.open({ k: "bolsa" })}>
            <CoinPic c={k} s={25} />
            <span class="num">{fmt(c.bag[k])}</span>
            {r ? <span class="tasa num">+{fmt(rate(c, r))}/h</span> : null}
            {r ? <span class="lleno" style={{ width: `${Math.min(100, (c.bag[r] / cap) * 100)}%` }} /> : null}
          </button>
        );
      })}
    </div>
  );
}
function Errand({ h }: { h: Hint }) {
  const [a, n] = questAt(app.city(), h.q.goal);
  const pic = yescaPic();
  const claim = (): void => {
    if (!app.do({ t: "quest" })) return;
    nav.guided = "";
    nav.talk = true;
    snd.play("moneda");
    nav.poke();
  };
  return (
    <button type="button" class={`encargo ${h.done ? "listo" : ""} ${h.done && leads(h) ? "guia" : ""}`} onClick={h.done ? claim : () => (nav.talk ? follow() : ((nav.talk = true), nav.poke()))}>
      <span class="cara" style={pic ? bg(pic) : undefined}>{pic ? null : <Icon n="fogaril" s={26} />}</span>
      <span>
        <b>{h.done ? "Cobrar encargo" : h.q.name}</b>
        <small>
          {goalText(h.q.goal)}
          {n > 1 && !h.done && h.q.goal.k !== "b" ? ` · ${fmt(Math.min(a, n))}/${fmt(n)}` : ""}
        </small>
      </span>
    </button>
  );
}
function Pill({ n, c = "", t, go, label }: { n: IconName; c?: string; t: string; go: () => void; label: string }) {
  return (
    <button type="button" class={`cola ${c}`} aria-label={`${label}: ${t}`} onClick={go}>
      <Icon n={n} s={18} />
      <span class="num">{t}</span>
    </button>
  );
}
function Queues() {
  const s = app.s!;
  const c = s.city;
  const now = app.now();
  const out: ComponentChildren[] = [];
  for (const m of s.incoming) out.push(<Pill key={m.id} n="alto" c="mala" t={dur(m.t1 - now)} label={`Ataque de ${m.who}`} go={() => nav.building("atalaya", { tab: 0 })} />);
  for (const j of c.builds) out.push(<Pill key={`b${j.b}`} n="martillo" t={dur(j.t1 - now)} label={`Obra en ${BUILDINGS[j.b].name}`} go={() => nav.building(j.b, { tab: 1 })} />);
  const free = crewsAt(c.b.fortaleza) - c.builds.length;
  if (free > 0 && nav.scene === "city" && c.quest > 3) out.push(<Pill key="libre" n="martillo" c="libre" t={free > 1 ? `${free} libres` : "Libre"} label="Cuadrillas libres" go={() => nextWork()} />);
  const q = c.train[0];
  if (q) out.push(<Pill key="t" n="espada" t={dur(c.train.reduce((a, j, i) => a + (i ? j.n * j.per : j.t0 + j.n * j.per - now), 0))} label="Entrenamiento" go={() => nav.building("cuartel", { tab: 0 })} />);
  if (c.study) out.push(<Pill key="s" n="libro" t={dur(c.study.t1 - now)} label="Investigación" go={() => nav.building("academia", { tab: 0 })} />);
  if (c.heal) out.push(<Pill key="h" n="cruz" t={dur(c.heal.t1 - now)} label="Enfermería" go={() => nav.building("enfermeria", { tab: 0 })} />);
  // las mejoras encendidas caben en una sola: la que se acaba primero y cuántas más hay
  const on = BOON_IDS.filter((b) => live(c, b)).sort((a, b) => c.boon[a]! - c.boon[b]!);
  if (on[0]) out.push(<Pill key="m" n={itemIcon(on[0])} c="mejora" t={`${dur(c.boon[on[0]]! - now)}${on.length > 1 ? ` +${on.length - 1}` : ""}`} label={ITEMS[on[0]].name} go={() => nav.open({ k: "timon", tab: 2 })} />);
  const ms = s.marches.filter((m) => m.st !== "wait").sort((a, b) => a.t1 - b.t1);
  for (const m of ms.slice(0, 3)) out.push(<Pill key={m.id} n={m.kind === "halcon" ? "halcon" : m.st === "back" ? "casa" : "bota"} t={dur(m.t1 - now)} label={m.st === "back" ? `Vuelven de ${m.name}` : `Van a ${m.name}`} go={() => (nav.go("map"), map.focus(...(m.st === "back" ? ([s.me.q, s.me.r] as const) : m.to)))} />);
  if (ms.length > 3) out.push(<Pill key="mas" n="bota" t={`+${ms.length - 3}`} label="Más ejércitos" go={() => nav.open({ k: "ejercito" })} />);
  return <div class="colas">{out}</div>;
}
function nextWork(): void {
  const b = nextBuild(app.city());
  if (b) nav.building(b, { tab: 1 });
}

export function Top({ h }: { h: Hint | null }) {
  return (
    <>
      <header class="arriba">
        <Avatar h={h} />
        <Goods />
      </header>
      <div class="linea2">
        <div>{h ? <Errand h={h} /> : null}</div>
        <Queues />
      </div>
    </>
  );
}

/** Vive afuera de la barra a propósito: un componente declarado dentro de otro se rehace en cada latido, y el clic que cae en ese instante se pierde. */
function Item({ n, t, on, c, go, hot }: { n: IconName; t: string; on: boolean; c?: number; go: () => void; hot?: boolean }) {
  return (
    <button type="button" class={`paso ${on ? "on" : ""} ${hot ? "guia" : ""}`} onClick={go}>
      <Icon n={n} s={27} />
      {t}
      {c ? <span class="aviso num">{c}</span> : null}
    </button>
  );
}
export function Bottom({ h }: { h: Hint | null }) {
  const s = app.s!;
  const on = nav.panel?.k;
  const flip = nav.scene === "map" ? "city" : "map";
  const lead = leads(h) && !h!.done && !nav.panel;
  const swap = lead && !!h!.scene && h!.scene !== nav.scene;
  const daily = DAILY(s.city).filter((d, i) => !s.city.day.ok[i] && dailyDone(s.city, d)).length;
  return (
    <div class="abajo">
      <nav aria-label="Principal">
        <Item n="dragona" t="Dragona" on={false} go={() => nav.building("nido", { tab: 0 })} />
        <Item n="ejercito" t="Ejército" on={on === "ejercito"} go={() => nav.open({ k: "ejercito" })} />
        <button type="button" class={`centro ${swap ? "guia" : ""}`} onClick={() => (nav.go(flip), snd.play("abre"))}>
          <HexBase hot={swap} />
          <Icon n={flip === "map" ? "mapa" : "ciudad"} s={32} />
          <span>{flip === "map" ? "Mapa" : "Ciudad"}</span>
        </button>
        <Item n="cordada" t="Cordada" on={on === "cordada" || on === "charla"} c={s.cor ? s.cor.asks + s.cor.reqs : 0} go={() => nav.open({ k: "cordada" })} hot={lead && h!.btn === "cordada"} />
        <Item n="mas" t="Más" on={on === "mas" || on === "libro"} c={s.unread + daily + newPages() + (canSpin() ? 1 : 0)} go={() => nav.open({ k: "mas" })} hot={lead && h!.btn === "marea"} />
      </nav>
    </div>
  );
}

/** Yesca cuenta el encargo y dice a dónde ir. */
export function Talk({ h }: { h: Hint }) {
  const pic = yescaPic();
  return (
    <div class="yesca" role="dialog" aria-label="Encargo de Yesca">
      <span class="cara" style={pic ? bg(pic) : undefined}>{pic ? null : <Icon n="fogaril" s={40} />}</span>
      <div class="crece">
        <h3>{h.q.name}</h3>
        <p>{h.q.say}</p>
        <div class="regalo">
          <Costs c={h.q.gift} />
          {h.q.it ? <Things it={h.q.it} /> : null}
        </div>
        <div class="botones">
          <button type="button" class="btn claro chico" onClick={() => ((nav.talk = false), nav.poke())}>Luego</button>
          <button type="button" class="btn rojo chico guia" onClick={follow}>{h.n === 0 ? "Vamos" : "Llévame"}</button>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- letreros de la ciudad */

export function Signs({ h }: { h: Hint | null }) {
  const at = useRef(new Map<BuildingId, HTMLButtonElement>());
  const far = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    city.place = (b, x, y, z) => {
      const n = at.current.get(b);
      if (n) {
        n.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        // debajo de la barra no se leen ni se pueden tocar
        const mid = nav.panel && roomy() ? (innerWidth - 446) / 2 : innerWidth / 2;
        n.classList.toggle("tapado", y < 42 || (y > innerHeight - 100 && Math.abs(x - mid) < 290));
      }
      const f = z < 0.44;
      if (f !== far.current) {
        far.current = f;
        box.current?.classList.toggle("lejos", f);
      }
    };
    box.current?.classList.toggle("lejos", far.current);
    return () => void (city.place = null);
  }, []);
  const c = app.city();
  const now = app.now();
  const lead = leads(h) && !h!.done && !nav.panel ? h!.b : undefined;
  return (
    <div class="letreros" ref={box}>
      {BUILDING_IDS.map((b) => {
        const l = c.b[b];
        const j = c.builds.find((x) => x.b === b);
        const why = j ? "" : buildBlock(c, b);
        const ok = !j && !why && c.builds.length < crewsAt(c.b.fortaleza) && l < MAX_LEVEL && canPay(c.bag, buildCost(b, l + 1));
        const D = BUILDINGS[b];
        const guide = lead === b;
        // lo que todavía no se puede construir no estorba
        if (!l && !j && why && c.b.fortaleza + 1 < D.fort) return null;
        return (
          <button key={b} type="button" ref={(n) => void (n ? at.current.set(b, n) : at.current.delete(b))} class={`letrero ${!l && !j ? "nueva" : ""} ${why && !l ? "gris" : ""} ${guide ? "guia" : ""}`} aria-label={l ? `${D.name}, nivel ${l}` : `Construir ${D.name}`} onClick={() => nav.visit(b)}>
            <span class="placa">
              {j ? (
                <span class="obra num">
                  <Icon n="martillo" s={15} />
                  {dur(j.t1 - now)}
                </span>
              ) : l ? (
                <>
                  <span class="num">{l}</span>
                  <span class="nombre">{D.name}</span>
                  {ok ? <span class="sube"><Icon n="sube" s={15} /></span> : null}
                </>
              ) : (
                <>
                  <Icon n={why ? "candado" : "martillo"} s={15} />
                  {why ? `${D.name} · ${D.fort}` : D.name}
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** En la ciudad, el timón y los cofres solo se asoman cuando hay algo que girar o que abrir. */
export function CitySide() {
  const c = app.city();
  const keys = c.it.llave ?? 0;
  const spin = canSpin();
  if (!wheelOpen(c) || (!spin && !keys)) return null;
  return (
    <div class="lado">
      <button type="button" class="redondo" aria-label={spin ? "Girar el timón" : `Abrir cofres: tienes ${keys === 1 ? "una llave" : `${full(keys)} llaves`}`} onClick={() => nav.open({ k: "timon", tab: spin ? 0 : 1 })}>
        <Icon n={spin ? "timon" : "cofre"} s={27} />
        <span class="aviso oro num">{spin ? "!" : keys}</span>
      </button>
    </div>
  );
}
export function MapSide() {
  const s = app.s!;
  const [q, r] = map.center();
  return (
    <>
      <div class="lado">
        <button type="button" class="redondo" aria-label="Buscar en el mapa" onClick={() => nav.open({ k: "buscar" })}>
          <Icon n="buscar" />
        </button>
        <button type="button" class="redondo" aria-label="Volver a mi ciudad" onClick={() => map.home()}>
          <Icon n="casa" />
        </button>
      </div>
      <div class="coord num">
        {s.world.name} · {q}, {r}
      </div>
    </>
  );
}
export const total = (r: Res): number => rate(app.city(), r);
export { RES };
