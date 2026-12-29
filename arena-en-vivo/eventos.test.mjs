import test from 'node:test';
import assert from 'node:assert/strict';
import { User, Gift, WebcastChatMessage, WebcastLikeMessage, WebcastGiftMessage } from 'tiktok-live-connector';
import { deChat, deLikes, lectorDeRegalos } from './eventos.mjs';

// Pasa por el codificador real de la librería, para avisar si una versión nueva cambia los nombres de los campos.
const lleno = (M, o) => ({ ...M.decode(new Uint8Array()), ...o });
const real = (M, o) => M.decode(M.encode(lleno(M, o.gift ? { ...o, gift: lleno(Gift, o.gift) } : o)).finish());
const user = lleno(User, { displayId: 'ana.gdl' });

test('comentario', () => assert.deepEqual(deChat(real(WebcastChatMessage, { user, content: ' YO ' })), { t: 'chat', n: 'ana.gdl', x: 'YO' }));
test('comentario con mención', () => assert.equal(deChat({ user, content: '@Beto Ruiz', atUser: { displayId: 'beto' } }).x, '@beto'));
test('likes', () => assert.deepEqual(deLikes(real(WebcastLikeMessage, { user, count: 15 })), { t: 'likes', n: 15 }));
test('una racha entrega solo lo nuevo y nunca repite', () => {
  const lee = lectorDeRegalos(), m = (repeatCount, repeatEnd, groupId = '7') =>
    lee(real(WebcastGiftMessage, { user, giftId: '5655', groupId, repeatCount, repeatEnd, gift: { id: '5655', name: 'Rose', combo: true, type: 1, diamondCount: 1 } }));
  assert.deepEqual(m(1, 0), { t: 'regalo', n: 'ana.gdl', g: 'Rose', d: 1, c: 1, id: '5655' });
  assert.equal(m(4, 0).c, 3);
  assert.equal(m(4, 1), null);
  assert.equal(m(2, 1, '8').c, 2);
});
test('regalo sin racha', () => {
  const r = lectorDeRegalos()(real(WebcastGiftMessage, { user, repeatCount: 1, gift: { name: 'Galaxy', type: 2, diamondCount: 1000 } }));
  assert.equal(r.d, 1000); assert.equal(r.c, 1);
});
test('esquema anterior', () => {
  assert.equal(deChat({ user: { uniqueId: 'x' }, comment: 'YO' }).n, 'x');
  assert.equal(deLikes({ likeCount: 2 }).n, 2);
});
