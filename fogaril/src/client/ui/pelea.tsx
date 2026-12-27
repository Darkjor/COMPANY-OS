/** El mando de la batalla: fuerzas arriba, poderes de la dragona abajo y el resultado al final. */
import { useEffect, useState } from "preact/hooks";
import { TICK } from "../../core/battle.ts";
import { SKILL_IDS, SKILLS, type SkillId } from "../../core/data.ts";
import { app } from "../app.ts";
import { Icon } from "./icons.tsx";
import { HexBase, pct } from "./kit.tsx";
import { nav, type Fight } from "./nav.ts";
import { Toll } from "./social.tsx";

const TIPS: Record<SkillId, string> = { aliento: "Toca donde empieza el fuego y arrastra hacia donde quieres que siga.", picado: "Toca el punto donde debe caer.", rugido: "" };

export function Pelea({ f }: { f: Fight }) {
  const [, beat] = useState(0);
  const [quit, setQuit] = useState(false);
  const S = f.scene;
  const b = S.b;
  const d = b.drakes[0];
  const alive = !!d && d.st !== "fuera";
  const live = !S.ready && !b.over && !S.paused;
  const name = app.s?.city.dragon.name ?? "Tu dragona";
  const first = (app.s?.city.c.gate ?? 1) === 0 && f.ticket?.k === "puerta";
  const use = (s: SkillId): void => {
    if (!live || !d || S.replay) return;
    if (d.s.lvl < SKILLS[s].lvl) return app.toast(`Lo aprende en el nivel ${SKILLS[s].lvl}.`);
    if (!b.can(0, s)) return app.toast("Le falta aire. Espera a que junte fuego.");
    if (SKILLS[s].aim) S.arm(s);
    else S.cast(s, 0, 0);
    beat((x) => x + 1);
  };
  useEffect(() => {
    if (!f.ticket) S.ready = false;
    const t = setInterval(() => beat((x) => x + 1), 120);
    const k = (e: KeyboardEvent): void => {
      const i = ["1", "2", "3"].indexOf(e.key);
      if (i >= 0) use(SKILL_IDS[i]!);
      else if (e.key === "Escape") S.arm(null);
      else if (e.key === " " && !S.ready) S.paused = !S.paused;
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", k);
    return () => {
      clearInterval(t);
      removeEventListener("keydown", k);
    };
  }, [f]);
  useEffect(() => {
    if (!quit) return;
    const t = setTimeout(() => setQuit(false), 3000);
    return () => clearTimeout(t);
  }, [quit]);
  const side = (i: 0 | 1): number => Math.max(0, Math.min(1, b.strength(i) / Math.max(1, b.start[i])));
  const secs = Math.floor(b.k * TICK);
  const tip = S.ready ? "" : S.aim ? TIPS[S.aim] : first && !b.orders.length && d && b.can(0, "aliento") && !b.auto ? "Toca Aliento y luego elige dónde soplar." : "";
  return (
    <div class="pelea">
      <div class="marcador">
        <div><b>{app.s?.me.name ?? "Tú"}</b><div class="fuerza" role="img" aria-label={`Tu fuerza ${pct(side(0))}`}><i style={{ width: pct(side(0), 1) }} /></div></div>
        <div class="reloj">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</div>
        <div class="foe"><b>{f.title}</b><div class="fuerza" role="img" aria-label={`Fuerza enemiga ${pct(side(1))}`}><i style={{ width: pct(side(1), 1) }} /></div></div>
      </div>
      {tip ? <div class="consejo">{tip}</div> : null}
      {S.ready ? (
        <div class="final">
          <h2 class="lema">{f.title}</h2>
          <div class="cuadro"><div class="dentro">
            <p>{f.back ? "La dejaste a medias. Sigue justo donde iba." : d ? `${name} vuela sobre tu gente. Cuando la barra de fuego se llene, dile dónde soplar.` : "Tu gente sabe lo que hace. Puedes mirar o retirarte a tiempo."}</p>
            {d ? <p class="nota">Si no le dices nada, puedes dejarla pelear sola con el botón Sola.</p> : null}
            <button type="button" class="btn rojo ancho guia" disabled={f.wait} onClick={() => void nav.begin()}>{f.wait ? "Un momento…" : f.back ? "Seguir" : "Comenzar"}</button>
          </div></div>
        </div>
      ) : null}
      {!S.ready && !b.over ? (
        <div class="mando">
          <div class="controles">
            <button type="button" class="redondo" aria-label={S.paused ? "Seguir" : "Pausa"} onClick={() => { S.paused = !S.paused; beat((x) => x + 1); }}><Icon n={S.paused ? "play" : "pausa"} /></button>
            <button type="button" class="redondo" aria-label="Velocidad" onClick={() => { S.speed = S.speed === 1 ? 2 : 1; beat((x) => x + 1); }}><b class="num">×{S.speed}</b></button>
          </div>
          {d ? (
            <div class="dragona">
              <div class="poderes">
                {SKILL_IDS.map((s, i) => {
                  const on = alive && b.can(0, s) && !S.replay;
                  return (
                    <button key={s} type="button" class={`poder ${on ? "" : "no"} ${tip && s === "aliento" && !S.aim ? "guia" : ""}`} aria-label={SKILLS[s].name} aria-pressed={S.aim === s} onClick={() => use(s)}>
                      <HexBase hot={S.aim === s} tone={on ? "vino" : "gris"} />
                      <Icon n={d.s.lvl >= SKILLS[s].lvl ? s : "candado"} s={32} />
                      <span>{SKILLS[s].name}</span>
                      <span class="tecla">{i + 1}</span>
                    </button>
                  );
                })}
              </div>
              <div class="energia"><Icon n="aliento" s={16} /><div class="tubo"><i style={{ width: `${Math.max(0, Math.min(100, d.en))}%` }} /></div><span class="num">{Math.floor(d.en)}</span></div>
              <div class="energia"><Icon n="corazon" s={16} /><div class="tubo vida"><i style={{ width: pct(Math.max(0, d.hp / d.s.hpMax), 1) }} /></div><span class="num">{alive ? pct(Math.max(0, d.hp / d.s.hpMax)) : "Se retiró"}</span></div>
            </div>
          ) : <div class="dragona" />}
          <div class="controles">
            {d && !S.replay ? <button type="button" class={`redondo ${b.auto ? "activo" : ""}`} aria-label="Que pelee sola" aria-pressed={b.auto} onClick={() => { b.auto = !b.auto; S.arm(null); beat((x) => x + 1); }}><small>Sola</small></button> : null}
            {S.replay ? <button type="button" class="redondo" aria-label="Salir" onClick={() => nav.leaveFight()}><Icon n="salir" /></button> : <button type="button" class={`redondo ${quit ? "peligro" : ""}`} aria-label={quit ? "Toca otra vez para retirarte" : "Retirarse"} onClick={() => { if (!quit) { setQuit(true); app.toast("Toca otra vez para retirarte. Vuelve el 60% de tu gente.", "bad"); } else b.flee(); }}><Icon n="bandera" /></button>}
          </div>
        </div>
      ) : null}
      {b.over ? <Close f={f} /> : null}
    </div>
  );
}
function Close({ f }: { f: Fight }) {
  const b = f.scene.b;
  if (!f.ticket) {
    return (
      <div class="final">
        <h2 class="lema">{b.win === 0 ? "Victoria" : "Derrota"}</h2>
        <button type="button" class="btn rojo" onClick={() => nav.leaveFight()}>Volver</button>
      </div>
    );
  }
  if (f.end === null || f.end === "envio") return <div class="final"><h2 class="lema">{b.win === 0 ? "Victoria" : b.fled ? "Retirada" : "Derrota"}</h2><p>Contando a los que vuelven…</p></div>;
  if (f.end === "error") {
    return (
      <div class="final">
        <h2 class="lema">Se fue la señal</h2>
        <p>La pelea está guardada aquí. Falta avisarle al mundo.</p>
        <div class="botones"><button type="button" class="btn claro" onClick={() => nav.leaveFight()}>Salir</button><button type="button" class="btn rojo" onClick={() => void nav.settle()}>Reintentar</button></div>
      </div>
    );
  }
  const { win, report } = f.end;
  return (
    <div class="final">
      <h2 class="lema">{win ? "Victoria" : b.fled ? "Retirada" : "Derrota"}</h2>
      <div class="cuadro"><div class="dentro">
        <Toll r={report} />
        <button type="button" class="btn rojo ancho guia" onClick={() => nav.leaveFight()}>Seguir</button>
      </div></div>
    </div>
  );
}
