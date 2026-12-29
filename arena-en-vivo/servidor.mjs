// La Arena en Vivo: sirve el juego en esta computadora y le pasa el chat, los likes y los regalos del live.
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';
import { deChat, deLikes, lectorDeRegalos } from './eventos.mjs';
import { anota, foto, tipo, menuGuardado, actualiza } from './fotos.mjs';

const PUERTO = Number(process.env.PUERTO) || 4848;
const AQUI = new URL('./', import.meta.url), GUARDADO = new URL('cuenta.json', AQUI);
const pantallas = new Set();
let estado = { t: 'estado', e: 'sin-cuenta', cuenta: '' }, turno = 0, conexion = null, reloj = null, menu = await menuGuardado(), fotosListas = false;

const manda = ev => { if (ev) for (const r of pantallas) r.write(`data: ${JSON.stringify(ev)}\n\n`); };
function pon(e, detalle = '') {
  if (estado.e !== e || estado.detalle !== detalle) console.log(`[${new Date().toLocaleTimeString()}] ${e} @${estado.cuenta} ${detalle}`);
  estado = { ...estado, e, detalle }; manda(estado);
}

// La lista casi no cambia: se pide una vez por sesión. Si falla, el juego usa sus dibujos y se reintenta al reconectar.
async function traeFotos(c) {
  if (fotosListas) return;
  try { menu = await actualiza(await c.fetchAvailableGifts()); fotosListas = true; manda({ t: 'fotos', menu }); console.log(`Fotos de regalos listas: ${menu.length} de 6`); }
  catch (e) { console.log('Todavía sin fotos de regalos:', String(e?.message || e).split('\n')[0]); }
}

async function conecta(cuenta) {
  const mio = ++turno, vigente = () => mio === turno;
  clearTimeout(reloj);
  const vieja = conexion; conexion = null;
  vieja?.disconnect().catch(() => {});
  estado = { t: 'estado', e: 'conectando', cuenta }; manda(estado);
  if (!cuenta) return pon('sin-cuenta');

  let programado = false, c;
  const otraVez = s => { if (vigente() && !programado) { programado = true; reloj = setTimeout(() => conecta(cuenta), s * 1000); } };
  try {
    // Sin historial: así los comentarios viejos no meten gente a la pelea.
    c = conexion = new TikTokLiveConnection(cuenta, { processInitialData: false });
    const pasa = f => d => { if (vigente()) try { manda(f(d)); } catch (e) { console.error('Mensaje no entendido:', e.message); } };
    c.on(WebcastEvent.CHAT, pasa(deChat));
    c.on(WebcastEvent.LIKE, pasa(deLikes));
    c.on(WebcastEvent.GIFT, pasa((lee => d => { anota(d.gift ?? d.giftDetails); return lee(d); })(lectorDeRegalos())));
    c.on(ControlEvent.ERROR, e => console.error('Aviso de la conexión:', e?.info || e?.message || e));
    c.on(ControlEvent.DISCONNECTED, () => { if (vigente() && estado.e === 'conectado') { pon('esperando', 'Se cortó la conexión'); otraVez(10); } });
    await c.connect();
    if (vigente()) { pon('conectado'); traeFotos(c); } else c.disconnect().catch(() => {});
  } catch (e) {
    if (!vigente()) return;
    const fuera = /offline|isn't online|not online|not live/i.test(`${e?.name} ${e?.constructor?.name} ${e?.message}`);
    pon(fuera ? 'esperando' : 'error', fuera ? 'La cuenta no está en vivo' : String(e?.message || e).slice(0, 200));
    otraVez(fuera ? 30 : 60);
    if (c && !menu.length) traeFotos(c);
  }
}

const cuerpo = async q => { let s = ''; for await (const p of q) { s += p; if (s.length > 5000) throw Error('Muy largo'); } return JSON.parse(s); };
const servidor = http.createServer(async (q, r) => {
  const responde = (n, x, tipo = 'application/json') => { r.writeHead(n, { 'content-type': tipo + '; charset=utf-8', 'cache-control': 'no-store' }); r.end(typeof x === 'string' ? x : JSON.stringify(x)); };
  try {
    // Esta computadora controla. Los demás aparatos del Wi-Fi solo ven: nada de POST.
    const aqui = q.socket.remoteAddress === '127.0.0.1', hosts = aqui ? ['localhost', '127.0.0.1'] : [q.socket.localAddress];
    if (!hosts.some(h => q.headers.host === `${h}:${PUERTO}`) || (!aqui && q.method !== 'GET')) return responde(403, { error: 'No permitido' });
    const ruta = q.url.split('?')[0];
    if (q.method === 'GET' && ruta === '/') return responde(200, await readFile(new URL('index.html', AQUI), 'utf8'), 'text/html');
    if (q.method === 'GET' && ruta === '/eventos') {
      r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      r.write(`data: ${JSON.stringify(estado)}\n\ndata: ${JSON.stringify({ t: 'fotos', menu })}\n\n`); pantallas.add(r); q.on('close', () => pantallas.delete(r)); return;
    }
    if (q.method === 'GET' && ruta.startsWith('/regalo/')) {
      const b = await foto(ruta.slice(8));
      if (!b) return responde(404, { error: 'Sin foto' });
      r.writeHead(200, { 'content-type': tipo(b), 'x-content-type-options': 'nosniff', 'cache-control': 'max-age=86400' }); return r.end(b);
    }
    if (q.method === 'POST' && q.headers['content-type'] === 'application/json') {
      const d = await cuerpo(q);
      if (ruta === '/cuenta') {
        const cuenta = String(d.cuenta || '').trim().replace(/^@/, '');
        if (!/^[\w.]{0,24}$/.test(cuenta)) return responde(400, { error: 'Ese usuario no es válido' });
        await writeFile(GUARDADO, JSON.stringify({ cuenta })); conecta(cuenta); return responde(200, { ok: true });
      }
      // Para probar sin estar en vivo: mismos eventos que manda TikTok.
      if (ruta === '/prueba') { manda(d); return responde(200, { pantallas: pantallas.size }); }
    }
    responde(404, { error: 'No existe' });
  } catch (e) { responde(400, { error: e.message }); }
});
setInterval(() => { for (const r of pantallas) r.write(': sigo aquí\n\n'); }, 20000).unref();
servidor.on('error', e => { const abierto = e.code === 'EADDRINUSE'; console.error(abierto ? `Ya está abierto. Entra a http://localhost:${PUERTO}` : e.message); process.exit(abierto ? 2 : 1); // 2: Iniciar.bat no lo reintenta
 });
servidor.listen(PUERTO, '0.0.0.0', async () => {
  const url = `http://localhost:${PUERTO}`;
  console.log(`La Arena en Vivo: ${url}\nNo cierres esta ventana mientras transmites.`);
  for (const [red, l] of Object.entries(networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal && !/^vEthernet/.test(red)) console.log(`En el cel, con el mismo Wi-Fi: http://${i.address}:${PUERTO}`);
  if (process.platform === 'win32' && !process.env.NO_ABRIR) spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore' });
  let cuenta = ''; try { cuenta = JSON.parse(await readFile(GUARDADO, 'utf8')).cuenta || ''; } catch {}
  conecta(cuenta);
});
