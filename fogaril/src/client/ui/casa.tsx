/** Hojas de la casa: puerta, Marea, encargos, bolsa, ajustes y el menú de Más. */
import { useEffect, useMemo, useState } from "preact/hooks";
import { forecast } from "../../core/battle.ts";
import { CARAS } from "../../core/caras.ts";
import { capOf, rate, vaultOf } from "../../core/city.ts";
import { COIN_NAME, FORM_IDS, FORMS, RES } from "../../core/data.ts";
import { DAILY, dailyAt, dailyDone, goalText, questAt, QUESTS } from "../../core/quests.ts";
import { canFly, tideCfg, tideFoe, tideGift, tideXp } from "../../core/war.ts";
import type { FormId } from "../../core/types.ts";
import type { Forecast } from "../../core/battle.ts";
import { app } from "../app.ts";
import { snd } from "../audio/sound.ts";
import { stage } from "../stage.ts";
import { Icon, type IconName } from "./icons.tsx";
import { Bar, CoinPic, Costs, dur, full, ItemPic, pct, Rows, Sheet, Sure, Switch, Tell, Things } from "./kit.tsx";
import { newPages, Rivals } from "./libro.tsx";
import { follow, hint, leads, nav, type Panel } from "./nav.ts";
import { Cara } from "./quien.tsx";
import { canSpin, wheelOpen } from "./timon.tsx";
import { live, tideItems } from "../../core/premios.ts";

export function Forms({ v, set }: { v: FormId; set: (f: FormId) => void }) {
  return (
    <>
      <div class="opciones" role="group" aria-label="Formación">
        {FORM_IDS.map((f) => (
          <button key={f} type="button" class={`opcion ${f === v ? "on" : ""}`} aria-pressed={f === v} onClick={() => set(f)}>
            <Icon n={f} s={24} />
            {FORMS[f].name}
          </button>
        ))}
      </div>
      <p class="nota chica">{FORMS[v].desc}</p>
    </>
  );
}
/** Pronóstico en una línea: qué pasa y quién no vuelve. */
export function Omen({ f, safe }: { f: Forecast; safe?: boolean }) {
  const n = Object.values(f.dead).reduce((s, x) => s + (x ?? 0), 0);
  if (!f.win) return <Tell n="alto" c="rojo">{safe ? "Así pierdes, aunque aquí nadie muere de verdad." : "Así pierdes y no vuelve nadie."}</Tell>;
  return n ? <Tell n="info" c="oro">Ganas, pero caen {full(n)} ({pct(f.loss)} de tu fuerza).</Tell> : <Tell n="si" c="verde">Ganas y vuelven todos.</Tell>;
}

/** Pide la batalla en casa y la abre. */
async function meet(w: "puerta" | "marea", form: FormId, dragon: boolean, alone: boolean): Promise<void> {
  const r = await app.op("home", { w, form, dragon });
  if (!r.ticket) return;
  if (!alone) return nav.start(r.ticket);
  await solo(r.ticket.id);
}
/** Deja que la dragona pelee sin que nadie la dirija y muestra el informe. */
export async function solo(id: string): Promise<void> {
  const r = await app.op("fight", { id, orders: null });
  if (!r.report) return;
  snd.play(r.win ? "victoria" : "derrota");
  nav.open({ k: "informes", id: r.report.id });
}

export function Puerta() {
  const c = app.city();
  const n = c.troops.recluta ?? 0;
  const [busy, set] = useState(false);
  const ok = c.dragon.born && n >= 10;
  return (
    <Sheet
      title="Están en la puerta" short
      foot={
        <button type="button" class={`btn rojo ancho ${ok ? "guia" : ""}`} disabled={!ok || busy} onClick={() => (set(true), void meet("puerta", "muro", true, false).finally(() => set(false)))}>
          <Icon n="espada" s={20} />
          Salir a pelear
        </button>
      }
    >
      <p>Los ahogados subieron por el camino viejo. Tus reclutas aguantan al frente y {c.dragon.name} hace el resto, pero tú le dices dónde soplar.</p>
      <div class="bloque"><Rows l={[["Reclutas en casa", full(n)], ["Vienen", "Unos cincuenta ahogados"]]} /></div>
      {ok ? <div class="bloque"><Tell n="corazon" c="verde">En esta primera pelea nadie muere. Equivócate con confianza.</Tell></div> : <div class="bloque"><Tell n="candado" c="rojo">{c.dragon.born ? "Necesitas al menos diez reclutas." : "Primero despierta a tu dragona."}</Tell></div>}
    </Sheet>
  );
}

export function Tide() {
  const s = app.s!;
  const c = s.city;
  const now = app.now();
  const n = c.tide.best + 1;
  const fly = canFly(c);
  const [form, setForm] = useState<FormId>("abanico");
  const [want, setWant] = useState(true);
  const [busy, set] = useState(false);
  const dragon = want && fly;
  const f = useMemo(() => (c.b.fortaleza >= 4 ? forecast(tideCfg(s.world.seed, c, n, form, dragon)) : null), [JSON.stringify(c.troops), form, dragon, n, c.b.muralla, c.dragon.lvl, live(c, "filo"), live(c, "temple")]);
  if (c.b.fortaleza < 4) return <Tell n="candado">La Marea empieza a subir cuando tu Fortaleza llega al nivel 4.</Tell>;
  const wait = c.tide.next - now;
  const go = (alone: boolean): void => {
    set(true);
    void meet("marea", form, dragon, alone).finally(() => set(false));
  };
  return (
    <div class="pila">
      <p class="nota">De noche la Bruma sube con todo lo que se ahogó. Cada Marea trae más. {c.tide.best ? `Llevas ${c.tide.best} resistidas.` : ""}</p>
      <div class="carta pila">
        <b>Marea {n}</b>
        <Rivals a={tideFoe(n).total} />
        <div class="fila entre"><Costs c={tideGift(n)} /><span class="nota num exp">+{full(tideXp(n))} exp.</span></div>
        {tideItems(n).llave ? <Things it={tideItems(n)} /> : null}
      </div>
      <Forms v={form} set={setForm} />
      <Switch on={dragon} set={setWant} off={!fly}>{fly ? `${c.dragon.name} sale a pelear` : `${c.dragon.name} tiene que descansar`}</Switch>
      {f ? <Omen f={f} /> : null}
      <p class="nota chica">Si la dirige tu mano, el resultado puede ser mejor.</p>
      {wait > 0 ? (
        <Tell n="reloj">La siguiente sube en {dur(wait)}.</Tell>
      ) : (
        <div class="botones">
          <button type="button" class="btn claro" disabled={busy} onClick={() => go(true)}>Que peleen solos</button>
          <button type="button" class="btn rojo" disabled={busy} onClick={() => go(false)}>Dirigir la defensa</button>
        </div>
      )}
    </div>
  );
}
export const Marea = () => <Sheet title="La Marea"><Tide /></Sheet>;

export function Encargos() {
  const c = app.city();
  const h = hint();
  return (
    <Sheet title="Encargos">
      {h ? (
        <div class="carta pila">
          <b>{h.q.name}</b>
          <p>{h.q.say}</p>
          <Goal a={questAt(c, h.q.goal)} t={goalText(h.q.goal)} />
          <Costs c={h.q.gift} />
          {h.q.it ? <Things it={h.q.it} /> : null}
          {h.done ? (
            <button type="button" class="btn oro ancho guia" onClick={() => { if (app.do({ t: "quest" })) { nav.talk = true; snd.play("moneda"); nav.close(); nav.talk = true; nav.poke(); } }}>Cobrar</button>
          ) : (
            <button type="button" class="btn rojo ancho" onClick={follow}>Llévame</button>
          )}
        </div>
      ) : (
        <p class="vacio">Yesca ya no tiene nada más que pedirte. Por ahora.</p>
      )}
      <div class="bloque">
        <h3>De hoy</h3>
        <div class="lista">
          {DAILY(c).map((d, i) => {
            const ok = c.day.ok[i];
            const done = dailyDone(c, d);
            return (
              <div key={d.name} class="carta pila">
                <Goal a={[dailyAt(c, d), d.n]} t={d.name} />
                <div class="fila entre">
                  <Costs c={d.gift} />
                  <button type="button" class={`btn chico ${done && !ok ? "oro" : "claro"}`} disabled={ok || !done} onClick={() => app.do({ t: "daily", i }) && snd.play("moneda")}>{ok ? "Cobrado" : "Cobrar"}</button>
                </div>
              </div>
            );
          })}
        </div>
        {wheelOpen(c) ? (
          <div class="renglon bloque">
            <ItemPic id="llave" s={34} />
            <span class="crece"><b>{c.day.ok.every(Boolean) ? "Ya ganaste la llave de hoy" : "Cobra los tres y te llevas una llave"}</b><small class="linea">{c.day.ok.every(Boolean) ? "Mañana hay otros tres encargos." : "Con ella abres un cofre hundido."}</small></span>
            <b class="num">{c.day.ok.filter(Boolean).length}/3</b>
          </div>
        ) : null}
      </div>
      <p class="nota chica bloque">Encargo {Math.min(c.quest + 1, QUESTS.length)} de {QUESTS.length}.</p>
    </Sheet>
  );
}
function Goal({ a: [x, n], t }: { a: [number, number]; t: string }) {
  return <><span>{t}</span>{n > 1 ? <Bar v={x / n} text={`${full(Math.min(x, n))} de ${full(n)}`} c={x >= n ? "verde" : ""} /> : null}</>;
}

export function Bolsa() {
  const c = app.city();
  const cap = capOf(c);
  return (
    <Sheet title="Lo que tienes">
      <div class="lista">
        {RES.map((r) => (
          <div key={r} class="renglon">
            <CoinPic c={r} s={34} />
            <span class="crece">
              <b>{COIN_NAME[r]}</b> <small class="num">+{full(rate(c, r))} por hora</small>
              <Bar v={c.bag[r] / cap} c={c.bag[r] >= cap ? "roja" : ""} text={`${full(c.bag[r])} de ${full(cap)}`} />
            </span>
          </div>
        ))}
        <div class="renglon">
          <CoinPic c="asc" s={34} />
          <span class="crece"><b>Ascuas</b><small class="linea">Terminan esperas en el acto. Se ganan jugando; no se venden.</small></span>
          <b class="num">{full(c.bag.asc)}</b>
        </div>
      </div>
      <div class="bloque"><Tell n="candado">De cada recurso, {full(vaultOf(c))} están a salvo: ningún saqueo los toca. Sube el Almacén para guardar más.</Tell></div>
    </Sheet>
  );
}

export function Mas() {
  const s = app.s!;
  const h = hint();
  const daily = DAILY(s.city).filter((d, i) => !s.city.day.ok[i] && dailyDone(s.city, d)).length;
  const L: [IconName, string, string, Panel, number][] = [
    ["fogaril", "Encargos", "Lo que pide Yesca y los tres de hoy", { k: "encargos" }, daily],
    ["libro", "El libro de Yesca", "La historia, las criaturas y quién le gana a quién", { k: "libro" }, newPages()],
    ["informe", "Informes", "Batallas, halcones y avisos", { k: "informes" }, s.unread],
    ...(wheelOpen(s.city) ? ([["timon", "Timón y cofres", canSpin() ? "Hoy todavía no lo giras" : s.city.it.llave ? `Tienes ${s.city.it.llave === 1 ? "una llave" : `${full(s.city.it.llave)} llaves`}` : "Una vuelta al día y lo que devuelve la Marea", { k: "timon", tab: canSpin() ? 0 : s.city.it.llave ? 1 : 2 }, canSpin() ? 1 : 0]] as [IconName, string, string, Panel, number][]) : []),
    ["marea", "La Marea", s.city.b.fortaleza < 4 ? "Se abre con la Fortaleza en nivel 4" : `La próxima es la ${s.city.tide.best + 1}`, { k: "marea" }, 0],
    ["perla", "Nácar", s.boss.awake ? `Despierta: le queda el ${pct(s.boss.hp / s.boss.max)}` : "Duerme en el fondo", { k: "nacar" }, 0],
    ["trofeo", "Clasificación", "Las ciudades y Cordadas con más poder", { k: "rango" }, 0],
    ["chat", "Charla del mundo", s.world.name, { k: "charla" }, 0],
    ...(app.local ? [] : ([["gente", "Invitar", "Que alguien más suba a tu mismo mundo", { k: "invita" }, 0]] as [IconName, string, string, Panel, number][])),
    ["ajustes", "Ajustes", "Sonido, nombre y cuenta", { k: "ajustes" }, 0],
  ];
  return (
    <Sheet title="Más">
      <button type="button" class="renglon soy" onClick={() => nav.open({ k: "personaje" }, true)}>
        <Cara n={s.me.face} s={64} />
        <span class="crece"><b>{s.me.name}</b><small class="linea">{CARAS[s.me.face]!.name}{s.cor ? ` · ${s.cor.name}` : ""}</small></span>
        <span class="nota chica">Cambiar</span>
        <Icon n="der" s={18} />
      </button>
      <div class="lista">
        {L.map(([n, t, d, p, c]) => (
          <button key={t} type="button" class={`renglon ${leads(h) && h!.btn === p.k ? "guia" : ""}`} onClick={() => nav.open(p, true)}>
            <span class="sello"><Icon n={n} /></span>
            <span class="crece"><b>{t}</b><small class="linea">{d}</small></span>
            {c ? <span class="aviso num quieto">{c}</span> : null}
            <Icon n="der" s={18} />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function Ajustes() {
  const s = app.s!;
  const [vol, setVol] = useState({ ...snd.vol });
  const [eco, setEco] = useState(stage.saver);
  const [name, setName] = useState(s.me.name);
  const [pass, setPass] = useState("");
  const [code, setCode] = useState("");
  useEffect(() => setName(s.me.name), [s.me.name]);
  const put = (k: "m" | "s", v: number): void => {
    snd.set(k, v);
    setVol({ ...snd.vol });
  };
  return (
    <Sheet title="Ajustes">
      <div class="pila">
        {([["m", "Música", "musica"], ["s", "Efectos", "sonido"]] as ["m" | "s", string, IconName][]).map(([k, t, n]) => (
          <label key={k} class="fila">
            <Icon n={vol[k] ? n : "mudo"} />
            <span class="rotulo">{t}</span>
            <input class="crece" type="range" min={0} max={100} value={vol[k] * 100} style={{ "--p": pct(vol[k]) }} onInput={(e) => put(k, Number(e.currentTarget.value) / 100)} />
          </label>
        ))}
        <Switch on={eco} set={(v) => { stage.saver = v; setEco(v); }}>Ahorrar batería<small class="linea">Baja la nitidez y el movimiento.</small></Switch>
      </div>
      <form class="bloque" onSubmit={(e) => { e.preventDefault(); void app.op("name", { name }).then((r) => !r.err && app.toast("Listo, así te verán.")); }}>
        <h3>Tu nombre</h3>
        <div class="escribe">
          <input class="campo" maxLength={18} value={name} aria-label="Tu nombre" onInput={(e) => setName(e.currentTarget.value)} />
          <button type="submit" class="mm" aria-label="Guardar nombre" disabled={name === s.me.name}><Icon n="si" s={20} /></button>
        </div>
      </form>
      {app.local ? (
        <div class="bloque"><Tell n="info">Esta es una práctica sin conexión. Se guarda solo en este navegador y no aparece en el mundo de los demás.</Tell></div>
      ) : (
        <form class="bloque pila" onSubmit={(e) => { e.preventDefault(); void app.op("protect", { pass }).then((r) => { if (r.code) { setCode(r.code); setPass(""); } }); }}>
          <h3>{s.me.safe ? "Cambiar contraseña" : "Protege tu cuenta"}</h3>
          <p class="nota chica">Con tu nombre y una contraseña entras desde cualquier teléfono o computadora, y tu ciudad no se borra aunque tardes en volver.</p>
          <div class="escribe">
            <input class="campo" type="password" autocomplete="new-password" minLength={6} placeholder="Al menos 6 caracteres" value={pass} aria-label="Contraseña nueva" onInput={(e) => setPass(e.currentTarget.value)} />
            <button type="submit" class="mm" aria-label="Guardar contraseña" disabled={pass.length < 6}><Icon n="si" s={20} /></button>
          </div>
          {code ? <Tell n="candado" c="oro">Tu código de rescate es <b class="num copiable">{code}</b>. Anótalo: es la única forma de volver si olvidas la contraseña.</Tell> : null}
        </form>
      )}
      <button type="button" class="btn claro chico ancho bloque" onClick={() => nav.open({ k: "reglas" }, true)}>Privacidad y reglas</button>
      <div class="bloque botones">
        <Sure ask={app.local ? "¿Borrar la práctica?" : s.me.safe ? "¿Salir?" : "Sin contraseña la pierdes. ¿Salir?"} go={() => void app.op("logout", {}, true).then(() => app.leave())}>Salir</Sure>
        {app.local ? null : <Sure ask="Se borra para siempre. ¿Seguro?" go={() => void app.op("erase").then((r) => r.bye && app.leave())}>Borrar cuenta</Sure>}
      </div>
    </Sheet>
  );
}
