/** Hoja de cada edificio: su oficio (entrenar, investigar, curar, criar, vigilar) y la obra para subirlo. */
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { beds, bonus, buildBefore, buildBlock, healPlan, know, QUEUE_MAX, restMs, roomMax, roomUsed, saveOf, studyBlock, studySecs, trainBlock, trainMax, trainPer, workSecs } from "../../core/city.ts";
import {
  armyCount, bedsAt, BRANCH_NAME, BUILDING_IDS, BUILDINGS, buildCost, canPay, COIN_NAME, crewsAt, dragonCap, dragonNeed, dragonRest, DRAGON_MAX, feedFood, feedXp, fortRoom, houseAt,
  KNOW, KNOW_IDS, KNOW_MAX, knowCost, knowNeeds, LINES, litMax, marchMax, MAX_LEVEL, PRODUCER, prodAt, saveAt, SKILL_IDS, SKILLS, STAGES, stageOf, storeAt, times, TROOP_IDS, TROOPS, vaultAt, wallDpsAt, wallHpAt, type Branch,
} from "../../core/data.ts";
import type { BuildingId, City, LineId, TroopId } from "../../core/types.ts";
import { home } from "../../core/war.ts";
import { app } from "../app.ts";
import { ART, buildingArt, dragonArt, url } from "../art.ts";
import { snd } from "../audio/sound.ts";
import { Icon } from "./icons.tsx";
import { Bar, bg, cells, Costs, dur, Face, fmt, full, Next, pct, ROLE_ICON, roleOf, Rows, Rush, Sheet, Slide, span, Squad, Sure, tall, Tell, Velas } from "./kit.tsx";
import { Tide } from "./casa.tsx";
import { Stats, Versus } from "./libro.tsx";
import { leads, nav, type Hint, type Panel } from "./nav.ts";
import { Cara } from "./quien.tsx";

type P = Extract<Panel, { k: "edificio" }>;
interface View { body: ComponentChildren; foot?: ComponentChildren; /** Lo elegido, para tenerlo a la vista. */ show?: string }
const JOB: Partial<Record<BuildingId, string>> = { nido: "Dragona", cuartel: "Entrenar", academia: "Investigar", enfermeria: "Curar", muralla: "Marea", atalaya: "Vigilancia" };

export function Edificio({ p, h }: { p: P; h: Hint | null }) {
  const c = app.city();
  const l = c.b[p.b];
  const two = !!JOB[p.b] && l > 0;
  const tab = two ? Math.min(1, p.tab ?? 0) : 1;
  const [pick, setPick] = useState<{ u: TroopId; n: number } | null>(null);
  const [name, setName] = useState<string | null>(null);
  const guide = leads(h) && !h!.done && (h!.b === p.b || h!.path?.includes(p.b)) ? h! : null;
  let v: View;
  if (tab === 1) v = work(c, p.b, guide);
  else if (p.b === "cuartel") v = drill(c, p, guide, pick, setPick);
  else if (p.b === "academia") v = study(c, p, guide);
  else if (p.b === "enfermeria") v = heal(c);
  else if (p.b === "nido") v = dragon(c, guide, name, setName);
  else if (p.b === "muralla") v = { body: <Tide /> };
  else v = watch(c);
  const art = p.b === "nido" && tab === 0 ? undefined : l || c.builds.some((j) => j.b === p.b) ? url(`ciudad/${buildingArt(p.b, l)}`) : undefined;
  return (
    <Sheet title={BUILDINGS[p.b].name} lvl={l ? `Nivel ${l}` : "Sin construir"} art={art} {...(two ? { tabs: [JOB[p.b]!, "Mejorar"], tab, onTab: (i: number) => nav.open({ ...p, tab: i }) } : {})} foot={v.foot} show={v.show}>
      {v.body}
    </Sheet>
  );
}

/* ------------------------------------------------------------------------ obra */

const maxKnow = (x: number): number => {
  let n = 0;
  while (n < KNOW_MAX && knowNeeds(n + 1) <= x) n++;
  return n;
};
/** Qué da el edificio hoy y qué dará al subir. */
function effects(c: City, b: BuildingId): [string, string, string | null][] {
  const l = c.b[b];
  const row = (t: string, f: (x: number) => string): [string, string, string | null] => [t, l ? f(l) : "Nada", l < MAX_LEVEL ? f(l + 1) : null];
  const res = PRODUCER[b];
  if (res) return [row(`${COIN_NAME[res]} por hora`, (x) => full(prodAt(res, x)))];
  switch (b) {
    case "nido": return [row("Hasta dónde crece tu dragona", (x) => `Nivel ${dragonCap(x)}`), row("Sana por completo en", (x) => span(dragonRest(x)))];
    case "fortaleza": return [row("Tope de los demás edificios", (x) => `Nivel ${x}`), row("Lugar para tropa", (x) => full(fortRoom(x))), row("Ejércitos fuera a la vez", (x) => String(marchMax(x))), row("Fogariles que puedes tener", (x) => String(litMax(x))), row("Cuadrillas de obra", (x) => String(crewsAt(x)))];
    case "casas": return [row("Lugar para tropa", (x) => full(houseAt(x)))];
    case "cuartel": return [row("Velocidad de entreno", (x) => (x > 1 ? `+${pct(0.14 * (x - 1))}` : "Normal"))];
    case "academia": return [row("Velocidad de estudio", (x) => (x > 1 ? `+${pct(0.04 * (x - 1))}` : "Normal")), row("Tope de investigación", (x) => `Nivel ${maxKnow(x)}`)];
    case "almacen": return [row("Cabe de cada recurso", (x) => full(storeAt(x))), row("A salvo de saqueos", (x) => full(vaultAt(x)))];
    case "enfermeria": return [row("Caídos que se salvan", (x) => pct(saveAt(x))), row("Camas", (x) => full(bedsAt(x)))];
    case "atalaya": return [row("Alcance extra en el mapa", (x) => cells(Math.floor(x / 2))), row("Aviso de ataque", (x) => (x >= 5 ? "Quién y cuántos" : x >= 3 ? "Quién y si trae dragona" : "Quién"))];
    case "muralla": {
      // en casa se pelea mejor aunque todavía no haya Muralla: por eso aquí nunca dice «Nada»
      const at = (t: string, f: (x: number) => string): [string, string, string | null] => [t, f(l), l < MAX_LEVEL ? f(l + 1) : null];
      return [
        row("Resistencia", (x) => full(wallHpAt(x))), row("Daño de las ballestas", (x) => `${full(wallDpsAt(x))} por s`),
        at("Si te ataca otra ciudad, tu tropa aguanta", (x) => `+${pct(home(x).hp - 1)}`), at("Y pega", (x) => `+${pct(home(x).atk - 1)}`),
      ];
    }
    default: return [];
  }
}
function work(c: City, b: BuildingId, guide: Hint | null): View {
  const s = app.s!;
  const now = app.now();
  const l = c.b[b];
  const D = BUILDINGS[b];
  const i = c.builds.findIndex((j) => j.b === b);
  const j = c.builds[i];
  const hot = !!guide && (guide.path?.includes(b) || guide.btn === "construir" || guide.btn === "terminar");
  const opens = b === "cuartel" ? TROOP_IDS.filter((u) => TROOPS[u].cuartel === l + 1).map((u) => TROOPS[u].name) : b === "fortaleza" ? BUILDING_IDS.filter((x) => BUILDINGS[x].fort === l + 1).map((x) => BUILDINGS[x].name) : [];
  const head = (
    <>
      <p class="nota">{D.desc}</p>
      <div class="bloque">
        <Rows l={effects(c, b).map(([t, a, z]) => [t, <Next a={a} b={j ? a : z} />])} />
      </div>
      {opens.length ? <div class="bloque"><Tell n="estrella" c="oro">En el nivel {l + 1} se abre: {opens.join(", ")}.</Tell></div> : null}
    </>
  );
  if (j) {
    const left = j.t1 - now;
    return {
      body: head,
      foot: (
        <div class="pila">
          <Bar v={(now - j.t0) / Math.max(1, j.t1 - j.t0)} text={`Nivel ${j.l} en ${dur(left)}`} />
          <div class="botones">
            <Sure ask="¿Detener? Vuelve el 80%" go={() => app.do({ t: "stop", k: "build", b })}>Detener</Sure>
            <Rush ms={left} hot={hot && guide.btn !== "vela"} go={() => app.do({ t: "rush", k: "build", b })} />
          </div>
          <Velas ms={left} job={{ k: "build", b }} hot={guide?.btn === "vela"} />
          {s.cor && left > 60_000 ? <button type="button" class="btn claro ancho" onClick={() => void app.op("corAsk", { b }).then((r) => !r.err && app.toast("Tu Cordada ya sabe que necesitas manos."))}><Icon n="mano" s={20} />Pedir ayuda a tu Cordada</button> : null}
        </div>
      ),
    };
  }
  if (l >= MAX_LEVEL) return { body: head, foot: <Tell n="si" c="verde">Está en su nivel máximo.</Tell> };
  const why = buildBlock(c, b);
  const cost = buildCost(b, l + 1);
  const crews = c.builds.length >= crewsAt(c.b.fortaleza);
  const go = buildBefore(c, b);
  const first = [...c.builds].sort((x, y) => x.t1 - y.t1)[0];
  return {
    body: head,
    foot: why ? (
      <div class="requisito">
        <Icon n="candado" s={20} />
        {why}
        {go ? <button type="button" class={`btn chico ${hot ? "guia" : ""}`} onClick={() => nav.building(go, { tab: 1 })}>Ir</button> : null}
      </div>
    ) : (
      <div class="pila">
        <div class="fila entre">
          <Costs c={cost} have={c.bag} />
          <span class="fila num nota"><Icon n="reloj" s={18} />{dur(workSecs(c, b, l + 1) * 1000)}</span>
        </div>
        {crews && first ? <Tell n="martillo">Tus cuadrillas están ocupadas. La próxima se libera en {dur(first.t1 - now)}.</Tell> : null}
        <button
          type="button" class={`btn rojo ancho ${hot ? "guia" : ""}`} disabled={crews || !canPay(c.bag, cost)}
          onClick={() => {
            if (!app.do({ t: "build", b })) return;
            snd.play("construye");
            if (guide) nav.close();
          }}
        >
          <Icon n="martillo" s={20} />
          {l ? `Subir a nivel ${l + 1}` : "Construir"}
        </button>
        {!crews && !canPay(c.bag, cost) ? <p class="nota chica">Te faltan recursos. Se siguen juntando aunque cierres el juego.</p> : null}
      </div>
    ),
  };
}

/* --------------------------------------------------------------------- cuartel */

function drill(c: City, p: P, guide: Hint | null, pick: { u: TroopId; n: number } | null, setPick: (x: { u: TroopId; n: number }) => void): View {
  const now = app.now();
  const u = p.u ?? (trainBlock(c, "arquero") ? "recluta" : "arquero");
  const D = TROOPS[u];
  const why = trainBlock(c, u);
  const max = trainMax(c, u);
  const g = guide?.q.goal;
  const coming = c.train.reduce((s, j) => s + (j.u === u ? j.n - j.got : 0), 0);
  const asked = g?.k === "have" && g.u === u ? Math.max(0, g.n - (c.troops[u] ?? 0) - (c.hurt[u] ?? 0) - coming) : 0;
  const n = Math.min(max, pick?.u === u ? pick.n : asked || Math.min(max, 20));
  const q = c.train[0];
  const left = q ? q.t0 + q.n * q.per - now : 0;
  const full4 = c.train.length >= QUEUE_MAX;
  return {
    body: (
      <>
        {q ? (
          <div class="pila">
            {c.train.map((j, i) => (
              <div key={i} class="renglon">
                <span class="sello"><Icon n={ROLE_ICON[TROOPS[j.u].role]} /></span>
                <span class="crece">
                  <b>{full(j.n)} {(j.n === 1 ? TROOPS[j.u].one : TROOPS[j.u].name).toLowerCase()}</b>
                  {i ? <small> · en espera</small> : <Bar v={(now - j.t0) / (j.n * j.per)} text={`${j.got} de ${j.n} · ${dur(left)}`} />}
                </span>
                <button type="button" class="mm" aria-label="Cancelar tanda" onClick={() => app.do({ t: "stop", k: "train", i, u: j.u, n: j.n })}><Icon n="no" s={18} /></button>
              </div>
            ))}
            <Rush ms={left} hot={guide?.btn === "terminar"} go={() => app.do({ t: "rush", k: "train", u: q.u, n: q.n })} />
            <Velas ms={left} job={{ k: "train", u: q.u, n: q.n }} hot={guide?.btn === "vela"} />
          </div>
        ) : null}
        <div class={q ? "bloque" : ""}>
          <div class="tropas">
            {TROOP_IDS.map((x) => {
              const lock = trainBlock(c, x);
              return (
                <Face key={x} u={x} c={`tropa ${lock ? "cerrada" : ""} ${guide?.u === x && x !== u ? "guia" : ""}`} on={x === u} label={TROOPS[x].name} onClick={() => nav.open({ ...p, u: x })}>
                  {lock ? <span class="cerrojo"><Icon n="candado" s={18} /></span> : null}
                  {c.troops[x] ? <span class="q num">{fmt(c.troops[x]!)}</span> : null}
                  <span class="n">{TROOPS[x].name}</span>
                </Face>
              );
            })}
          </div>
        </div>
        <div class="bloque carta">
          <h3 class="titulo">{D.name}</h3>
          <p class="nota chica">{roleOf(u)}. {D.desc}</p>
          <p class="consejo-t">{D.tip}</p>
          <Versus u={u} />
          <div class="bloque"><Stats u={u} /></div>
          <p class="nota chica">Ocupa {D.room === 1 ? "un lugar" : `${D.room} lugares`} y carga {full(D.load)}.</p>
        </div>
      </>
    ),
    foot: why ? (
      <div class="requisito">
        <Icon n="candado" s={20} />
        {why}
        <button type="button" class={`btn chico ${guide ? "guia" : ""}`} onClick={() => (c.b.cuartel < D.cuartel ? nav.open({ ...p, tab: 1 }) : nav.building("academia", { tab: 0, ...(D.know ? { id: D.know } : {}) }))}>Ir</button>
      </div>
    ) : (
      <div class="pila">
        <Slide v={n} max={max} set={(x) => setPick({ u, n: x })} label={D.name} />
        <div class="fila entre">
          <Costs c={times(D.cost, Math.max(1, n))} have={c.bag} />
          <span class="nota num chica">Lugar: {full(roomUsed(c))} de {full(roomMax(c))}</span>
        </div>
        {roomUsed(c) + D.room > roomMax(c) ? <Tell n="casa" c="rojo">Ya no cabe nadie. Construye o mejora las Casas.</Tell> : null}
        <button
          type="button" class={`btn rojo ancho ${guide?.btn === "entrenar" ? "guia" : ""}`} disabled={!n || full4}
          onClick={() => app.do({ t: "train", u, n }) && snd.play("entrena")}
        >
          {full4 ? "Ya hay cuatro tandas en espera" : n ? `Entrenar ${full(n)} · ${dur(n * trainPer(c, u))}` : "Entrenar"}
        </button>
      </div>
    ),
  };
}

/* -------------------------------------------------------------------- academia */

function study(c: City, p: P, guide: Hint | null): View {
  const now = app.now();
  const j = c.study;
  const id = p.id ?? guide?.id ?? KNOW_IDS.find((x) => !studyBlock(c, x)) ?? "agricultura";
  const K = KNOW[id];
  const l = know(c, id);
  const why = studyBlock(c, id);
  const cost = l < KNOW_MAX ? knowCost(id, l + 1) : {};
  return {
    show: id,
    body: (
      <>
        {j ? (
          <div class="pila carta">
            <b>{KNOW[j.id].name} nivel {j.l}</b>
            <Bar v={(now - j.t0) / Math.max(1, j.t1 - j.t0)} text={dur(j.t1 - now)} />
            <div class="botones">
              <Sure ask="¿Detener? Vuelve el 80%" go={() => app.do({ t: "stop", k: "study", id: j.id })}>Detener</Sure>
              <Rush ms={j.t1 - now} hot={guide?.btn === "terminar"} go={() => app.do({ t: "rush", k: "study", id: j.id })} />
            </div>
            <Velas ms={j.t1 - now} job={{ k: "study", id: j.id }} hot={guide?.btn === "vela"} />
          </div>
        ) : null}
        {(Object.keys(BRANCH_NAME) as Branch[]).map((b) => (
          <div key={b} class="bloque">
            <h3>{BRANCH_NAME[b]}</h3>
            <div class="lista">
              {KNOW_IDS.filter((x) => KNOW[x].group === b).map((x) => {
                const n = know(c, x);
                const lock = !!studyBlock(c, x) && n < KNOW_MAX;
                return (
                  <button key={x} type="button" class={`renglon ${x === id ? "elegido" : ""} ${guide?.id === x && x !== id ? "guia" : ""}`} aria-pressed={x === id} onClick={() => nav.open({ ...p, id: x })}>
                    <span class={`sello ${n ? "oro" : ""}`}>{lock ? <Icon n="candado" s={20} /> : <b class="num">{n}</b>}</span>
                    <span class="crece">
                      <b>{KNOW[x].name}</b>
                      <small class="linea">{KNOW[x].desc}</small>
                    </span>
                    {n ? <b class="num">+{pct(bonus(c, x))}</b> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </>
    ),
    foot: (
      <div class="pila">
        <div class="fila entre">
          <b>{K.name}</b>
          <span class="num"><Next a={`+${pct(l * K.per)}`} b={l < KNOW_MAX ? `+${pct((l + 1) * K.per)}` : null} /> <span class="nota chica">{K.unit}</span></span>
        </div>
        {why ? (
          <div class="requisito">
            <Icon n={l >= KNOW_MAX ? "si" : "candado"} s={20} />
            {why}
            {l < KNOW_MAX ? <button type="button" class={`btn chico ${guide?.id === id ? "guia" : ""}`} onClick={() => (K.need && know(c, K.need[0]) < K.need[1] ? nav.open({ ...p, id: K.need[0] }) : nav.open({ ...p, tab: 1 }))}>Ir</button> : null}
          </div>
        ) : (
          <>
            <div class="fila entre">
              <Costs c={cost} have={c.bag} />
              <span class="fila num nota"><Icon n="reloj" s={18} />{dur(studySecs(c, id, l + 1) * 1000)}</span>
            </div>
            <button type="button" class={`btn rojo ancho ${guide?.btn === "investigar" ? "guia" : ""}`} disabled={!!j || !canPay(c.bag, cost)} onClick={() => app.do({ t: "study", id }) && snd.play("estudia")}>
              {j ? "La Academia está ocupada" : `Investigar nivel ${l + 1}`}
            </button>
          </>
        )}
      </div>
    ),
  };
}

/* ------------------------------------------------------------------ enfermería */

function heal(c: City): View {
  const now = app.now();
  const j = c.heal;
  const n = armyCount(c.hurt);
  const plan = healPlan(c);
  return {
    body: (
      <>
        <p class="nota">Se salva el {pct(saveOf(c))} de quienes caen fuera de casa. El resto se queda en la Bruma.</p>
        {j ? (
          <div class="bloque pila carta">
            <b>{full(armyCount(j.a))} en cama</b>
            <Bar v={(now - j.t0) / Math.max(1, j.t1 - j.t0)} text={dur(j.t1 - now)} c="verde" />
            <Rush ms={j.t1 - now} go={() => app.do({ t: "rush", k: "heal" })} />
            <Velas ms={j.t1 - now} job={{ k: "heal" }} />
          </div>
        ) : null}
        <div class="bloque">
          <h3>Esperan cama: {full(n)} de {full(beds(c))}</h3>
          {n ? <Squad a={c.hurt} /> : <p class="vacio">Nadie. Ojalá dure.</p>}
        </div>
      </>
    ),
    foot: n ? (
      <div class="pila">
        <div class="fila entre">
          <Costs c={plan.cost} have={c.bag} />
          <span class="fila num nota"><Icon n="reloj" s={18} />{dur(plan.ms)}</span>
        </div>
        <button type="button" class="btn verde ancho" disabled={!!j || !canPay(c.bag, plan.cost)} onClick={() => app.do({ t: "heal" })}>
          <Icon n="cruz" s={20} />
          {j ? "Las camas están ocupadas" : "Curar a todos"}
        </button>
      </div>
    ) : undefined,
  };
}

/* --------------------------------------------------------------------- dragona */

function dragon(c: City, guide: Hint | null, name: string | null, setName: (s: string | null) => void): View {
  const d = c.dragon;
  const now = app.now();
  if (!d.born) {
    return {
      body: (
        <>
          <div class="dragona-foto huevo-foto" style={ART.anexos.includes("huevo") ? bg(url("anexos/huevo")) : undefined}>
            {ART.anexos.includes("huevo") ? null : <Icon n="asc" s={120} />}
            <div class="pieza"><h3>El último huevo</h3></div>
          </div>
          <p class="bloque">Cien inviernos sobre las brasas y sigue tibio. Hay algo adentro que ya oyó tu voz.</p>
        </>
      ),
      foot: <button type="button" class="btn rojo ancho guia" onClick={() => ((nav.party = 0), nav.close())}>Despertarla</button>,
    };
  }
  const st = stageOf(d.lvl);
  const need = dragonNeed(d.lvl);
  const top = d.lvl >= dragonCap(c.b.nido) && d.lvl < DRAGON_MAX && d.xp >= need;
  const food = { com: feedFood(d.lvl) };
  const full5 = !d.out && now >= d.hungry;
  const choose = st >= 2 && (!d.line || guide?.btn === "linaje");
  return {
    body: (
      <>
        <div class="dragona-foto alta" style={tall(dragonArt(d))}>
          <div class="pieza">
            <div class="crece">
              <h3>{d.name}</h3>
              <span>{STAGES[st]!.name}{d.line ? ` · ${LINES[d.line].name}` : ""}{d.out ? " · fuera de casa" : ""}</span>
            </div>
            <span class="nv">Nivel {d.lvl}</span>
          </div>
        </div>
        <div class="bloque pila">
          <Bar v={d.hp} c="verde" text={d.hp >= 1 ? "Salud completa" : `Salud ${pct(d.hp)}${d.out ? "" : ` · sana en ${dur((1 - d.hp) * restMs(c))}`}`} />
          {d.lvl < DRAGON_MAX ? <Bar v={d.xp / need} text={`Experiencia ${fmt(d.xp)} de ${fmt(need)}`} /> : null}
          {top ? (
            <div class="requisito"><Icon n="casa" s={20} />Ya no cabe en su Nido. Súbelo para que siga creciendo.<button type="button" class="btn chico" onClick={() => nav.building("nido", { tab: 1 })}>Ir</button></div>
          ) : null}
        </div>
        {st >= 2 ? (
          <div class="bloque">
            <h3>{d.line ? "Su linaje" : "Elige su linaje"}</h3>
            <div class="linajes">
              {(Object.keys(LINES) as LineId[]).map((x) => (
                <button key={x} type="button" class={`linaje ${d.line === x ? "on" : ""} ${choose && !d.line ? "guia" : ""}`} aria-pressed={d.line === x} style={bg(url(`dra/${dragonArt({ lvl: d.lvl, born: true, line: x })}_retrato`))} onClick={() => { if (d.line !== x && app.do({ t: "line", id: x })) snd.play("dragona"); }}>
                  <b>{LINES[x].name.replace("Linaje de ", "")}</b>
                </button>
              ))}
            </div>
            <ul class="bloque pila chica">
              {(Object.keys(LINES) as LineId[]).map((x) => <li key={x}><b>{LINES[x].name.replace("Linaje de ", "")}:</b> {LINES[x].perk}</li>)}
            </ul>
            {d.line ? <p class="nota chica">Cambiarlo cuesta 400 ascuas.</p> : <p class="nota chica">La primera vez es gratis.</p>}
          </div>
        ) : null}
        <div class="bloque">
          <h3>Lo que sabe hacer</h3>
          <div class="lista">
            {SKILL_IDS.map((k) => {
              const on = d.lvl >= SKILLS[k].lvl;
              return (
                <div key={k} class="renglon">
                  <span class={`sello ${on ? "rojo" : ""}`}><Icon n={on ? k : "candado"} /></span>
                  <span class="crece"><b>{SKILLS[k].name}</b><small class="linea">{on ? SKILLS[k].desc : `Lo aprende en el nivel ${SKILLS[k].lvl}.`}</small></span>
                </div>
              );
            })}
          </div>
        </div>
        {d.pearls ? <div class="bloque"><Tell n="perla" c="verde">{d.pearls === 1 ? "Una perla" : `${d.pearls} perlas`} de Nácar: {pct(d.pearls * 0.02)} más de vida y fuego para siempre.</Tell></div> : null}
        <div class="bloque">
          {name === null ? (
            <button type="button" class="btn claro chico" onClick={() => setName(d.name)}>Cambiarle el nombre</button>
          ) : (
            <form class="escribe" onSubmit={(e) => { e.preventDefault(); if (name.trim() && app.do({ t: "dragonName", name })) setName(null); }}>
              <input class="campo" maxLength={16} value={name} aria-label="Nombre de tu dragona" onInput={(e) => setName(e.currentTarget.value)} />
              <button type="submit" class="mm" aria-label="Guardar nombre"><Icon n="si" s={20} /></button>
            </form>
          )}
        </div>
      </>
    ),
    foot: (
      <div class="fila entre">
        <div>
          <Costs c={food} have={c.bag} />
          <span class="nota chica">+{fmt(feedXp(d.lvl) * (1 + bonus(c, "arrullo")))} de experiencia y 25% de salud</span>
        </div>
        <button type="button" class={`btn rojo ${guide?.btn === "comer" && full5 ? "guia" : ""}`} disabled={!full5 || !canPay(c.bag, food)} onClick={() => app.do({ t: "feed" }) && snd.play("dragona")}>
          <Icon n="carne" s={20} />
          {d.out ? "Está fuera" : full5 ? "Alimentar" : dur(d.hungry - now)}
        </button>
      </div>
    ),
  };
}

/* --------------------------------------------------------------------- atalaya */

function watch(c: City): View {
  const s = app.s!;
  const now = app.now();
  return {
    body: (
      <>
        {s.incoming.length ? (
          <div class="lista">
            {s.incoming.map((m) => (
              <div key={m.id} class="renglon">
                <Cara n={m.face} s={48} c="rojo" />
                <span class="crece">
                  <b>{m.tag ? `[${m.tag}] ` : ""}{m.who}</b>
                  <small class="linea">{m.size === null ? "Tu Atalaya aún no distingue cuántos vienen." : `Vienen unos ${full(m.size)}.`}{m.dragon ? " Trae dragona." : ""}</small>
                </span>
                <b class="num">{dur(m.t1 - now)}</b>
              </div>
            ))}
          </div>
        ) : (
          <p class="vacio">Nadie viene hacia acá.</p>
        )}
        <div class="bloque">
          <Tell n="halcon">Para mandar un halcón, toca otra ciudad en el mapa. Verás qué guarda y quién la cuida.</Tell>
        </div>
        {c.shield > now ? <div class="bloque"><Tell n="escudo" c="verde">Estás en tregua: nadie puede atacarte por {dur(c.shield - now)}. Se acaba antes si atacas a otra persona.</Tell></div> : null}
      </>
    ),
    foot: <button type="button" class="btn ancho" onClick={() => nav.go("map")}><Icon n="mapa" s={20} />Ir al mapa</button>,
  };
}
