// Convierte los mensajes de TikTok en eventos del juego.
// La librería 2.6 entrega el esquema v3 (displayId, content, count, gift) aunque su README muestre
// el anterior (uniqueId, comment, likeCount, giftDetails). Se aceptan los dos por si cambia otra vez.
export const usuario = u => String(u?.displayId || u?.uniqueId || '').trim();

export function deChat(d) {
  const n = usuario(d.user);
  let x = String(d.content ?? d.comment ?? '').trim();
  // Una mención puede llegar con el nombre visible; el juego busca por usuario.
  const a = usuario(d.atUser);
  if (a && x.includes('@')) x = '@' + a;
  return n && x ? { t: 'chat', n, x } : null;
}

export function deLikes(d) {
  const n = Number(d.count ?? d.likeCount ?? 0);
  return n > 0 ? { t: 'likes', n } : null;
}

export function deRegalo(d) {
  const n = usuario(d.user), g = d.gift ?? d.giftDetails ?? {};
  const enRacha = g.combo ?? (g.type ?? g.giftType) === 1;
  // Los regalos en racha mandan un mensaje por toque: solo cuenta el último, con el total.
  if (!n || (enRacha && !d.repeatEnd)) return null;
  return { t: 'regalo', n, d: (Number(g.diamondCount) || 1) * (Number(d.repeatCount) || 1) };
}
