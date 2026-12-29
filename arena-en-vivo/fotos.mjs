// Baja de TikTok las fotos reales de los regalos y las guarda en regalos/ (no se suben al repo: son de TikTok).
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const CARPETA = new URL('./regalos/', import.meta.url);
const DE_TIKTOK = /(^|\.)(tiktokcdn(-\w+)?|ibyteimg|byteimg|ttwstatic)\.com$/;
// Mismos niveles que NIV en index.html: precio mínimo y regalo que se anuncia.
export const NIVELES = [[1, /^rose$/i], [5, /^finger heart$/i], [20, /^perfume$/i], [30, /^doughnut$/i], [99, /^cap$/i], [1000, /^galaxy$/i]];
const fotos = new Map();

const num = v => Number(v) || 0;
const limpia = g => ({
  id: String(g?.id ?? ''), nombre: String(g?.name ?? '').slice(0, 30), monedas: num(g?.diamond_count ?? g?.diamondCount),
  urls: (g?.image?.url_list ?? g?.image?.urlList ?? g?.icon?.url_list ?? g?.icon?.urlList ?? []).filter(u => { try { const x = new URL(u); return x.protocol === 'https:' && DE_TIKTOK.test(x.hostname); } catch { return false; } }),
});

export function anota(g) { const r = limpia(g); if (/^\d+$/.test(r.id) && r.urls.length && !fotos.has(r.id)) fotos.set(r.id, r.urls); return r; }

// El regalo anunciado de cada nivel. Si no existe en la región, el más barato que logra el mismo efecto.
export function elige(lista) {
  const l = lista.map(limpia).filter(r => /^\d+$/.test(r.id) && r.urls.length);
  return NIVELES.flatMap(([m, nombre], i) => {
    const hasta = NIVELES[i + 1]?.[0] ?? Infinity, sirven = l.filter(r => r.monedas >= m && r.monedas < hasta);
    const igual = sirven.find(r => nombre.test(r.nombre)), r = igual ?? sirven.sort((a, b) => a.monedas - b.monedas)[0];
    return r ? [{ i, id: r.id, nombre: r.nombre, monedas: r.monedas, igual: !!igual }] : [];
  });
}

export async function foto(id, baja = fetch) {
  if (!/^\d{1,20}$/.test(id)) return null;
  const archivo = new URL(id, CARPETA);
  try { return await readFile(archivo); } catch {}
  for (const u of fotos.get(id) ?? []) try {
    const r = await baja(u, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!r.ok || !/^image\/(png|webp|jpeg|gif)/.test(r.headers.get('content-type') ?? '')) continue;
    const b = Buffer.from(await r.arrayBuffer());
    if (!b.length || b.length > 3e6) continue;
    await mkdir(CARPETA, { recursive: true }); await writeFile(archivo, b); return b;
  } catch {}
  return null;
}

export const tipo = b => b[0] === 0x89 ? 'image/png' : b[0] === 0xff ? 'image/jpeg' : b[0] === 0x47 ? 'image/gif' : 'image/webp';
export async function menuGuardado() { try { return JSON.parse(await readFile(new URL('menu.json', CARPETA), 'utf8')); } catch { return []; } }
export async function actualiza(lista) {
  if (!Array.isArray(lista) || !lista.length) throw Error('TikTok no mandó la lista de regalos');
  lista.forEach(anota);
  const menu = [];
  for (const r of elige(lista)) if (await foto(r.id)) menu.push(r);
  if (!menu.length) throw Error('No se pudo bajar ninguna foto');
  await writeFile(new URL('menu.json', CARPETA), JSON.stringify(menu));
  return menu;
}
