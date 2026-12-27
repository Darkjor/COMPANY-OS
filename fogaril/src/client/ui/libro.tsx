/** El libro de Yesca (criaturas e historia) y las piezas que enseñan quién le gana a quién en las demás hojas. */
import { useEffect } from "preact/hooks";
import { trainBlock } from "../../core/city.ts";
import { COUNTER, fearsOf, HURTS, winsOf } from "../../core/contras.ts";
import { FOE_IDS, isTroop, TROOPS, UNITS } from "../../core/data.ts";
import { BEASTS, PAGES, RUINS } from "../../core/libro.ts";
import { home } from "../../core/war.ts";
import type { Army, FoeId, TroopId, UnitId } from "../../core/types.ts";
import { app } from "../app.ts";
import { ART, portrait, sheetOf, url, yescaPic } from "../art.ts";
import { Icon } from "./icons.tsx";
import { Bar, bg, Face, fmt, full, pct, roleOf, Sheet, tall, Tell } from "./kit.tsx";
import { nav } from "./nav.ts";

/** "Sargazo, el Contramaestre" → "Sargazo". */
export const shortName = (u: UnitId): string => UNITS[u].name.split(",")[0]!;
export const list = (l: readonly string[]): string => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`);
const see = (u: UnitId): void => nav.open({ k: "libro", u }, true);

/** Caritas chicas. Las tropas que todavía no puedes entrenar salen apagadas. */
export function Minis({ l, big }: { l: readonly UnitId[]; big?: boolean }) {
  const c = app.city();
  return (
    <span class={`minis ${big ? "grandes" : ""}`}>
      {l.map((u) => <Face key={u} u={u} c={`mini ${isTroop(u) && trainBlock(c, u) ? "no" : ""}`} label={shortName(u)} {...(big ? { onClick: () => see(u) } : {})} />)}
    </span>
  );
}
/** Un ejército enemigo: cuántos son y quién le gana a cada tipo. */
export function Rivals({ a }: { a: Army }) {
  const w = (u: UnitId): number => (a[u] ?? 0) * Math.sqrt(UNITS[u].hp * Math.max(1, UNITS[u].dps));
  const l = (Object.keys(a) as UnitId[]).filter((u) => (a[u] ?? 0) > 0).sort((x, y) => w(y) - w(x));
  if (!l.length) return <p class="nota">Nadie.</p>;
  return (
    <div class="rivales">
      {l.map((u) => (
        <button key={u} type="button" class="rival" aria-label={`${full(a[u]!)} ${UNITS[u].name}${COUNTER[u].length ? `. Les ganan ${list(COUNTER[u].map((x) => TROOPS[x].name.toLowerCase()))}` : ""}`} onClick={() => see(u)}>
          <Face u={u} c="baja"><span class="num">{fmt(a[u]!)}</span></Face>
          <span class="crece">
            <b>{shortName(u)}</b>
            {COUNTER[u].length ? <span class="gana-a"><Icon n="espada" s={14} /><Minis l={COUNTER[u]} /></span> : null}
          </span>
        </button>
      ))}
    </div>
  );
}
export const RIVALS_KEY = "Las caras chicas son las tropas que les ganan.";

const ALONE: Partial<Record<TroopId, string>> = {
  arquero: "A todo lo que no alcance a tocarlos.",
  recluta: "A casi nadie. Dan la cara para que otros tiren.",
  porteador: "No pelean.",
};
/** A quién le gana una tropa y de quién hay que cuidarla. */
export function Versus({ u }: { u: TroopId }) {
  const w = winsOf(u);
  const f = fearsOf(u);
  return (
    <div class="versus">
      <div><b class="si-t"><Icon n="espada" s={16} />Le gana a</b>{w.length ? <Minis l={w} big /> : <p class="nota chica">{ALONE[u]}</p>}</div>
      {f.length ? <div><b class="no-t"><Icon n="alto" s={16} />Cuídala de</b><Minis l={f} big /></div> : null}
    </div>
  );
}
const BEST = { hp: 1600, dps: 86, rng: 16, spd: 7 };
export function Stats({ u }: { u: UnitId }) {
  const D = UNITS[u];
  return (
    <div class="medidas">
      {([["Vida", D.hp, BEST.hp], ["Daño", D.dps, BEST.dps], ["Alcance", D.rng, BEST.rng], ["Paso", D.spd, BEST.spd]] as [string, number, number][]).map(([t, x, m]) => (
        <div key={t} class="medida"><span>{t}</span><Bar v={Math.sqrt(Math.min(1, x / m))} /><b class="num">{fmt(x)}</b></div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------------- páginas nuevas */

const KEY = "fogaril.libro";
const total = (): number => PAGES.filter((p) => p.open(app.city())).length + app.city().ruins.length;
const read = (): number => {
  try {
    return Number(localStorage.getItem(`${KEY}.${app.s!.me.uid}`) ?? 1);
  } catch {
    return 1e9;
  }
};
/** Páginas que se abrieron y nadie ha leído. */
export const newPages = (): number => Math.max(0, total() - read());

/* --------------------------------------------------------------------------- el libro */

/** Marea en la que sube cada capitán: antes nadie sabe cómo es. */
const RISES: Partial<Record<FoeId, number>> = { sargazo: 5, farera: 15, anclas: 25 };
const met = (u: UnitId): boolean => isTroop(u) || (app.city().tide.best + 1 >= (RISES[u as FoeId] ?? 0));

function Unit({ u }: { u: UnitId }) {
  const troop = isTroop(u);
  const D = UNITS[u];
  const known = met(u);
  const B = troop ? null : BEASTS[u as FoeId];
  const pic = u === "nacar" ? tall("nacar5") : ART.ret.includes(u) ? bg(portrait(u)) : undefined;
  return (
    <Sheet title={known ? shortName(u) : "¿Quién sube ahí?"}>
      <div class={`dragona-foto retrato-foto ${u === "nacar" ? "alta" : ""} ${known ? "" : "sombra"}`} style={pic}>
        {pic || !ART.uni[sheetOf(u)] ? null : <i class="figura" style={bg(url(`uni/${sheetOf(u)}`))} />}
        <div class="pieza"><div class="crece"><h3>{known ? D.one : "Nadie ha vuelto para contarlo"}</h3><span>{roleOf(u)}</span></div></div>
      </div>
      {known ? (
        <>
          <p class="bloque">{B ? B.lore : D.desc}</p>
          {troop ? <div class="bloque"><Versus u={u} /></div> : (
            <div class="bloque versus">
              <div><b class="si-t"><Icon n="espada" s={16} />{D.role === "jefe" ? "Le ganan" : "Les ganan"}</b><Minis l={COUNTER[u]} big /></div>
              <div><b class="no-t"><Icon n="alto" s={16} />{D.role === "jefe" ? "Destroza a" : "Destrozan a"}</b><Minis l={HURTS[u as FoeId]} big /></div>
            </div>
          )}
          <div class="bloque"><Tell n="ojo" c="oro">{B ? B.how : TROOPS[u as TroopId].tip}</Tell></div>
          {u === "nacar" ? null : <div class="bloque carta"><Stats u={u} /></div>}
        </>
      ) : <div class="bloque"><Tell n="marea">Dicen que sube con la Marea {RISES[u as FoeId]}. Yesca no quiere hablar de eso todavía.</Tell></div>}
    </Sheet>
  );
}
function Story() {
  const c = app.city();
  const n = c.ruins.length;
  useEffect(() => {
    try {
      localStorage.setItem(`${KEY}.${app.s!.me.uid}`, String(total()));
    } catch {
      // sin memoria en este navegador: el aviso vuelve a salir, nada más
    }
  }, []);
  const yesca = yescaPic();
  return (
    <>
      {yesca ? (
        <div class="dragona-foto retrato-foto yesca-foto" style={bg(yesca)}>
          <div class="pieza"><div class="crece"><h3>Yesca</h3><span>Cuidó este fuego antes que tú</span></div></div>
        </div>
      ) : null}
      <div class="lista bloque">
        {PAGES.map((p) => p.open(c) ? (
          <article key={p.id} class="carta pagina"><h3>{p.name}</h3><p>{p.text}</p></article>
        ) : (
          <div key={p.id} class="renglon apagado"><span class="sello"><Icon n="candado" s={20} /></span><span class="crece"><b>{p.name}</b><small class="linea">{p.lock}</small></span></div>
        ))}
      </div>
      <div class="bloque">
        <h3>Lo que quedó en las ruinas</h3>
        <p class="nota chica">{n >= RUINS.length ? "Ya las encontraste todas." : `Llevas ${n} de ${RUINS.length}. Cada ruina guarda un pedazo.`}</p>
        <div class="lista bloque">{RUINS.slice(0, n).map((t, i) => <div key={i} class="carta fila pagina"><span class="sello num">{i + 1}</span><p class="crece">{t}</p></div>)}</div>
        {n < RUINS.length ? <button type="button" class="btn claro ancho bloque" onClick={() => (nav.go("map"), nav.open({ k: "buscar", seek: "ruina" }))}><Icon n="buscar" s={20} />Buscar ruinas</button> : null}
      </div>
    </>
  );
}
export function Libro({ tab = 0, u }: { tab?: number | undefined; u?: UnitId | undefined }) {
  if (u) return <Unit u={u} />;
  return (
    <Sheet title="El libro de Yesca" tabs={[["Historia", newPages()], "Criaturas", "Tu tropa"]} tab={tab} onTab={(i) => nav.open({ k: "libro", tab: i })}>
      {tab === 0 ? <Story /> : (
        <>
          <p class="nota">{tab === 1 ? "Quiénes son, cómo se les gana y a quién hay que cuidar de ellos." : "Quién le gana a quién, sin adivinar."}</p>
          {tab === 2 ? <div class="bloque"><Tell n="muro">En casa se pelea mejor. Si te ataca otra ciudad, tu tropa y tu dragona aguantan al menos {pct(home(0).hp - 1)} más y pegan {pct(home(0).atk - 1)} más, y cada nivel de Muralla suma. Quien venga con lo mismo que tú tienes, pierde.</Tell></div> : null}
          <div class="tropas bloque">
            {(tab === 1 ? FOE_IDS : (Object.keys(TROOPS) as TroopId[])).map((x) => (
              <Face key={x} u={x} c={`tropa ${met(x) ? "" : "cerrada sombra"}`} label={met(x) ? shortName(x) : "Todavía no lo conoces"} onClick={() => see(x)}>
                {met(x) ? null : <span class="cerrojo"><Icon n="candado" s={18} /></span>}
                <span class="n">{met(x) ? shortName(x) : `Marea ${RISES[x as FoeId]}`}</span>
              </Face>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
