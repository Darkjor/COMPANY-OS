/** Las personas: su cara en chico, el retrato y la pantalla donde se escoge quién eres. */
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { CARAS } from "../../core/caras.ts";
import { app } from "../app.ts";
import { ART, url } from "../art.ts";
import { Icon } from "./icons.tsx";
import { bg, Sheet, Tell } from "./kit.tsx";
import { nav } from "./nav.ts";

/** La cara de alguien, en redondo. c: el color del aro (oro, rojo, verde). */
export function Cara({ n, s = 40, c = "" }: { n: number; s?: number; c?: string }) {
  const x = CARAS[n];
  const have = !!x && ART.cara.includes(x.id);
  return (
    <span class={`rostro ${c}`} style={{ width: `${s}px`, height: `${s}px`, ...(have ? bg(url(`cara/${x!.id}`)) : {}) }}>
      {have ? null : <Icon n="persona" s={Math.round(s * 0.6)} />}
    </span>
  );
}

/** El retrato grande y los demás para cambiar. */
export function Elige({ n, set, children }: { n: number; set: (n: number) => void; children?: ComponentChildren }) {
  const C = CARAS[n]!;
  useEffect(() => {
    // los demás retratos bajan de uno en uno cuando ya se ve el primero: al tocar otro, aparece sin parpadear
    let live = true;
    const l = CARAS.filter((x, i) => i !== n && ART.guarda.includes(x.id));
    const next = (): void => {
      const x = l.shift();
      if (!live || !x) return;
      const im = new Image();
      im.onload = im.onerror = next;
      im.src = url(`guarda/${x.id}`);
    };
    const t = setTimeout(next, 900);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, []);
  return (
    <div class="persona">
      <div class="pintura" style={ART.guarda.includes(C.id) ? bg(url(`guarda/${C.id}`)) : undefined}>
        {ART.guarda.includes(C.id) ? null : <Icon n="persona" s={96} />}
        <p><b>{C.name}</b>{C.text}</p>
      </div>
      <div class="junto">
        <div class="gente" role="radiogroup" aria-label="Personaje">
          {CARAS.map((x, i) => (
            <button key={x.id} type="button" role="radio" aria-checked={i === n} aria-label={x.name} class={i === n ? "on" : ""} onClick={() => set(i)}>
              <Cara n={i} s={58} />
            </button>
          ))}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Cambiar de personaje cuando ya se está jugando. */
export function Personaje() {
  const s = app.s!;
  const [n, set] = useState(s.me.face);
  const save = (): void => void app.op("face", { n }).then((r) => {
    if (r.err) return;
    app.toast("Listo, así te verán.");
    nav.back();
  });
  return (
    <Sheet title="Tu personaje" foot={<button type="button" class="btn rojo ancho" disabled={n === s.me.face} onClick={save}><Icon n="si" s={20} />{n === s.me.face ? "Es quien eres ahora" : `Ser ${CARAS[n]!.name}`}</button>}>
      <Elige n={n} set={set}>
        <Tell n="info">Así te ven en la charla, la clasificación, tu Cordada y el mapa. No cambia nada en la pelea.</Tell>
      </Elige>
    </Sheet>
  );
}
