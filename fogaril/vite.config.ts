import { defineConfig } from "vite";

/** Dirección pública del juego. En Vercel se sabe sola; en otro lado, SITE_URL=https://… npm run build */
const SITE = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")).replace(/\/+$/, "");

export default defineConfig({
  base: "./",
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  server: { proxy: { "/api": "http://localhost:8787" } },
  plugins: [
    {
      // la imagen que sale al compartir el enlace solo sirve con la dirección completa
      name: "enlace",
      transformIndexHtml: (html) => (SITE ? html.replace('content="./arte/portada.jpg"', `content="${SITE}/arte/portada.jpg"`).replace("</title>", `</title>\n    <link rel="canonical" href="${SITE}/" />\n    <meta property="og:url" content="${SITE}/" />`) : html),
    },
  ],
});
