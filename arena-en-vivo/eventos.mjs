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

// Los regalos en racha mandan un mensaje por toque con el total acumulado. Se pasa solo lo nuevo,
// para que el juego responda al instante y nada se cuente dos veces.
export function lectorDeRegalos() {
  const rachas = new Map();
  return d => {
    const n = usuario(d.user), g = d.gift ?? d.giftDetails ?? {};
    if (!n) return null;
    const total = Math.max(1, Number(d.repeatCount) || 1);
    let c = total;
    if (g.combo ?? (g.type ?? g.giftType) === 1) {
      const k = [n, d.giftId, d.groupId].join('|'), antes = rachas.get(k) ?? 0;
      c = total < antes ? total : total - antes;
      if (d.repeatEnd) rachas.delete(k); else rachas.set(k, total);
      if (rachas.size > 500) rachas.delete(rachas.keys().next().value);
    }
    return c > 0 ? { t: 'regalo', n, g: String(g.name ?? g.giftName ?? '').slice(0, 30), d: Number(g.diamondCount) || 1, c, id: String(g.id ?? d.giftId ?? '') } : null;
  };
}
