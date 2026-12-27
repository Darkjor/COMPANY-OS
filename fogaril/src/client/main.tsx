/** Arranque: lienzo, sesión, latido y qué pantalla toca. */
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { BUILDINGS, KNOW, stageOf, TROOPS } from "../core/data.ts";
import { app } from "./app.ts";
import { snd } from "./audio/sound.ts";
import { roomy, stage } from "./stage.ts";
import { Ajustes, Bolsa, Encargos, Marea, Mas, Puerta, solo } from "./ui/casa.tsx";
import { Edificio } from "./ui/edificio.tsx";
import "./ui/estilo.css";
import { Bottom, CitySide, MapSide, Signs, Talk, Top } from "./ui/hud.tsx";
import { Costs, dur, full, Things } from "./ui/kit.tsx";
import { Libro } from "./ui/libro.tsx";
import { Buscar, Ejercito, Marcha, Nacar, Sitio } from "./ui/mapa.tsx";
import { city, hint, kept, leads, map, nav, type Hint } from "./ui/nav.ts";
import "./ui/pantallas.css";
import { Pelea } from "./ui/pelea.tsx";
import { Fiesta, Logo, Portada } from "./ui/portada.tsx";
import { Personaje } from "./ui/quien.tsx";
import { Reglas } from "./ui/reglas.tsx";
import { Charla, Cordada, Informes, Invita, Rango } from "./ui/social.tsx";
import { Timon } from "./ui/timon.tsx";
import type { Cost, Items } from "../core/types.ts";

function Panels({ h }: { h: Hint | null }) {
  const p = nav.panel;
  if (!p) return null;
  switch (p.k) {
    case "edificio": return <Edificio key={p.b} p={p} h={h} />;
    case "sitio": return <Sitio key={`${p.q},${p.r}`} q={p.q} r={p.r} h={h} />;
    case "marcha": return <Marcha key={`m${p.q},${p.r}`} q={p.q} r={p.r} h={h} />;
    case "informes": return <Informes id={p.id} />;
    case "cordada": return <Cordada tab={p.tab ?? 0} />;
    case "ejercito": return <Ejercito />;
    case "encargos": return <Encargos />;
    case "charla": return <Charla />;
    case "invita": return <Invita />;
    case "rango": return <Rango />;
    case "bolsa": return <Bolsa />;
    case "ajustes": return <Ajustes />;
    case "personaje": return <Personaje />;
    case "reglas": return <Reglas />;
    case "marea": return <Marea />;
    case "nacar": return <Nacar />;
    case "timon": return <Timon tab={p.tab} />;
    case "mas": return <Mas />;
    case "buscar": return <Buscar seek={p.seek} />;
    case "libro": return <Libro key={p.u ?? "libro"} tab={p.tab} u={p.u} />;
    case "puerta": return <Puerta />;
  }
}

let wasStage = 0;
let foes = new Set<string>();
function enter(): void {
  const s = app.s!;
  wasStage = stageOf(s.city.dragon.lvl, s.city.dragon.born);
  foes = new Set(s.incoming.map((m) => m.id));
  nav.panel = null;
  nav.fight = null;
  nav.scene = "city";
  nav.party = s.city.dragon.born ? null : 0;
  nav.talk = s.city.dragon.born && s.city.quest < 6;
  stage.set(city);
  snd.music("ciudad");
  nav.poke();
}
city.onTap = (b) => (b ? nav.visit(b) : nav.close());
map.onTap = (q, r) => (Number.isNaN(q) ? nav.close() : nav.site(q, r));
map.onMarch = () => nav.open({ k: "ejercito" });
app.onEvents = (l) => {
  // lo que se gana de una sola vez se enseña junto
  let bag: Cost = {};
  let it: Items = {};
  for (const e of l) {
    if (e.k === "built") {
      city.spark(e.b);
      snd.play("listo");
      app.toast(`${BUILDINGS[e.b].name} nivel ${e.l}.`);
    } else if (e.k === "trained") {
      snd.play("listo");
      app.toast(`${full(e.n)} ${(e.n === 1 ? TROOPS[e.u].one : TROOPS[e.u].name).toLowerCase()} en formación.`);
    } else if (e.k === "studied") {
      snd.play("listo");
      app.toast(`${KNOW[e.id].name} nivel ${e.l}.`);
    } else if (e.k === "healed") app.toast(`${full(e.n)} salieron de la Enfermería.`);
    else if (e.k === "got") bag = { ...bag, ...e.bag };
    else if (e.k === "items") it = { ...it, ...e.it };
    else {
      const st = stageOf(e.l);
      if (st !== wasStage) {
        wasStage = st;
        nav.party = st;
        nav.poke();
      } else {
        snd.play("dragona");
        app.toast(`${app.city().dragon.name} subió al nivel ${e.l}.`, "gold");
      }
    }
  }
  if (Object.keys(bag).length || Object.keys(it).length) nav.prize(bag, it);
};
app.onNews = (n) => {
  if (nav.fight) return;
  const bad = n.k === "lose" || n.k === "saqueo";
  if (bad) snd.play("alerta");
  const t = n.k === "win" ? `Victoria en ${n.title}` : n.k === "lose" ? `Derrota en ${n.title}` : n.k === "halcon" ? `Volvió el halcón de ${n.title}` : n.k === "saqueo" ? `${n.title} saqueó tu ciudad` : n.k === "def" ? `Aguantaste a ${n.title}` : n.title;
  app.toast(`${t}. Léelo en Informes.`, bad ? "bad" : n.k === "win" ? "gold" : "ok");
  map.stale();
};

function Game() {
  const s = app.s!;
  const h = hint();
  const lead = leads(h) && !h!.done && !nav.panel;
  city.point = lead && h!.b ? h!.b : null;
  map.point = lead && h!.cell ? h!.cell : null;
  const open = !!nav.panel;
  useEffect(() => {
    if (!open) stage.setPad(roomy() ? [100, 0, 90, 0] : [76, 0, 90, 0], [0, 0]);
  }, [open, nav.scene]);
  useEffect(() => {
    for (const m of s.incoming) {
      if (foes.has(m.id)) continue;
      foes.add(m.id);
      snd.play("alerta");
      app.toast(`${m.who} viene hacia tu ciudad.`, "bad");
    }
  }, [s.incoming.length]);
  if (nav.fight) return <Pelea f={nav.fight} />;
  const T = s.ticket;
  const half = T?.begun !== undefined;
  const mine = half && !!kept(T!.id);
  return (
    <div class={open ? "con-hoja" : ""}>
      {nav.scene === "city" ? <><Signs h={h} /><CitySide /></> : <MapSide />}
      <Top h={h} />
      <Bottom h={h} />
      {T && !open ? (
        <div class="espera">
          <b>{T.title}: {mine ? "la dejaste a medias" : half ? "la empezaste en otra pantalla" : "te esperan para pelear"} ({dur(T.until - app.now())})</b>
          <div class="botones">
            <button type="button" class="btn claro chico" onClick={() => void solo(T.id)}>Que peleen solos</button>
            {!half || mine ? <button type="button" class="btn rojo chico guia" onClick={() => nav.start(T)}>{mine ? "Seguir" : "Dirigir"}</button> : null}
          </div>
        </div>
      ) : nav.talk && h && !h.done && !open && nav.party === null ? <Talk h={h} /> : null}
      <Panels h={h} />
      {nav.gains ? <div key={nav.gains.id} class="gana">{Object.keys(nav.gains.bag).length ? <Costs c={nav.gains.bag} /> : null}{Object.keys(nav.gains.it).length ? <Things it={nav.gains.it} s={34} /> : null}</div> : null}
      <Fiesta />
      {app.down ? <div class="red" role="status">Sin conexión. Reintentando…</div> : app.old ? <button type="button" class="red nueva" onClick={() => app.reload()}>Salió una versión nueva. Toca para cargarla.</button> : null}
      {stage.lost ? <button type="button" class="red" onClick={() => location.reload()}>El teléfono pausó la imagen. Toca para volver.</button> : null}
    </div>
  );
}
function Root() {
  const [ready, setReady] = useState(false);
  const [, beat] = useState(0);
  useEffect(() => {
    const go = (): void => beat((x) => x + 1);
    const a = app.sub(go);
    const b = nav.sub(go);
    const t = setInterval(() => {
      if (!app.s) return;
      app.tick();
      go();
    }, 500);
    app.readLink();
    void app.resume().then((ok) => {
      if (ok) enter();
      setReady(true);
    });
    app.onAuth = () => app.toast("Tu sesión terminó. Vuelve a entrar.", "bad");
    return () => {
      a();
      b();
      clearInterval(t);
    };
  }, []);
  const out = ready && !app.s;
  useEffect(() => {
    if (!out) return;
    nav.fight = null;
    nav.panel = null;
    stage.set(null);
    snd.music("titulo");
  }, [out]);
  return (
    <>
      {!ready ? <div class="cargando"><Logo /><p>Subiendo la montaña…</p></div> : app.s ? <Game /> : <Portada enter={enter} />}
      <div class="tostadas" role="status" aria-live="polite">
        {app.toasts.map((t) => <div key={t.id} class={`tostada ${t.kind === "ok" ? "" : t.kind}`}>{t.text}</div>)}
      </div>
    </>
  );
}

export function boot(host: HTMLElement): void {
  const cv = document.createElement("canvas");
  cv.id = "lienzo";
  cv.setAttribute("aria-label", "El mundo de Fogaril");
  const ui = document.createElement("div");
  host.append(cv, ui);
  if (!stage.open(cv)) {
    render(<div class="sinluz"><Logo /><p>Tu navegador no puede dibujar el juego. Prueba con Chrome, Safari o Firefox al día.</p></div>, ui);
    return;
  }
  stage.onLost = () => nav.poke();
  addEventListener("error", (e) => app.oops(e.error, e.message));
  addEventListener("unhandledrejection", (e) => app.oops(e.reason, String(e.reason)));
  addEventListener("pointerdown", snd.unlock);
  addEventListener("keydown", snd.unlock);
  addEventListener("click", (e) => {
    if ((e.target as Element | null)?.closest?.("button")) snd.play("toque", 0.6);
  });
  render(<Root />, ui);
}
const host = document.getElementById("app");
if (host) boot(host);
