/** El servidor como función sin servidor (Vercel u otro que atienda fetch). Necesita DATABASE_URL; sin ella el juego queda en práctica local. */
import postgres from "postgres";
import { httpHandler } from "./api.ts";
import { PgStore } from "./pg.ts";

/** La pone tools/funcion.ts al empacar. */
declare const __REGLAS__: string;
let run: ReturnType<typeof httpHandler> | null = null;
export async function atender(req: Request): Promise<Response> {
  const url = process.env.DATABASE_URL;
  if (!url) return new Response(JSON.stringify({ err: "El mundo todavía no está encendido." }), { status: 503, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  run ??= httpHandler({ v: typeof __REGLAS__ === "string" ? __REGLAS__ : "", store: new PgStore(postgres(url, { max: Number(process.env.DB_POOL ?? 3), idle_timeout: 20, prepare: false, onnotice: () => undefined })) });
  return run(req, (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim());
}
export { atender as GET, atender as POST, atender as OPTIONS };
