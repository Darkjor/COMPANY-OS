import { join } from "node:path";
import { AGENTS_DIR, SKILLS_DIR, VAULT_DIR } from "./config.ts";
import { installHats, loadHats } from "./hats.ts";
import { log } from "./log.ts";
import { installSkills, loadSkills, missingSkills } from "./skills.ts";

const vaultHats = join(VAULT_DIR, "_empresa", "hats");
const defaults = join(import.meta.dirname, "..", "..", "hats");
const vaultSkills = join(VAULT_DIR, "_empresa", "skills");
const defaultSkills = join(import.meta.dirname, "..", "..", "skills");
const cmd = process.argv[2] ?? "install";

if (cmd === "list") {
  const hats = loadHats(vaultHats);
  if (hats.length === 0) log.warn(`no hay HATs en ${vaultHats} — corre \`npm run hats\` para sembrarlos`);
  for (const h of hats) log.info(`   ${h.name.padEnd(20)} ${(h.department ?? "?").padEnd(11)} ${(h.model ?? "inherit").padEnd(7)} ${h.tools ? "herramientas limitadas" : "todas las herramientas"}`);
} else if (cmd === "install") {
  const r = installHats(defaults, vaultHats, AGENTS_DIR);
  if (r.seeded.length) log.ok(`vault sembrado con ${r.seeded.length} HATs base: ${r.seeded.join(", ")}`);
  log.ok(`${r.installed.length} HATs instalados en ${AGENTS_DIR}: ${r.installed.join(", ")}`);
  for (const s of r.skipped) log.warn(`omitido ${s}: ya existe un agente con ese nombre que no es de Company OS`);
  const k = installSkills(defaultSkills, vaultSkills, SKILLS_DIR, VAULT_DIR);
  if (k.seeded.length) log.ok(`vault sembrado con ${k.seeded.length} skills base: ${k.seeded.join(", ")}`);
  log.ok(`${k.installed.length} skills instalados en ${SKILLS_DIR}: ${k.installed.join(", ")}`);
  for (const s of k.skipped) log.warn(`omitido skill ${s}: ya existe uno con ese nombre que no es de Company OS`);
  const available = new Set([...k.installed, ...k.skipped, ...loadSkills(SKILLS_DIR).map((x) => x.name)]);
  for (const [hat, miss] of missingSkills(loadHats(vaultHats), available)) log.warn(`${hat} precarga skills que no existen: ${miss.join(", ")}`);
  log.info("   Edita los HATs en el vault y vuelve a correr `npm run hats` para actualizarlos.");
} else {
  log.error(`comando desconocido: ${cmd} (usa: install | list)`);
  process.exitCode = 1;
}
