/** Empaca el servidor en un solo archivo, api/index.js, que es lo que ejecuta Vercel. Con --revisa solo comprueba que esté al día. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { build } from "esbuild";
import { reglas } from "./huellas.ts";

const OUT = "api/index.js";
const r = await build({ entryPoints: ["src/server/web.ts"], bundle: true, platform: "node", format: "esm", target: "node22", write: false, minify: true, legalComments: "none", define: { __REGLAS__: JSON.stringify(reglas()) }, banner: { js: "// Generado por npm run funcion. No se edita a mano: el código vive en src/server." } });
const text = r.outputFiles[0]!.text;
if (process.argv.includes("--revisa")) {
  let had = "";
  try {
    had = readFileSync(OUT, "utf8");
  } catch { /* todavía no existe */ }
  if (had !== text) {
    console.error("api/index.js está atrasado: corre npm run funcion");
    process.exit(1);
  }
} else {
  mkdirSync("api", { recursive: true });
  writeFileSync(OUT, text);
  console.log(`${OUT}: ${(text.length / 1024).toFixed(0)} kB`);
}
