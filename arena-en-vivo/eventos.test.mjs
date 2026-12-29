import test from 'node:test';
import assert from 'node:assert/strict';
import { User, Gift, WebcastChatMessage, WebcastLikeMessage, WebcastGiftMessage } from 'tiktok-live-connector';
import { deChat, deLikes, deRegalo } from './eventos.mjs';

// Pasa por el codificador real de la librería, para avisar si una versión nueva cambia los nombres de los campos.
const lleno = (M, o) => ({ ...M.decode(new Uint8Array()), ...o });
const real = (M, o) => M.decode(M.encode(lleno(M, o.gift ? { ...o, gift: lleno(Gift, o.gift) } : o)).finish());
const user = lleno(User, { displayId: 'ana.gdl' });

test('comentario', () => assert.deepEqual(deChat(real(WebcastChatMessage, { user, content: ' YO ' })), { t: 'chat', n: 'ana.gdl', x: 'YO' }));
test('comentario con mención', () => assert.equal(deChat({ user, content: '@Beto Ruiz', atUser: { displayId: 'beto' } }).x, '@beto'));
test('likes', () => assert.deepEqual(deLikes(real(WebcastLikeMessage, { user, count: 15 })), { t: 'likes', n: 15 }));
test('regalo en racha solo cuenta al terminar', () => {
  const g = { user, repeatCount: 3, gift: { combo: true, type: 1, diamondCount: 5 } };
  assert.equal(deRegalo(real(WebcastGiftMessage, { ...g, repeatEnd: 0 })), null);
  assert.deepEqual(deRegalo(real(WebcastGiftMessage, { ...g, repeatEnd: 1 })), { t: 'regalo', n: 'ana.gdl', d: 15 });
});
test('regalo sin racha', () => assert.equal(deRegalo(real(WebcastGiftMessage, { user, repeatCount: 1, gift: { type: 2, diamondCount: 99 } })).d, 99));
test('esquema anterior', () => {
  assert.equal(deChat({ user: { uniqueId: 'x' }, comment: 'YO' }).n, 'x');
  assert.equal(deLikes({ likeCount: 2 }).n, 2);
});
