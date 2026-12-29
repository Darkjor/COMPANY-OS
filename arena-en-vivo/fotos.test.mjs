import test from 'node:test';
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { anota, elige, foto } from './fotos.mjs';

const g = (id, name, diamond_count, url = 'https://p16-webcast.tiktokcdn.com/a.png') => ({ id, name, diamond_count, image: { url_list: [url] } });

test('elige el regalo anunciado y no lo confunde con otro parecido', () => {
  const m = elige([g(8913, 'Rosa', 10), g(5655, 'Rose', 1), g(1, 'TikTok', 1), g(9, 'Hand Hearts', 100), g(8, 'Confetti', 100), g(7, 'Galaxy', 1000)]);
  assert.deepEqual(m.map(r => [r.i, r.nombre, r.igual]), [[0, 'Rose', true], [1, 'Rosa', false], [4, 'Hand Hearts', false], [5, 'Galaxy', true]]);
});
test('ignora fotos que no son de TikTok', () => assert.equal(elige([g(1, 'Rose', 1, 'https://tiktokcdn.com.malo.com/a.png')]).length, 0));
test('baja una vez y luego usa la guardada', async () => {
  const id = '99999999999999'; let veces = 0;
  const baja = async () => { veces++; return new Response(Uint8Array.of(0x89, 1), { headers: { 'content-type': 'image/png' } }); };
  anota({ id, name: 'x', diamondCount: 1, image: { urlList: ['https://p16.tiktokcdn-us.com/x.png'] } });
  try { assert.equal((await foto(id, baja)).length, 2); await foto(id, baja); assert.equal(veces, 1); }
  finally { await rm(new URL('./regalos/' + id, import.meta.url), { force: true }); }
  assert.equal(await foto('../servidor.mjs', baja), null);
});
