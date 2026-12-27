/** Privacidad y reglas: qué se guarda, cómo se borra y qué se pide a quien juega. Se abre desde la portada y desde Ajustes. */
import { useEffect, useRef } from "preact/hooks";
import { Sheet } from "./kit.tsx";

/** Correo o página de quien publica el juego. Se pone al construir: VITE_CONTACTO=… npm run build */
const CONTACT: string = import.meta.env.VITE_CONTACTO ?? "";

function Text() {
  return (
    <div class="pila leer">
      <h3>Qué guardamos</h3>
      <ul>
        <li>Tu nombre en el juego, el personaje que escogiste, tu ciudad y lo que pasa en ella.</li>
        <li>Lo que escribes en la charla. Se borra a los cinco días.</li>
        <li>Si pones contraseña, solo una huella de ella. Nadie puede leerla, tampoco nosotros.</li>
        <li>Los mensajes que alguien reporta, durante treinta días.</li>
        <li>Si el juego truena, qué parte falló y en qué navegador, durante treinta días y sin saber a quién le pasó.</li>
      </ul>
      <h3>Qué no guardamos</h3>
      <p>No pedimos correo, teléfono ni ubicación. No hay anuncios ni rastreadores. El juego usa tu dirección de internet un momento para frenar abusos y no la guarda. La empresa que aloja el juego puede llevar su propio registro técnico de visitas.</p>
      <h3>En tu aparato</h3>
      <p>La llave con la que entras y tus ajustes. Si practicas sin conexión, también esa partida.</p>
      <h3>Cómo borrar todo</h3>
      <p>En Ajustes, «Borrar cuenta» quita al momento tu ciudad, tus mensajes y tu nombre. Los informes de batalla de otras personas pueden mencionarte hasta catorce días, y las copias de seguridad, hasta que se renuevan.</p>
      <h3>Si dejas de venir</h3>
      <p>Tu ciudad se duerme y deja su lugar en el mapa: a los tres días si apenas empezabas y no tenías contraseña, y a los catorce si ya habías avanzado. No pierdes nada; al volver despiertas en otra cumbre, con un día de tregua. Solo se borran las que nunca tuvieron contraseña, tras noventa días sin abrirse.</p>
      <h3>Reglas de la charla</h3>
      <ul>
        <li>Sin insultos, acoso, amenazas ni contenido sexual.</li>
        <li>No publiques datos personales, tuyos ni de nadie.</li>
        <li>Toca un mensaje para reportarlo o para silenciar a quien lo escribió.</li>
        <li>Si tres personas distintas lo reportan, el mensaje se quita y su autor no puede escribir en una hora. Quien insiste puede perder la cuenta.</li>
      </ul>
      <h3>Juego limpio</h3>
      <p>Una cuenta por persona y sin programas que jueguen por ti. Atacar ciudades es parte del juego; molestar a la gente, no. Nada se vende: las ascuas, las llaves y las velas se ganan jugando.</p>
      <p>Pensado para mayores de 13 años. Si tienes menos, juega con permiso de tu familia.</p>
      {CONTACT ? <p>Dudas o quejas: <a href={CONTACT.includes("@") ? `mailto:${CONTACT}` : CONTACT} target="_blank" rel="noopener">{CONTACT}</a></p> : null}
    </div>
  );
}
export const Reglas = () => <Sheet title="Privacidad y reglas"><Text /></Sheet>;

/** La misma hoja antes de entrar, sobre la portada. */
export function ReglasPortada({ close }: { close: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    btn.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent): void => {
      if (e.key === "Escape") close();
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);
  return (
    <div class="velo" role="dialog" aria-label="Privacidad y reglas" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="cuadro larga">
        <div class="dentro"><h2>Privacidad y reglas</h2><Text /></div>
        <div class="pie"><button ref={btn} type="button" class="btn rojo ancho" onClick={close}>Entendido</button></div>
      </div>
    </div>
  );
}
