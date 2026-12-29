// Corre el juego de index.html sin navegador para revisar sus reglas.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const nada = () => new Proxy(function () {}, {
  get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator || k === 'then' ? undefined : (t[k] ??= nada()),
  set: (t, k, v) => (t[k] = v, true), apply: nada, construct: nada });
function abre(datos = {}) {
  const window = {}, f = function () {};
  vm.runInNewContext(readFileSync(new URL('index.html', import.meta.url), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1], {
    window, document: nada(), location: { hostname: 'localhost', search: '' }, matchMedia: () => ({ matches: true }), URLSearchParams,
    localStorage: { getItem: () => JSON.stringify(datos), setItem: f }, requestAnimationFrame: f, addEventListener: f, setTimeout: f, setInterval: f, EventSource: f, Image: f, fetch: async () => {} });
  const { arena, __prueba: p } = window;
  return { arena, p, de: n => p.ver().f.find(x => x.n === n), hasta: fase => { for (let i = 0; p.ver().fase !== fase; i++) { assert.ok(i < 1e5, 'no llegó a ' + fase); p.paso(.04); } } };
}

test('lo que da un regalo dura toda la pelea y no pasa a la siguiente', () => {
  const { arena, p, de, hasta } = abre();
  for (let i = 0; i < 10; i++) arena.comentario('u' + i, 'YO');
  p.pelea();
  ['fu', 'pr', 'arma', 'gi'].forEach((_, i) => arena.regalo('u' + i, [5, 20, 30, 99][i], 1));
  hasta('gana');
  ['fu', 'pr', 'arma', 'gi'].forEach((k, i) => assert.ok(de('u' + i)[k], k));
  hasta('sala');
  for (let i = 0; i < 4; i++) arena.comentario('u' + i, 'YO');
  p.pelea();
  for (let i = 0; i < 4; i++) { const f = de('u' + i); assert.ok(!f.fu && !f.pr && !f.arma && !f.gi); }
});

test('ATACA y ESCUDO funcionan escritos de varias formas', () => {
  const { arena, p, de } = abre();
  for (let i = 0; i < 8; i++) arena.comentario('u' + i, '¡YO!');
  p.pelea();
  ['ataca', '¡Atacar!', 'ataque', 'escudo', 'ESCUDO!!'].forEach((x, i) => arena.comentario('u' + i, x));
  assert.ok([0, 1, 2].every(i => de('u' + i).bo > 0) && [3, 4].every(i => de('u' + i).es > 0) && !de('u5').bo);
});

test('YO 1 y YO 2 escogen bando; solo 1 o 2 también', () => {
  const { arena, de } = abre({ modo: 'bandos' });
  ['YO 1', 'yo2!!', '1', '2'].forEach((x, i) => arena.comentario('u' + i, x));
  assert.deepEqual([0, 1, 2, 3].map(i => de('u' + i).e), [0, 1, 0, 1]);
  arena.comentario('nadie', 'YOLO'); arena.comentario('mil', '1000');
  assert.ok(!de('nadie') && !de('mil'));
});
