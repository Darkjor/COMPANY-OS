/** Portada, despertar de la dragona y la fiesta de cada etapa. */
import { useEffect, useState } from "preact/hooks";
import { CARAS } from "../../core/caras.ts";
import { STAGES, stageOf } from "../../core/data.ts";
import { app } from "../app.ts";
import { ART, dragonArt, url } from "../art.ts";
import { snd } from "../audio/sound.ts";
import { Icon } from "./icons.tsx";
import { bg, tall } from "./kit.tsx";
import { nav } from "./nav.ts";
import { Elige } from "./quien.tsx";
import { ReglasPortada } from "./reglas.tsx";

export function Logo() {
  return (
    <h1 class="logo" aria-label="Fogaril">
      <span aria-hidden="true">Fogar<span class="ii">ı<Icon n="fogaril" /></span>l</span>
    </h1>
  );
}
export function Portada({ enter }: { enter: () => void }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"" | "elige" | "entrar" | "rescate">("");
  const [local, setLocal] = useState(false);
  const [face, setFace] = useState(() => Math.floor(Math.random() * CARAS.length));
  const [nick, setNick] = useState("");
  const [busy, set] = useState(false);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [code, setCode] = useState("");
  // la dirección con #privacidad abre la hoja de una vez, para enlazarla desde fuera
  const [rules, setRules] = useState(location.hash === "#privacidad");
  useEffect(() => {
    let live = true;
    void app.online().then((x) => live && setOn(x));
    return () => void (live = false);
  }, []);
  const run = async (f: () => Promise<string>): Promise<void> => {
    set(true);
    setErr("");
    const e = await f();
    set(false);
    if (e) setErr(e);
    else enter();
  };
  const pick = (l: boolean): void => {
    setLocal(l);
    setErr("");
    setMode("elige");
  };
  if (mode === "elige") {
    return (
      <form class="portada subida" onSubmit={(e) => { e.preventDefault(); void run(() => app.guest(local, { face, ...(nick.trim() ? { name: nick } : {}) })); }}>
        <h2>¿Quién sube la montaña?</h2>
        <Elige n={face} set={setFace}>
          <input class="campo" maxLength={16} autocomplete="off" placeholder="Ponle nombre, o déjalo para después" aria-label="Tu nombre en el juego" value={nick} onInput={(e) => setNick(e.currentTarget.value)} />
          {err ? <p class="malo" role="alert">{err}</p> : null}
          <button type="submit" class="btn rojo guia" disabled={busy}>{busy ? "Subiendo la montaña…" : "Subir la montaña"}</button>
          <button type="button" class="btn chico" disabled={busy} onClick={() => { setErr(""); setMode(""); }}>Volver</button>
        </Elige>
      </form>
    );
  }
  return (
    <>
      <div class="portada">
        <Logo />
        <p class="lead">Hace cien inviernos la Bruma se tragó los valles. Queda una montaña, un huevo tibio y tú.</p>
        {on && app.con ? <p class="invita"><Icon n="gente" s={20} />Alguien te guardó lugar en su mundo.</p> : null}
        {mode ? (
          <form class="menu" onSubmit={(e) => { e.preventDefault(); void run(() => app.login(name, pass, mode === "rescate" ? code : "")); }}>
            <input class="campo" autocomplete="username" placeholder="Tu nombre en el juego" aria-label="Nombre" value={name} onInput={(e) => setName(e.currentTarget.value)} />
            {mode === "rescate" ? <input class="campo" placeholder="Código de rescate" aria-label="Código de rescate" value={code} onInput={(e) => setCode(e.currentTarget.value)} /> : null}
            <input class="campo" type="password" autocomplete={mode === "rescate" ? "new-password" : "current-password"} placeholder={mode === "rescate" ? "Contraseña nueva" : "Contraseña"} aria-label="Contraseña" value={pass} onInput={(e) => setPass(e.currentTarget.value)} />
            <button type="submit" class="btn rojo" disabled={busy || !name || !pass}>Entrar</button>
            <button type="button" class="btn chico" onClick={() => setMode(mode === "rescate" ? "entrar" : "rescate")}>{mode === "rescate" ? "Tengo mi contraseña" : "Olvidé mi contraseña"}</button>
            <button type="button" class="btn chico" onClick={() => setMode("")}>Volver</button>
          </form>
        ) : (
          <div class="menu">
            <button type="button" class="btn rojo guia" disabled={on === null} onClick={() => pick(!on)}>{on === null ? "Buscando el mundo…" : "Jugar"}</button>
            {on ? <button type="button" class="btn" onClick={() => setMode("entrar")}>Ya tengo cuenta</button> : null}
            {on ? <button type="button" class="btn chico" onClick={() => pick(true)}>Practicar sin conexión</button> : null}
          </div>
        )}
        {err ? <p class="malo" role="alert">{err}</p> : null}
        <p class="legal">{on === false ? "Sin servidor: juegas en práctica local, con vecinos del propio juego." : "Gratis. Sin descargas. Sin compras."} <button type="button" class="enlace" onClick={() => setRules(true)}>Privacidad y reglas</button></p>
      </div>
      {rules ? <ReglasPortada close={() => setRules(false)} /> : null}
    </>
  );
}

/** Pantalla completa: el huevo que se abre, o la dragona que cambió de etapa. */
export function Fiesta() {
  const d = app.city().dragon;
  const [name, setName] = useState(d.name || "Ascua");
  useEffect(() => {
    if (nav.party) snd.play(nav.party === 1 ? "nace" : "dragona");
  }, [nav.party]);
  if (nav.party === null) return null;
  const close = (): void => {
    nav.party = null;
    nav.poke();
  };
  if (!d.born) {
    return (
      <div class="velo" role="dialog" aria-label="Despertar">
        <form class="cuadro" onSubmit={(e) => { e.preventDefault(); app.do({ t: "hatch", name }); }}>
          <div class="imagen huevo-foto" style={ART.anexos.includes("huevo") ? bg(url("anexos/huevo")) : undefined}>{ART.anexos.includes("huevo") ? null : <Icon n="asc" s={132} />}</div>
          <div class="dentro">
            <h2>Está tibio</h2>
            <p>Lo que hay adentro lleva cien inviernos esperando a que alguien lo llame. Yesca dice que no se le puede decir “oye”.</p>
            <label class="pila"><b>¿Cómo se llama?</b><input class="campo" maxLength={16} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
            <button type="submit" class="btn rojo ancho guia" disabled={!name.trim()}>Despertarla</button>
          </div>
        </form>
      </div>
    );
  }
  const st = stageOf(d.lvl);
  return (
    <div class="velo" role="dialog" aria-label={d.name}>
      <div class="cuadro">
        <div class="imagen alta" style={tall(dragonArt(d))} />
        <div class="dentro">
          <h2>{st === 1 ? `Hola, ${d.name}` : `${d.name} ya es ${STAGES[st]!.name.toLowerCase()}`}</h2>
          <p>{st === 1 ? "Cabe en tus brazos y ya chamuscó una manga. Va a pelear contigo desde hoy: tú le dices dónde soplar." : st === 2 ? "Se le nota de quién es hija. Entra a su Nido y elige su linaje." : st === 3 ? "Cuando pasa volando se callan los pájaros. Su luz llega más lejos en el mapa." : "No queda ninguna como ella arriba de la Bruma."}</p>
          <button type="button" class="btn rojo ancho guia" onClick={() => { close(); if (st === 1) { nav.close(); } else nav.building("nido", { tab: 0 }); }}>{st === 1 ? "Empecemos" : "Verla"}</button>
        </div>
      </div>
    </div>
  );
}
