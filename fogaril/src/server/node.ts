/** Servidor completo en Node: sirve el juego y su API. Con DATABASE_URL guarda en Postgres; sin ella, en memoria y en un archivo. */
import { createReadStream, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { reglas } from "../../tools/huellas.ts";
import { httpHandler } from "./api.ts";
import { MemStore, type Store } from "./store.ts";

const ROOT = fileURLToPath(new URL("../../dist/", import.meta.url));
const PORT = Number(process.env.PORT ?? 8787);
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };

/** Los mismos encabezados de seguridad que pone Vercel: se escriben una sola vez, en vercel.json. */
const SAFE = Object.fromEntries((JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as { headers: { source: string; headers: { key: string; value: string }[] }[] }).headers.find((x) => x.source === "/(.*)")!.headers.map((h) => [h.key.toLowerCase(), h.value]));

/** Lo que es texto viaja comprimido: el juego pesa la tercera parte. Cada archivo se comprime una sola vez. */
const TEXT = /^(text\/|application\/(json|manifest)|image\/svg)/;
const packed = new Map<string, Buffer>();
function pack(f: string, tag: string): Buffer {
  const had = packed.get(f + tag);
  if (had) return had;
  const z = gzipSync(readFileSync(f));
  if (packed.size > 200) packed.clear();
  packed.set(f + tag, z);
  return z;
}

async function openStore(): Promise<Store> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { PgStore } = await import("./pg.ts");
    return new PgStore(postgres(url, { max: Number(process.env.DB_POOL ?? 10), prepare: false, onnotice: () => undefined }));
  }
  const file = process.env.DATA_FILE ?? "";
  const m = new MemStore();
  if (file) {
    if (existsSync(file)) m.load(readFileSync(file, "utf8"));
    let t: NodeJS.Timeout | null = null;
    const write = (): void => {
      if (t) clearTimeout(t);
      t = null;
      writeFileSync(`${file}.nuevo`, m.dump());
      renameSync(`${file}.nuevo`, file);
    };
    m.onSave = () => void (t ??= setTimeout(write, 2000));
    // al apagarse no se pierden los últimos dos segundos
    for (const s of ["SIGINT", "SIGTERM"] as const)
      process.once(s, () => {
        if (t) write();
        process.exit(0);
      });
  }
  return m;
}

/** Atiende el juego y su API sobre un almacén. */
export function serve(store: Store, port: number, ready?: () => void): Server {
  const api = httpHandler({ store, v: reglas() });
  return createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? "/", "http://x");
      const zip = /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
      if (url.pathname === "/api") {
        const parts: Buffer[] = [];
        let size = 0;
        for await (const c of req) {
          size += (c as Buffer).length;
          if (size > 70_000) return void res.writeHead(413).end();
          parts.push(c as Buffer);
        }
        const ip = String(process.env.TRUST_PROXY ? (req.headers["x-forwarded-for"] ?? "").toString().split(",")[0] : req.socket.remoteAddress ?? "");
        const r = await api(new Request(`http://x${url.pathname}`, { method: req.method ?? "GET", ...(req.method === "POST" ? { body: Buffer.concat(parts) } : {}) }), ip);
        const out = Buffer.from(await r.arrayBuffer());
        const small = zip && out.length > 1000;
        res.writeHead(r.status, { ...Object.fromEntries(r.headers), ...(small ? { "content-encoding": "gzip" } : {}) });
        return void res.end(small ? gzipSync(out, { level: 4 }) : out);
      }
      let f = normalize(join(ROOT, decodeURIComponent(url.pathname)));
      if (!f.startsWith(normalize(ROOT))) return void res.writeHead(403).end();
      if (!existsSync(f) || statSync(f).isDirectory()) f = join(ROOT, "index.html");
      if (!existsSync(f)) return void res.writeHead(404).end("Falta construir el juego: npm run build");
      // lo que lleva su huella en el nombre o en la dirección nunca cambia; lo demás se pregunta con su etiqueta
      const hashed = /-[\w-]{8}\.\w+$/.test(f) || (url.pathname.startsWith("/arte/") && url.searchParams.has("v"));
      const st = statSync(f);
      const tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
      const type = TYPES[extname(f)] ?? "application/octet-stream";
      const small = zip && TEXT.test(type);
      const head = { "content-type": type, "cache-control": hashed ? "public, max-age=31536000, immutable" : "public, max-age=300", etag: tag, vary: "accept-encoding", ...SAFE };
      if (req.headers["if-none-match"] === tag) return void res.writeHead(304, head).end();
      if (small) return void res.writeHead(200, { ...head, "content-encoding": "gzip" }).end(pack(f, tag));
      res.writeHead(200, { ...head, "content-length": st.size });
      createReadStream(f).pipe(res);
    })().catch((e: unknown) => {
      console.error(e);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  }).listen(port, ready);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) serve(await openStore(), PORT, () => console.log(`Fogaril en http://localhost:${PORT}`));
