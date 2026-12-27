/** Hojas del mapa: qué hay en una celda, a quién mandas, tus ejércitos, el buscador y Nácar. */
import { useEffect, useMemo, useState } from "preact/hooks";
import { forecast, type BattleCfg, type Forecast } from "../../core/battle.ts";
import { bonus, litBonus, litFull, newCity, power, roomMax, roomUsed } from "../../core/city.ts";
import { advise } from "../../core/contras.ts";
import { armyCount, COIN_NAME, isTroop, marchMax, TROOP_IDS, TROOPS } from "../../core/data.ts";
import { dist, key } from "../../core/hex.ts";
import type { MarchKind, Report } from "../../core/net.ts";
import type { Army, City, FormId, TroopId, UnitId } from "../../core/types.ts";
import { BOONS, haste, live } from "../../core/premios.ts";
import { bossCfg, BOSS_SPARE, canFly, garrisonCfg, guard, home as atHome, loadOf, mySide, pvpCfg, ruinGift, siteCfg, siteLoot, siteXp } from "../../core/war.ts";
import { BOSS_MARCH, inReach, marchSecs, reachOf, scoutSecs, siteAt, type Site } from "../../core/world.ts";
import { NO_MODS } from "../../core/battle.ts";
import { bagSum } from "../../core/data.ts";
import { app } from "../app.ts";
import { ART, dragonArt, url } from "../art.ts";
import { snd } from "../audio/sound.ts";
import { Forms, Omen } from "./casa.tsx";
import { Icon } from "./icons.tsx";
import { ago, Bar, bg, cells, Costs, dur, Face, fmt, full, pct, Rows, Sheet, Slide, span, Squad, Sure, Switch, tall, Tell } from "./kit.tsx";
import { Minis, Rivals, RIVALS_KEY } from "./libro.tsx";
import { isDown, leads, map, nav, near, type Hint } from "./nav.ts";
import { Cara } from "./quien.tsx";

const SAY: Record<string, string> = {
  camp: "Los que salieron del agua y no encontraron el camino de vuelta. Guardan lo que le quitaron a otros.",
  fogaril: "Una torre con la lumbre apagada. Si la enciendes te da más de su recurso y extiende tu luz.",
  ruina: "Quedó algo arriba de la Bruma. Manda a alguien que sepa leer.",
  senorio: "Gente viva, con muralla y mala fama. Cobran por pasar.",
  galeon: "Un barco encallado en una montaña. No preguntes cómo. Adentro sigue la tripulación.",
  cumbre: "Nadie vive aquí todavía.",
};
const LIT = "Una torre encendida. A quien la cuida le da más de su recurso y le extiende la luz.";
const KIND: Record<string, string> = { camp: "Campamento", fogaril: "Fogaril", ruina: "Ruinas", senorio: "Señorío", galeon: "Galeón", nacar: "Nácar", cumbre: "Cumbre" };

export function Sitio({ q, r, h }: { q: number; r: number; h: Hint | null }) {
  const s = app.s!;
  const c = s.city;
  const now = app.now();
  const it = map.item(q, r);
  const far = dist(s.me.q, s.me.r, q, r);
  const ok = inReach(c, s.me.q, s.me.r, q, r);
  const guide = leads(h) && h!.cell?.[0] === q && h!.cell[1] === r && !h!.done;
  const art = it?.img && ART.mapa[it.img] ? url(`mapa/${it.img}`) : undefined;
  if (!it) return <Sheet title="Bruma" short><p class="vacio">Aquí no hay nada que se sostenga en pie.</p></Sheet>;
  const V = it.c;
  if (V) {
    const mine = V.uid === s.me.uid;
    const ally = !mine && !!s.cor && V.cid === s.cor.id;
    if (mine) {
      return (
        <Sheet title={s.me.name} lvl={`Fortaleza ${c.b.fortaleza}`} art={art} short foot={<button type="button" class="btn rojo ancho" onClick={() => nav.go("city")}>Entrar a mi ciudad</button>}>
          <div class="vive"><Cara n={s.me.face} s={84} c="oro" /><Rows l={[["Poder", full(power(c))], ["Tu luz llega a", cells(reachOf(c))], c.shield > now && ["Tregua", dur(c.shield - now)]]} /></div>
        </Sheet>
      );
    }
    const calm = V.shield > now;
    const fly = far <= reachOf(c) + 14;
    const hit = far <= reachOf(c) + 10;
    const spy = (): void => void app.op("send", { kind: "halcon", q, r }).then((x) => { if (x.march) { snd.play("marcha"); app.toast("El halcón ya va en camino."); nav.close(); } });
    return (
      <Sheet
        title={`${V.tag ? `[${V.tag}] ` : ""}${V.name}`} lvl={`Fortaleza ${V.fort}`} art={art} short
        foot={
          <div class="botones">
            {ally ? null : <button type="button" class={`btn verde ${guide ? "guia" : ""}`} disabled={!fly || c.b.atalaya < 1} onClick={spy}><Icon n="halcon" s={20} />Halcón</button>}
            <button type="button" class="btn rojo" disabled={ally ? false : calm || !hit} onClick={() => nav.open({ k: "marcha", q, r }, true)}><Icon n={ally ? "escudo" : "espada"} s={20} />{ally ? "Mandar refuerzo" : "Atacar"}</button>
          </div>
        }
      >
        <div class="pila">
          <div class="vive">{V.bot ? null : <Cara n={V.face} s={84} c={ally ? "verde" : "rojo"} />}<Rows l={[["Poder", V.pow ? full(V.pow) : "Sin datos"], ["Distancia", cells(far)], !ally && ["Vuelo del halcón", span(scoutSecs(far, bonus(c, "cetreria")) * 1000)]]} /></div>
          {ally ? <Tell n="cordada" c="verde">Es de tu Cordada. No se atacan entre ustedes.</Tell> : null}
          {V.bot && !ally ? <Tell n="info">Esta ciudad la gobierna el mundo, no una persona.</Tell> : null}
          {calm ? <Tell n="escudo">Está en tregua por {dur(V.shield - now)}.</Tell> : null}
          {!ally && !hit ? <Tell n="luna">Está fuera del alcance de tu luz.</Tell> : null}
          {!ally && c.b.atalaya < 1 ? <Tell n="candado">Para mandar halcones construye la Atalaya.</Tell> : null}
          {!ally && c.shield > now && !V.bot ? <Tell n="alto" c="oro">Si atacas a otra persona, se acaba tu propia tregua.</Tell> : null}
        </div>
      </Sheet>
    );
  }
  const S = it.s!;
  if (S.k === "nacar") return <Nacar />;
  // una cumbre o un fogaril lejanos pueden tener dueño: hasta que conteste el servidor no se dice que están solos
  if ((S.k === "cumbre" || S.k === "fogaril") && !map.known(q, r)) return <Sheet title={S.k === "cumbre" ? "Una cumbre" : S.name} art={art} short><p class="vacio">Mirando quién vive ahí…</p></Sheet>;
  const v = it.v;
  const down = (v?.down ?? 0) - now;
  const own = v?.own;
  const mine = own?.uid === s.me.uid;
  const friend = !!own && !mine && !!s.cor && own.cid === s.cor.id;
  const seen = S.k === "ruina" && c.ruins.includes(key(q, r));
  const calm = (v?.calm ?? 0) - now;
  const posts = s.posts.filter((p) => p.at[0] === q && p.at[1] === r);
  const lvl = S.k === "ruina" || S.k === "cumbre" ? undefined : `Nivel ${S.l}`;
  const goes = S.k !== "cumbre" && !seen && !friend && !mine;
  const loot = S.k === "ruina" ? ruinGift(c.ruins.length) : S.k === "fogaril" || S.k === "cumbre" ? null : siteLoot(S);
  const stop = !ok ? "Está fuera del alcance de tu luz. Haz crecer a tu dragona o enciende un fogaril más cerca." : down > 0 ? `Ya no queda nadie. Vuelven en ${dur(down)}.` : calm > 0 && !mine ? `Acaban de encenderlo. ${friend ? "Nadie se lo puede quitar" : "Se puede disputar"} en ${dur(calm)}.` : S.k === "fogaril" && !mine && litFull(c) ? "Tu Fortaleza ya no puede con más fogariles." : "";
  return (
    <Sheet
      title={S.name} lvl={lvl} art={art} short
      foot={
        goes ? (
          <button type="button" class={`btn rojo ancho ${guide && !stop ? "guia" : ""}`} disabled={!!stop} onClick={() => nav.open({ k: "marcha", q, r }, true)}>
            <Icon n={S.k === "ruina" ? "buscar" : S.k === "fogaril" ? "fogaril" : "espada"} s={20} />
            {S.k === "ruina" ? "Explorar" : S.k === "fogaril" ? (own ? "Quitárselo" : "Encenderlo") : "Atacar"}
          </button>
        ) : mine || friend ? (
          <div class="botones">
            {mine ? <Sure ask="¿Apagarlo?" go={() => void app.op("quench", { q, r }).then((x) => !x.err && (map.stale(), nav.close()))}>Apagar</Sure> : null}
            <button type="button" class="btn verde" disabled={!ok} onClick={() => nav.open({ k: "marcha", q, r }, true)}><Icon n="escudo" s={20} />{mine ? "Reforzar" : "Ayudar a cuidarlo"}</button>
          </div>
        ) : undefined
      }
    >
      <div class="pila">
        <p class="nota">{own ? LIT : SAY[S.k] ?? ""}</p>
        {stop ? <Tell n={down > 0 ? "reloj" : "luna"}>{stop}</Tell> : null}
        {seen ? <Tell n="si" c="verde">Ya la exploraste.</Tell> : null}
        {own ? <Tell n="fogaril" c={mine ? "oro" : friend ? "verde" : "rojo"}>{mine ? "Es tuyo." : `Lo tiene ${own.tag ? `[${own.tag}] ` : ""}${own.name}.`}</Tell> : null}
        {S.res ? <Rows l={[[`Más ${COIN_NAME[S.res].toLowerCase()} por hora`, `+${pct(litBonus(S.l))}`]]} /> : null}
        {!own && S.k !== "ruina" && S.k !== "cumbre" ? <div class="pila"><b>{S.k === "fogaril" ? "Lo cuidan" : "Quién está"}</b><Rivals a={guard(S).army} /><p class="nota chica">{RIVALS_KEY}{guard(S).wall ? " Tienen muralla: primero hay que tirarla." : ""}</p></div> : null}
        {loot && !seen ? <div class="fila entre"><Costs c={loot} />{S.k === "ruina" ? null : <span class="nota num chica exp">+{full(siteXp(S))} exp.</span>}</div> : null}
        {posts.map((p) => (
          <div key={p.id} class="pila">
            <b>{p.mine ? "Tu guardia" : `Guardia de ${p.who}`}</b>
            <Squad a={p.army} />
            {p.mine ? <button type="button" class="btn claro chico" onClick={() => void app.op("recall", { id: p.id })}>Que vuelvan</button> : null}
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------------- marcha */

/** La ciudad que alcanzó a ver un halcón, para calcular la pelea. */
function cityOf(y: NonNullable<Report["spy"]>): City {
  const c = newCity(0);
  Object.assign(c.b, y.b ?? {});
  c.troops = Object.fromEntries(Object.entries(y.troops ?? {}).filter(([u]) => isTroop(u as UnitId))) as City["troops"];
  if (y.dragon) Object.assign(c.dragon, { born: true, lvl: y.dragon.lvl, line: y.dragon.line, out: !y.dragon.home });
  for (const b of y.boon ?? []) c.boon[b] = c.t + 1;
  return c;
}
/** Quién espera del otro lado y qué tropas sirven más contra todos ellos juntos. */
function Facing({ a }: { a: Army }) {
  return (
    <div class="bloque carta enfrente">
      <b>Enfrente</b><Squad a={a} />
      <b class="si-t">Sirven más</b><Minis l={advise(a).slice(0, 4)} big />
    </div>
  );
}
/** Lo que se le haría a Nácar. */
function Hit({ f }: { f: Forecast }) {
  const n = armyCount(f.dead);
  return <Tell n="perla" c="verde">Le harías cerca de {full(f.boss)} de daño.{n ? ` Caen ${full(n)} y ${pct(BOSS_SPARE)} se salva.` : " Vuelven todos."}</Tell>;
}

const FIGHTERS = TROOP_IDS.filter((u) => u !== "porteador");
const speed = (a: Army): number => Object.keys(a).reduce((m, u) => (isTroop(u) && (a[u] ?? 0) > 0 ? Math.min(m, TROOPS[u].spd) : m), 9);

export function Marcha({ q, r, h }: { q: number; r: number; h: Hint | null }) {
  const s = app.s!;
  const c = s.city;
  const it = map.item(q, r);
  const S: Site | null = it?.c ? null : it?.s ?? null;
  const own = it?.v?.own;
  const ally = !!it?.c && !!s.cor && it.c.cid === s.cor.id;
  const home = !!own && (own.uid === s.me.uid || (!!s.cor && own.cid === s.cor.id));
  const stay = ally || home;
  const kind: MarchKind = it?.c ? (ally ? "puesto" : "ciudad") : S && S.k !== "cumbre" ? S.k : "camp";
  const fly = canFly(c) && !stay && kind !== "ruina";
  const pve = kind === "camp" || kind === "senorio" || kind === "galeon" || (kind === "fogaril" && !own);
  const [wantD, setD] = useState(kind !== "ciudad");
  const [form, setForm] = useState<FormId>("abanico");
  const [direct, setDirect] = useState(false);
  const [busy, set] = useState(false);
  const dragon = wantD && fly;
  // lo último que vio un halcón en esa ciudad
  const [spy, setSpy] = useState<Report | null | undefined>(undefined);
  useEffect(() => {
    if (kind === "ciudad") void app.op("spied", { q, r }, true).then((x) => setSpy(x.report ?? null));
  }, [q, r]);
  const seen = kind === "ciudad" && spy?.spy?.troops ? spy.spy : null;
  const foes: Army | null = stay || kind === "ruina" || !S ? seen?.troops ?? null : pve ? guard(S).army : null;
  const cfgOf = (a: Army, d: boolean): BattleCfg | null => {
    if (stay) return null;
    const me = mySide(c, a, form, d);
    if (seen) return pvpCfg(s.world.seed, me, cityOf(seen), {});
    if (!S) return null;
    if (pve) return siteCfg(s.world.seed, me, S);
    if (kind === "nacar") return bossCfg(s.world.seed, me, s.boss.mine ? s.boss.hp : 1e9, s.boss.n);
    if (kind === "fogaril") return garrisonCfg(s.world.seed, me, { army: { recluta: 14 * S.l ** 2, arquero: 9 * S.l ** 2 }, mods: NO_MODS, form: "muro", dragon: null });
    return null;
  };
  const loot = pve && S && S.k !== "fogaril" ? siteLoot(S) : null;
  /** Los que hacen falta para ganar sin bajas, y quien cargue el botín. */
  const enough = (d: boolean): Army => {
    if (!pve) return kind === "ruina" ? { [FIGHTERS.find((u) => c.troops[u]) ?? "recluta"]: Math.min(1, armyCount(c.troops)) } : {};
    const test = (a: Army): boolean => {
      const f = forecast(cfgOf(a, d)!);
      return f.win && !armyCount(f.dead);
    };
    const bows = c.troops.arquero ?? 0;
    let a: Army = {};
    if (bows && test({ arquero: bows })) {
      let lo = 1;
      let hi = bows;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (test({ arquero: m })) hi = m;
        else lo = m + 1;
      }
      a = { arquero: lo };
    } else for (const u of FIGHTERS) if (c.troops[u]) a[u] = c.troops[u]!;
    const left = loot ? bagSum(loot) - loadOf(c, a, d) : 0;
    const n = Math.min(c.troops.porteador ?? 0, Math.ceil(Math.max(0, left) / TROOPS.porteador.load));
    return n ? { ...a, porteador: n } : a;
  };
  const [army, setArmy] = useState<Army>(() => enough(dragon));
  // primero quien pelea; los porteadores al final
  const have = [...FIGHTERS, "porteador" as const].filter((u) => (c.troops[u] ?? 0) > 0);
  const fighters = armyCount(army) - (army.porteador ?? 0);
  const f: Forecast | null = useMemo(() => {
    const cfg = fighters ? cfgOf(army, dragon) : null;
    return cfg ? forecast(cfg) : null;
  }, [JSON.stringify(army), dragon, form, spy, live(c, "filo")]);
  const far = dist(s.me.q, s.me.r, q, r);
  const fast = haste(c, !!it?.c);
  const secs = (kind === "nacar" ? BOSS_MARCH : marchSecs(far, speed(army), kind === "ciudad", bonus(c, "marcha"))) * fast;
  const load = loadOf(c, army, dragon);
  const canLead = dragon && (pve || kind === "nacar" || kind === "fogaril");
  const out = s.marches.filter((m) => m.kind !== "halcon").length;
  const top = marchMax(c.b.fortaleza);
  const guide = leads(h) && h!.cell?.[0] === q && h!.cell[1] === r;
  const go = async (): Promise<void> => {
    set(true);
    const x = await app.op("send", { q, r, army, dragon, form, direct: direct && canLead, stay });
    set(false);
    if (!x.march) return;
    snd.play("marcha");
    nav.go("map");
    nav.close();
    app.toast(`Llegan en ${span(secs * 1000)}.`);
  };
  const pick = (u: TroopId, n: number): void => setArmy({ ...army, [u]: n });
  return (
    <Sheet
      title={stay ? "Mandar refuerzo" : kind === "ruina" ? "Explorar" : "¿Quién va?"} lvl={S?.l && kind !== "ruina" ? `${KIND[kind] ?? ""} ${S.l}` : undefined}
      foot={
        <div class="pila">
          {kind === "ciudad" && spy !== undefined && !seen ? <Tell n="halcon" c="oro">{spy ? "Tu halcón no alcanzó a contar a su tropa. Sube tu Atalaya o ve con cuidado." : "No sabes qué te espera ahí. Un halcón antes de atacar sale barato."}</Tell> : null}
          {!fighters && out < top && have.length ? <Tell n="bota">{dragon ? `Elige quién va con ${c.dragon.name}. Sola no pelea.` : "Elige quién va."}</Tell> : null}
          {f ? kind === "nacar" ? <Hit f={f} /> : <Omen f={f} /> : null}
          {f && seen ? <p class="nota chica">Es un cálculo con lo que tu halcón vio {ago(spy!.t)}. Desde entonces pudo cambiar.</p> : null}
          {f && kind === "fogaril" && own ? <p class="nota chica">Es un cálculo con la guardia mínima; puede haber más gente.</p> : null}
          <button type="button" class={`btn rojo ancho ${guide && f?.win ? "guia" : ""}`} disabled={busy || out >= top || !fighters} onClick={() => void go()}>
            <Icon n="bota" s={20} />
            {out >= top ? `Ya tienes fuera ${top === 1 ? "tu ejército" : `${top} ejércitos`}` : `Salir · ${dur(secs * 1000)}`}
          </button>
        </div>
      }
    >
      <div class="botones">
        {pve ? <button type="button" class="btn claro chico" onClick={() => setArmy(enough(dragon))}>Los justos</button> : null}
        <button type="button" class="btn claro chico" onClick={() => setArmy(Object.fromEntries(have.map((u) => [u, c.troops[u]!])) as Army)}>Todos</button>
        <button type="button" class="btn claro chico" onClick={() => setArmy({})}>Nadie</button>
      </div>
      {foes && armyCount(foes) ? <Facing a={foes} /> : null}
      {fly ? (
        <div class="bloque carta fila">
          <span class="mini-dragona" style={bg(url(`dra/${dragonArt(c.dragon)}_retrato`))} />
          <div class="crece"><Switch on={dragon} set={setD}>{c.dragon.name} va con ellos<small class="linea">Salud {pct(c.dragon.hp)}</small></Switch></div>
        </div>
      ) : !stay && kind !== "ruina" && c.dragon.born ? (
        <div class="bloque"><Tell n="dragona">{c.dragon.name} {c.dragon.out ? "está fuera" : "tiene que descansar"}.</Tell></div>
      ) : null}
      <div class="bloque pila">
        {have.length ? have.map((u) => (
          <div key={u} class="escoge">
            <Face u={u} c="baja" label={TROOPS[u].name}><span class="num">{fmt(c.troops[u]!)}</span></Face>
            <div class="crece"><b>{TROOPS[u].name}</b><Slide v={Math.min(army[u] ?? 0, c.troops[u]!)} max={c.troops[u]!} set={(n) => pick(u, n)} label={TROOPS[u].name} /></div>
          </div>
        )) : <p class="vacio">No hay nadie en casa. Entrena tropa en el Cuartel.</p>}
      </div>
      {stay || kind === "ruina" ? null : <div class="bloque pila"><Forms v={form} set={setForm} /></div>}
      {canLead ? <div class="bloque carta"><Switch on={direct} set={setDirect}>Dirigir la batalla<small class="linea">Al llegar te esperan diez minutos para que tú digas dónde soplar.</small></Switch></div> : null}
      <div class="bloque pila">
        {kind === "ciudad" ? <Tell n="muro">Pelean en su casa: su tropa y su dragona aguantan al menos {pct(atHome(0).hp - 1)} más y pegan {pct(atHome(0).atk - 1)} más, y la Muralla suma. Con la misma gente que ellos no se gana.</Tell> : null}
        {fast < 1 ? <Tell n="viento" c="verde">Viento a favor: tardan {pct(BOONS.viento.per)} menos en ir y en volver.</Tell> : null}
        <Rows l={[["Camino", span(secs * 1000)], loot && ["Botín", full(bagSum(loot))], !!loot && ["Pueden cargar", <span class={load < bagSum(loot) ? "malo" : ""}>{full(load)}</span>]]} />
        {loot && load < bagSum(loot) && fighters ? <p class="nota chica">Se queda parte del botín. Lleva porteadores.</p> : null}
      </div>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- ejército */

export function Ejercito() {
  const s = app.s!;
  const c = s.city;
  const now = app.now();
  const posts = s.posts.filter((p) => p.mine);
  const lent = s.posts.filter((p) => !p.mine && p.at[0] === s.me.q && p.at[1] === s.me.r);
  return (
    <Sheet title="Tu ejército" foot={<button type="button" class="btn ancho" onClick={() => nav.building("cuartel", { tab: 0 })}><Icon n="espada" s={20} />Entrenar</button>}>
      {s.marches.length ? (
        <div class="lista">
          {[...s.marches].sort((a, b) => a.t1 - b.t1).map((m) => (
            <div key={m.id} class="renglon">
              <span class={`sello ${m.st === "wait" ? "oro" : m.st === "back" ? "verde" : "rojo"}`}><Icon n={m.kind === "halcon" ? "halcon" : m.dragon ? "dragona" : "bota"} /></span>
              <button type="button" class="crece izquierda" onClick={() => (nav.go("map"), map.focus(...m.to), nav.close())}>
                <b>{m.st === "back" ? `Vuelven de ${m.name}` : m.st === "wait" ? `Te esperan en ${m.name}` : `Van a ${m.name}`}</b>
                <small class="linea">{m.kind === "halcon" ? "Halcón" : `${full(armyCount(m.army))} en camino`}{m.loot ? ` · cargan ${fmt(bagSum(m.loot))}` : ""}</small>
                {m.st === "wait" ? null : <Bar v={(now - m.t0) / Math.max(1, m.t1 - m.t0)} text={dur(m.t1 - now)} />}
              </button>
              {m.st === "go" && m.kind !== "halcon" && m.kind !== "nacar" ? <button type="button" class="mm" aria-label="Que den la vuelta" onClick={() => void app.op("recall", { id: m.id })}><Icon n="izq" s={18} /></button> : null}
            </div>
          ))}
        </div>
      ) : null}
      {posts.length ? (
        <div class="bloque">
          <h3>De guardia</h3>
          {posts.map((p) => <button key={p.id} type="button" class="renglon" onClick={() => nav.site(...p.at)}><span class="sello oro"><Icon n="fogaril" /></span><span class="crece"><b>{p.name}</b><small class="linea">{full(armyCount(p.army))} {siteAt(s.world.seed, ...p.at)?.k === "fogaril" ? "cuidan la lumbre" : "ayudan a defender su ciudad"}</small></span><Icon n="der" s={18} /></button>)}
        </div>
      ) : null}
      {lent.length ? (
        <div class="bloque">
          <h3>Vinieron a ayudarte</h3>
          {lent.map((p) => <div key={p.id} class="pila"><b>{p.who}</b><Squad a={p.army} /></div>)}
        </div>
      ) : null}
      <div class="bloque">
        <h3>En casa</h3>
        <Squad a={c.troops} />
      </div>
      <div class="bloque"><Rows l={[["Lugar para tropa", `${full(roomUsed(c))} de ${full(roomMax(c))}`], ["Ejércitos fuera", `${s.marches.filter((m) => m.kind !== "halcon").length} de ${marchMax(c.b.fortaleza)}`], ["Poder de tu ciudad", full(power(c))]]} /></div>
      {armyCount(c.hurt) ? <button type="button" class="btn verde ancho bloque" onClick={() => nav.building("enfermeria", { tab: 0 })}><Icon n="cruz" s={20} />{full(armyCount(c.hurt))} heridos esperan cama</button> : null}
      <div class="bloque carta"><Switch on={c.hide} set={(on) => app.do({ t: "hide", on })}>Esconder a la tropa<small class="linea">Si te atacan nadie pelea y nadie cae, pero te saquean.</small></Switch></div>
    </Sheet>
  );
}

/* -------------------------------------------------------------------- buscador */

type Seek = "camp" | "fogaril" | "ruina" | "senorio" | "gente";
/** Lo que conviene saber de un sitio en una línea. */
const inside = (x: Site): string => {
  if (isDown(x)) return "Vacío por ahora";
  if (x.res) return `Da ${COIN_NAME[x.res].toLowerCase()}`;
  if (x.k === "ruina") return "Guarda algo para el libro";
  const a = guard(x).army;
  return `${full(armyCount(a))} adentro${guard(x).wall ? " y muralla" : ""}`;
};
export function Buscar({ seek }: { seek?: Seek | undefined }) {
  const s = app.s!;
  const [k, setK] = useState<Seek>(seek ?? "camp");
  const all = near((x) => x.k === k && !(k === "ruina" && s.city.ruins.includes(key(x.q, x.r))) && !(k === "fogaril" && map.sites.get(key(x.q, x.r))?.own?.uid === s.me.uid));
  const levels = [...new Set(all.map((x) => x.l))].sort((a, b) => a - b);
  const [l, setL] = useState(0);
  const [who, setWho] = useState("");
  const list = all.filter((x) => !l || x.l === l || k === "ruina").slice(0, 12);
  return (
    <Sheet title="Buscar">
      <div class="opciones muchas">
        {([["camp", "Campamento", "espada"], ["fogaril", "Fogaril", "fogaril"], ["ruina", "Ruinas", "buscar"], ["senorio", "Señorío", "bandera"], ["gente", "Alguien", "persona"]] as [Seek, string, "espada" | "fogaril" | "buscar" | "bandera" | "persona"][]).map(([x, t, n]) => (
          <button key={x} type="button" class={`opcion ${x === k ? "on" : ""}`} aria-pressed={x === k} onClick={() => (setK(x), setL(0))}><Icon n={n} />{t}</button>
        ))}
      </div>
      {k === "gente" ? (
        <form class="pila bloque" onSubmit={(e) => { e.preventDefault(); void nav.meet({ name: who.trim() }); }}>
          <label class="pila"><b>Su nombre completo</b><input class="campo" maxLength={16} autocomplete="off" value={who} onInput={(e) => setWho(e.currentTarget.value)} /></label>
          <button type="submit" class="btn rojo ancho" disabled={who.trim().length < 3}><Icon n="buscar" s={20} />Buscar su ciudad</button>
          <button type="button" class="btn claro ancho" onClick={() => nav.open({ k: "rango" }, true)}><Icon n="trofeo" s={20} />Ver a todos por su poder</button>
        </form>
      ) : null}
      {levels.length > 1 && k !== "ruina" ? (
        <div class="fichas" role="group" aria-label="Nivel">
          {[0, ...levels].map((x) => <button key={x} type="button" class={x === l ? "on" : ""} aria-pressed={x === l} onClick={() => setL(x)}>{x || "Todos"}</button>)}
        </div>
      ) : null}
      {k === "gente" ? null : <div class="lista bloque">
        {list.map((x) => (
          <button key={key(x.q, x.r)} type="button" class="renglon" onClick={() => nav.site(x.q, x.r)}>
            <span class="sello"><b class="num">{k === "ruina" ? "?" : x.l}</b></span>
            <span class="crece"><b>{x.name}</b><small class="linea">{inside(x)} · {cells(dist(s.me.q, s.me.r, x.q, x.r))}</small></span>
            {k === "camp" || k === "senorio" ? isDown(x) ? null : <Minis l={advise(guard(x).army).slice(0, 2)} /> : null}
            <Icon n="der" s={18} />
          </button>
        ))}
        {list.length ? null : <p class="vacio">Tu luz todavía no alcanza ninguno.</p>}
      </div>}
    </Sheet>
  );
}

/* ----------------------------------------------------------------------- Nácar */

export function Nacar() {
  const b = app.s!.boss;
  const now = app.now();
  const left = b.left;
  return (
    <Sheet
      title="Nácar, la Dragona Ahogada"
      foot={<button type="button" class="btn rojo ancho" disabled={!b.awake || left < 1} onClick={() => nav.open({ k: "marcha", q: 0, r: 0 }, true)}>{!b.awake ? `Despierta en ${dur(b.t0 - now)}` : left < 1 ? (b.again > now ? `Puedes volver en ${dur(b.again - now)}` : "Ya la enfrentaste tres veces hoy") : `Ir por ella · te ${left === 1 ? "queda un intento" : `quedan ${left} intentos`}`}</button>}
    >
      <div class="dragona-foto alta" style={tall("nacar5")}><div class="pieza"><div class="crece"><h3>Nácar</h3><span>La primera dragona</span></div></div></div>
      <div class="bloque pila">
        {b.awake ? <Bar v={b.hp / b.max} c="roja" text={`${full(b.hp)} de ${full(b.max)}`} /> : <Tell n="luna">Duerme en el fondo. Todo el mundo tiene tiempo de prepararse.</Tell>}
        <p class="nota">Es de todos: cada golpe del mundo entero le baja la misma vida. El premio depende de cuánto hiciste tú.</p>
        <Tell n="espada" c="oro">Magos, caballeros y tu dragona son quienes más daño le hacen. <Minis l={["mago", "caballero"]} /></Tell>
        <Rows l={[["Tu daño", full(b.mine)], b.awake && ["Vuelve a hundirse en", dur(b.t1 - now)], b.last && ["La última vez", b.last.won ? "La vencieron" : "Se escapó"]]} />
      </div>
      {b.top.length ? <div class="bloque"><h3>Quién le ha pegado más</h3><div class="lista">{b.top.map((x, i) => <div key={x.name} class="renglon"><span class={`sello ${i ? "" : "oro"}`}><b class="num">{i + 1}</b></span><b class="crece">{x.tag ? `[${x.tag}] ` : ""}{x.name}</b><span class="num">{fmt(x.dmg)}</span></div>)}</div></div> : null}
    </Sheet>
  );
}
