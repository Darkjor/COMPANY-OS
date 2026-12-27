/** Quién eres en la montaña. Solo cambia cómo te ven los demás: ningún personaje pelea, produce ni camina mejor que otro. */
export interface Cara { id: string; name: string; text: string }
/** El lugar en la lista es el número que se guarda: lo nuevo va al final y nada se reordena. */
export const CARAS: readonly Cara[] = [
  { id: "capitana", name: "La Capitana", text: "Perdió el barco en la Bruma. A la tripulación no." },
  { id: "herrero", name: "El Herrero", text: "Dice que todo lo roto es hierro que está esperando." },
  { id: "cazadora", name: "La Cazadora", text: "Conoce los riscos de noche y sin luna." },
  { id: "veterano", name: "El Veterano", text: "Cuidó una puerta treinta inviernos. Ahora le toca la tuya." },
  { id: "escudera", name: "La Escudera", text: "Cargó el escudo de otros. Este ya es suyo." },
  { id: "marinero", name: "El Marinero", text: "Aprendió a nadar el día que subió la Bruma." },
  { id: "curandera", name: "La Curandera", text: "Cosió a media montaña y regañó a la otra mitad." },
  { id: "aprendiz", name: "El Aprendiz", text: "Prendió su primera lumbre sin querer." },
];
/** Los que se reparten a quien no ha escogido. No crece con la lista: si creciera, a la gente le cambiaría la cara sola. */
const FIRST = 8;
export const isCara = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < CARAS.length;
/** El personaje de alguien. Si no ha escogido, siempre le toca el mismo. */
export function caraOf(uid: string, face?: unknown): number {
  if (isCara(face)) return face;
  let h = 7;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return h % FIRST;
}
