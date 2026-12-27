/** Hojas de la gente: Cordadas, charla, clasificación e informes. */
import { useEffect, useRef, useState } from "preact/hooks";
import { armyCount, BUILDINGS, LINES, STAGES, stageOf, TROOPS } from "../../core/data.ts";
import { ROLES, type CorRow, type CorView, type Msg, type RankRow, type Report } from "../../core/net.ts";
import type { BuildingId } from "../../core/types.ts";
import { caraOf } from "../../core/caras.ts";
import { app } from "../app.ts";
import { snd } from "../audio/sound.ts";
import { Icon, type IconName } from "./icons.tsx";
import { ago, Costs, dur, fmt, full, Rows, Sheet, Squad, Sure, Switch, Tell, Things } from "./kit.tsx";
import { BOONS, ITEMS } from "../../core/premios.ts";
import { advise } from "../../core/contras.ts";
import { RUINS } from "../../core/libro.ts";
import { list, Rivals, RIVALS_KEY } from "./libro.tsx";
import { nav, placeAt } from "./nav.ts";
import { Cara } from "./quien.tsx";

const who = (x: { name: string; tag?: string }): string => `${x.tag ? `[${x.tag}] ` : ""}${x.name}`;

/* --------------------------------------------------------------------- Cordada */

export function Cordada({ tab = 0 }: { tab?: number }) {
  const s = app.s!;
  return s.cor ? <Mine tab={tab} id={s.cor.id} /> : <Find tab={tab} />;
}
function Find({ tab }: { tab: number }) {
  const [l, set] = useState<CorRow[] | null>(null);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  useEffect(() => void app.op("cors").then((r) => set(r.cors ?? [])), []);
  return (
    <Sheet title="Cordadas" tabs={["Buscar", "Fundar"]} tab={tab} onTab={(i) => nav.open({ k: "cordada", tab: i })}>
      {tab === 0 ? (
        <>
          <p class="nota">Una Cordada es la gente que sube contigo: se ayudan con las obras, se mandan refuerzos y no se atacan.</p>
          <div class="lista bloque">
            {l?.map((x) => (
              <div key={x.id} class="renglon">
                <span class="sello"><Icon n="cordada" /></span>
                <span class="crece"><b>{who(x)}</b><small class="linea">{x.inv ? <b class="bueno">Aquí está {x.inv}, quien te invitó. </b> : null}{x.n} de 30 · poder {fmt(x.pow)}{x.desc ? ` · ${x.desc}` : ""}</small></span>
                <button type="button" class="btn rojo chico" onClick={() => void app.op("corJoin", { id: x.id }).then((r) => r.msg && app.toast(r.msg))}>{x.open ? "Entrar" : "Pedir"}</button>
              </div>
            ))}
            {l && !l.length ? <p class="vacio">Todavía no hay ninguna en este mundo. Funda la primera.</p> : null}
            {l ? null : <p class="vacio">Preguntando en la montaña…</p>}
          </div>
          {app.local ? null : <button type="button" class="btn claro ancho bloque" onClick={() => nav.open({ k: "invita" }, true)}><Icon n="gente" s={20} />Invitar a alguien a este mundo</button>}
        </>
      ) : (
        <form class="pila" onSubmit={(e) => { e.preventDefault(); void app.op("corNew", { name, tag }).then((r) => !r.err && (snd.play("victoria"), nav.open({ k: "cordada" }))); }}>
          <label class="pila"><b>Nombre</b><input class="campo" maxLength={24} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
          <label class="pila"><b>Siglas</b><input class="campo" maxLength={4} placeholder="De 2 a 4 letras" value={tag} onInput={(e) => setTag(e.currentTarget.value.toUpperCase())} /></label>
          <Costs c={{ com: 5000, mad: 5000 }} have={s0()} />
          <button type="submit" class="btn rojo ancho" disabled={name.trim().length < 3 || tag.trim().length < 2}>Fundar</button>
        </form>
      )}
    </Sheet>
  );
}
const s0 = () => app.city().bag;

function Mine({ tab, id }: { tab: number; id: string }) {
  const s = app.s!;
  const [v, set] = useState<CorView | null>(null);
  const [open, setOpen] = useState("");
  const load = (): void => void app.op("cor", {}, true).then((r) => r.cor && set(r.cor));
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [id]);
  const act = (op: string, b: Record<string, unknown> = {}): void => void app.op(op, b).then(load);
  const role = s.cor!.role;
  const mineAsks = v?.asks.filter((a) => a.t1 > app.now()) ?? [];
  const can = mineAsks.filter((a) => a.uid !== s.me.uid && !a.by.includes(s.me.uid));
  return (
    <Sheet title={s.cor!.name} lvl={s.cor!.tag} tabs={[["Gente", s.cor!.reqs], ["Ayuda", s.cor!.asks], "Charla"]} tab={tab} onTab={(i) => nav.open({ k: "cordada", tab: i })}
      foot={tab === 1 ? <button type="button" class="btn verde ancho" disabled={!can.length} onClick={() => void app.op("corHelp").then((r) => { if (r.helped) app.toast(`Echaste ${r.helped === 1 ? "una mano" : `${r.helped} manos`}.`, "gold"); load(); })}><Icon n="mano" s={20} />{can.length ? `Ayudar a ${can.length}` : "Nadie necesita manos ahora"}</button> : undefined}
    >
      {tab === 2 ? <Chat ch="c" /> : !v ? <p class="vacio">Un momento…</p> : tab === 1 ? (
        <div class="lista">
          {mineAsks.map((a) => (
            <div key={a.id} class="renglon">
              <span class="sello"><Icon n="martillo" /></span>
              <span class="crece"><b>{a.uid === s.me.uid ? "Tu obra" : a.name}</b><small class="linea">{BUILDINGS[a.what as BuildingId]?.name} nivel {a.l} · {a.by.length} de 10 manos</small></span>
              <span class="num">{dur(a.t1 - app.now())}</span>
            </div>
          ))}
          {mineAsks.length ? null : <p class="vacio">Cuando alguien pida ayuda con una obra, aparece aquí. Ayudar te deja comida y madera.</p>}
        </div>
      ) : (
        <>
          {v.desc ? <p class="nota">{v.desc}</p> : null}
          {role >= 1 && v.req.length ? (
            <div class="bloque lista">
              <h3>Quieren entrar</h3>
              {v.req.map((x) => (
                <div key={x.uid} class="renglon">
                  <Cara n={caraOf(x.uid, x.face)} />
                  <span class="crece"><b>{x.name}</b><small class="linea">Poder {fmt(x.pow)}</small></span>
                  <button type="button" class="mm" aria-label={`Rechazar a ${x.name}`} onClick={() => act("corAnswer", { uid: x.uid, yes: false })}><Icon n="no" s={18} /></button>
                  <button type="button" class="mm" aria-label={`Aceptar a ${x.name}`} onClick={() => act("corAnswer", { uid: x.uid, yes: true })}><Icon n="si" s={18} /></button>
                </div>
              ))}
            </div>
          ) : null}
          <div class="bloque lista">
            {[...v.mem].sort((a, b) => b.role - a.role || b.pow - a.pow).map((m) => (
              <div key={m.uid} class="carta sin">
                <button type="button" class="renglon" aria-expanded={open === m.uid} onClick={() => setOpen(open === m.uid ? "" : m.uid)}>
                  <Cara n={caraOf(m.uid, m.face)} c={m.role === 2 ? "oro" : m.role ? "verde" : ""} />
                  <span class="crece"><b>{m.name}</b><small class="linea">{ROLES[m.role]} · {ago(m.seen)}</small></span>
                  <span class="num">{fmt(m.pow)}</span>
                </button>
                {open === m.uid && m.uid !== s.me.uid ? (
                  <div class="botones bajo">
                    <button type="button" class="btn claro chico" onClick={() => void nav.meet({ uid: m.uid })}><Icon n="mapa" s={18} />Ver su ciudad</button>
                    {role === 2 ? <button type="button" class="btn claro chico" onClick={() => act("corRole", { uid: m.uid, role: m.role ? 0 : 1 })}>{m.role ? "Quitar rango" : "Hacer oficial"}</button> : null}
                    {role === 2 ? <Sure c="chico" ask="¿Pasar la guía?" go={() => act("corRole", { uid: m.uid, role: 2 })}>Que guíe</Sure> : null}
                    {role > m.role ? <Sure c="chico" ask="¿Sacar?" go={() => act("corLeave", { uid: m.uid })}>Sacar</Sure> : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          {app.local ? null : <button type="button" class="btn verde ancho bloque" onClick={() => nav.open({ k: "invita" }, true)}><Icon n="gente" s={20} />Invitar a alguien</button>}
          {role === 2 ? <Edit v={v} save={(desc, o) => act("corEdit", { desc, open: o })} /> : null}
          <div class="bloque"><Sure ask="¿Salir de la Cordada?" go={() => void app.op("corLeave").then(() => nav.open({ k: "cordada" }))}>Salir de la Cordada</Sure></div>
        </>
      )}
    </Sheet>
  );
}
function Edit({ v, save }: { v: CorView; save: (d: string, o: boolean) => void }) {
  const [d, set] = useState(v.desc);
  return (
    <form class="bloque carta pila" onSubmit={(e) => { e.preventDefault(); save(d, v.open); }}>
      <Switch on={v.open} set={(o) => save(d, o)}>Cualquiera puede entrar</Switch>
      <div class="escribe">
        <input class="campo" maxLength={160} placeholder="Qué buscan, a qué hora juegan" value={d} aria-label="Descripción" onInput={(e) => set(e.currentTarget.value)} />
        <button type="submit" class="mm" aria-label="Guardar descripción"><Icon n="si" s={20} /></button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------------- charla */

/** Lo que ya se tenía más lo que acaba de llegar, sin repetir. */
function joined(old: Msg[] | null, add: Msg[]): Msg[] {
  if (!old) return add;
  const had = new Set(old.map((m) => m.id));
  const more = add.filter((m) => !had.has(m.id));
  return more.length ? [...old, ...more].slice(-90) : old;
}
export const Charla = () => <Sheet title="Charla del mundo"><Chat ch="w" /></Sheet>;
function Chat({ ch }: { ch: "w" | "c" }) {
  const s = app.s!;
  const [l, set] = useState<Msg[] | null>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  const last = l?.[l.length - 1];
  const at = useRef(0);
  at.current = last?.t ?? 0;
  useEffect(() => {
    let live = true;
    let i = 0;
    // de costumbre se pide solo lo nuevo; cada dos minutos, todo, por si algún mensaje se quitó
    const load = (all: boolean): void => {
      const since = all ? 0 : at.current;
      void app.op("chat", { ch, since }, true).then((r) => live && r.chat && set((old) => joined(since ? old : null, r.chat!)));
    };
    load(true);
    const t = setInterval(() => {
      i++;
      if (!app.idle() || i % 9 === 0) load(i % 24 === 0);
    }, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [ch]);
  useEffect(() => {
    const b = box.current?.closest(".cuerpo");
    if (!b || !last) return;
    // quien está leyendo lo de arriba no pierde su lugar cuando alguien escribe
    if (!seen.current || last.uid === s.me.uid || b.scrollHeight - b.scrollTop - b.clientHeight < 240) b.scrollTop = b.scrollHeight;
    seen.current = true;
  }, [last?.id]);
  const say = (e: Event): void => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    void app.op("say", { ch, text: t, since: at.current }).then((r) => (r.chat ? set((old) => joined(old, r.chat!)) : setText(t)));
  };
  return (
    <div class="charla" ref={box}>
      {l && !l.filter((m) => !s.me.mute.includes(m.uid)).length ? <p class="vacio">Nadie ha dicho nada todavía.</p> : null}
      {l?.filter((m) => !s.me.mute.includes(m.uid)).map((m) => (
        <div key={m.id} class={`mensaje ${m.uid === s.me.uid ? "mio" : ""}`} onClick={() => m.uid !== s.me.uid && setOpen(open === m.id ? "" : m.id)}>
          {m.uid === s.me.uid ? null : <span class="quien"><Cara n={caraOf(m.uid, m.face)} s={30} />{who(m)}<time>{ago(m.t)}</time></span>}
          {m.text}
          {open === m.id ? (
            <span class="botones bajo">
              <button type="button" class="btn claro chico" onClick={() => void nav.meet({ uid: m.uid })}>Ver su ciudad</button>
              <button type="button" class="btn claro chico" onClick={() => void app.op("flag", { id: m.id }).then(() => app.toast("Gracias. Lo vamos a revisar."))}>Reportar</button>
              <button type="button" class="btn claro chico" onClick={() => void app.op("mute", { uid: m.uid, on: true })}>Silenciar</button>
            </span>
          ) : null}
        </div>
      ))}
      <form class="escribe pegado" onSubmit={say}>
        <input class="campo" maxLength={220} placeholder="Escribe algo" value={text} aria-label="Mensaje" onInput={(e) => setText(e.currentTarget.value)} />
        <button type="submit" class="mm" aria-label="Enviar" disabled={!text.trim()}><Icon n="enviar" s={20} /></button>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------- invitación */

/** El enlace que trae a alguien a este mismo mundo. */
export function Invita() {
  const url = app.link();
  const [ok, set] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      set(true);
    } catch {
      // sin permiso para copiar: se deja marcado para que lo copie la persona
      box.current?.select();
      app.toast("Mantén presionado el enlace para copiarlo.");
    }
  };
  const share = (): void => void navigator.share({ title: "Fogaril", text: "Sube a mi montaña. Aquí te guardo lugar:", url }).catch(() => undefined);
  return (
    <Sheet title="Invitar" foot={"share" in navigator ? <button type="button" class="btn rojo ancho" onClick={share}><Icon n="enviar" s={20} />Compartir enlace</button> : <button type="button" class="btn rojo ancho" onClick={() => void copy()}><Icon n={ok ? "si" : "copiar"} s={20} />{ok ? "Copiado" : "Copiar enlace"}</button>}>
      <div class="pila">
        <p>Quien abra este enlace llega a <b>{app.s!.world.name}</b>, tu mismo mundo. Si estás en una Cordada, la va a ver hasta arriba de la lista.</p>
        <div class="fila">
          <input ref={box} class="campo crece" readOnly value={url} aria-label="Enlace para invitar" onFocus={(e) => e.currentTarget.select()} />
          <button type="button" class="mm" aria-label="Copiar enlace" onClick={() => void copy()}><Icon n={ok ? "si" : "copiar"} s={20} /></button>
        </div>
        <Tell n="info">Cada mundo tiene lugares contados. Cuando el tuyo se llene, el enlace lleva a otro.</Tell>
      </div>
    </Sheet>
  );
}

/* --------------------------------------------------------------- clasificación */

export function Rango() {
  const s = app.s!;
  const [t, setT] = useState(0);
  const [v, set] = useState<{ rank: RankRow[]; cors: CorRow[] } | null>(null);
  useEffect(() => void app.op("rank").then((r) => set({ rank: r.rank ?? [], cors: r.cors ?? [] })), []);
  const rows = v ? (t ? v.cors.map((x) => ({ id: x.id, name: who(x), val: x.pow, note: `${x.n} personas`, me: x.id === s.cor?.id, face: -1 })) : v.rank.map((x) => ({ id: x.uid, name: who(x), val: x.val, note: `Fortaleza ${x.fort}`, me: x.uid === s.me.uid, face: x.face }))) : [];
  return (
    <Sheet title="Clasificación" tabs={["Ciudades", "Cordadas"]} tab={t} onTab={setT}>
      <div class="lista">
        {rows.map((x, i) => (
          <button key={x.id} type="button" class={`renglon ${x.me ? "elegido" : ""}`} disabled={!!t} onClick={() => void nav.meet({ uid: x.id })}>
            <span class={`sello ${i < 3 ? "oro" : ""}`}><b class="num">{i + 1}</b></span>
            {x.face < 0 ? null : <Cara n={x.face} s={44} />}
            <span class="crece"><b>{x.name}</b><small class="linea">{x.note}</small></span>
            <b class="num">{fmt(x.val)}</b>
            {t ? null : <Icon n="der" s={18} />}
          </button>
        ))}
        {v && !rows.length ? <p class="vacio">Aquí no hay nadie todavía.</p> : null}
        {v ? null : <p class="vacio">Contando…</p>}
      </div>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- informes */

const ICON: Record<Report["k"], [IconName, string]> = { win: ["espada", "oro"], lose: ["alto", "rojo"], def: ["escudo", "verde"], saqueo: ["alto", "rojo"], halcon: ["halcon", "verde"], marea: ["marea", ""], nacar: ["perla", "verde"], nota: ["info", ""] };
export const storyOf = (t = ""): string => (t.startsWith("ruina:") ? RUINS[Number(t.slice(6)) % RUINS.length]! : t === "luz" ? "La torre volvió a encenderse. Desde tu ciudad se ve." : t === "win" || t === "lose" ? "" : t);
const headOf = (r: Report): string => {
  const win = r.k === "win" || r.text === "win" || r.k === "def";
  if (r.k === "halcon") return `Halcón a ${r.title}`;
  if (r.k === "win" || r.k === "lose") return `${win ? "Victoria" : "Derrota"} en ${r.title}`;
  if (r.k === "marea") return `${r.title}: ${win ? "resististe" : "no aguantó"}`;
  if (r.k === "saqueo") return `${r.title} te saqueó`;
  if (r.k === "def") return `Aguantaste a ${r.title}`;
  return r.title;
};
/** Lo que pasó en una pelea: quién cayó, quién se salva y qué traen. */
export function Toll({ r }: { r: Report }) {
  const dead = armyCount(r.dead ?? {});
  const hurt = armyCount(r.hurt ?? {});
  const lost = r.k === "lose" || (r.k === "marea" && r.text === "lose");
  const best = lost && r.foe ? advise(r.foe).slice(0, 2) : [];
  return (
    <div class="pila">
      {storyOf(r.text) ? <p>{storyOf(r.text)}</p> : null}
      {r.sent && armyCount(r.sent) ? <div><b>{r.k === "def" || r.k === "saqueo" ? "Defendieron" : r.dead ? "Pelearon" : "Llegaron"}</b><Squad a={r.sent} dead={r.dead} hurt={r.hurt} /></div> : null}
      {r.ally && armyCount(r.ally) ? <div><b>Quienes te ayudaron</b><Squad a={r.ally} dead={r.allyDead} /></div> : null}
      {r.foe && armyCount(r.foe) ? <div><b>Enfrente</b><Squad a={r.foe} dead={r.foeDead} /></div> : null}
      {lost && best.length ? <Tell n="ojo" c="oro">Contra ellos sirven más: {list(best.map((u) => TROOPS[u].name.toLowerCase()))}. O los arqueros justos, que el pronóstico te dice cuántos son.</Tell> : null}
      {dead || hurt ? <Tell n="cruz" c={dead ? "rojo" : ""}>{dead ? `Cayeron ${full(dead)}. ` : ""}{hurt ? `A la Enfermería llegaron ${full(hurt)}.` : ""}</Tell> : null}
      {r.loot && Object.keys(r.loot).length ? <div class="fila entre"><b>{r.k === "saqueo" ? "Se llevaron" : "Botín"}</b><Costs c={r.loot} /></div> : null}
      {r.it ? <div class="fila entre"><b>Y además</b><Things it={r.it} /></div> : null}
      <Rows l={[!!r.xp && ["Experiencia", `+${full(r.xp)}`], !!r.dmg && ["Daño a Nácar", full(r.dmg)], r.dragon !== undefined && ["Salud de tu dragona", `${Math.round(r.dragon * 100)}%`]]} />
    </div>
  );
}
export function Informes({ id }: { id?: string | undefined }) {
  const [l, set] = useState<Report[] | null>(null);
  useEffect(() => void app.op("reports").then((r) => set(r.reports ?? [])), [id]);
  const r = id ? l?.find((x) => x.id === id) : undefined;
  if (r) {
    const y = r.spy;
    return (
      <Sheet
        title={headOf(r)}
        foot={
          r.replay || r.at ? (
            <div class="botones">
              {r.at ? <button type="button" class="btn claro" onClick={() => nav.site(...r.at!)}><Icon n="mapa" s={20} />Ver en el mapa</button> : null}
              {r.replay ? <button type="button" class="btn rojo" onClick={() => void app.op("replay", { id: r.id }).then((x) => x.cfg && nav.watch(x.cfg, x.orders ?? [], r.title, r.at && r.k !== "marea" ? placeAt(...r.at) : "puerta"))}><Icon n="play" s={20} />Ver la pelea</button> : null}
            </div>
          ) : undefined
        }
      >
        {r.face === undefined ? <p class="nota chica">{ago(r.t)}</p> : <div class="fila"><Cara n={r.face} s={56} c={ICON[r.k][1]} /><p class="nota chica">{ago(r.t)}</p></div>}
        {y ? (
          <div class="pila bloque">
            {r.text ? <Tell n="ojo">{r.text}</Tell> : null}
            <div><b>En sus almacenes</b><Costs c={y.bag} /><p class="nota chica">Tiene a salvo {full(y.safe)} de cada uno.</p></div>
            {y.troops ? <div class="pila"><b>En casa</b><Rivals a={y.troops} />{armyCount(y.troops) ? <p class="nota chica">{RIVALS_KEY}</p> : null}</div> : null}
            {y.dragon ? <Tell n="dragona">{STAGES[stageOf(y.dragon.lvl)]!.name} de nivel {y.dragon.lvl}{y.dragon.line ? `, ${LINES[y.dragon.line].name.toLowerCase()}` : ""}. {y.dragon.home ? "Está en su nido." : "Anda fuera."}</Tell> : null}
            {y.boon?.map((b) => <Tell key={b} n="alto" c="oro">{ITEMS[b].name}: {b === "temple" ? `quienes defienden aguantan ${BOONS.temple.per * 100}% más.` : b === "filo" ? `su tropa pega ${BOONS.filo.per * 100}% más.` : b === "cosecha" ? "sus almacenes se llenan más rápido." : "sus ejércitos van y vienen más rápido."}</Tell>)}
            {y.b ? <Rows l={(Object.keys(y.b) as BuildingId[]).filter((b) => y.b![b]).map((b) => [BUILDINGS[b].name, `Nivel ${y.b![b]}`])} /> : null}
          </div>
        ) : (
          <div class="bloque"><Toll r={r} /></div>
        )}
      </Sheet>
    );
  }
  return (
    <Sheet title="Informes">
      <div class="lista">
        {l?.map((x) => (
          <button key={x.id} type="button" class="renglon" onClick={() => nav.open({ k: "informes", id: x.id }, true)}>
            {x.face === undefined ? <span class={`sello ${x.k === "marea" ? (x.text === "win" ? "oro" : "rojo") : ICON[x.k][1]}`}><Icon n={ICON[x.k][0]} /></span> : <Cara n={x.face} c={ICON[x.k][1]} />}
            <span class="crece"><b>{headOf(x)}</b><small class="linea">{ago(x.t)}{x.loot ? ` · botín ${fmt(Object.values(x.loot).reduce((a, b) => a + (b ?? 0), 0))}` : ""}</small></span>
            {x.seen ? null : <span class="aviso num quieto">!</span>}
          </button>
        ))}
        {l && !l.length ? <p class="vacio">Todavía no hay nada que contar.</p> : null}
        {l ? null : <p class="vacio">Abriendo el libro…</p>}
      </div>
    </Sheet>
  );
}
