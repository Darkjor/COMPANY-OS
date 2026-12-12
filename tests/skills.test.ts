import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadHats, parseHat, toAgentFile } from "../src/core/hats.ts";
import { SKILL_MARKER, hatSkills, installSkills, loadSkills, missingSkills } from "../src/core/skills.ts";

const ROOT = join(import.meta.dirname, "..");
const DEFAULT_SKILLS = join(ROOT, "skills");

describe("skills base del repo", () => {
  it("cada skill del repo se lee y cada HAT precarga solo skills que existen", () => {
    const names = new Set(loadSkills(DEFAULT_SKILLS).map((s) => s.name));
    expect(names).toEqual(new Set(["presupuesto-agente", "vault-convenciones"]));
    expect(missingSkills(loadHats(join(ROOT, "hats")), names)).toEqual([]);
  });

  it("todos los HATs precargan presupuesto-agente y conservan su línea de tope", () => {
    for (const h of loadHats(join(ROOT, "hats"))) {
      expect(hatSkills(h)).toContain("presupuesto-agente");
      expect(h.body).toMatch(/Tope de llamadas a herramientas:\s*\d+/);
      expect(h.body).not.toContain("C:\\Users");
    }
  });
});

describe("campo skills en el HAT", () => {
  it("pasa al archivo del agente y se lee como lista", () => {
    const hat = parseHat("---\nname: x\ndescription: d\nskills: [a, b]\n---\ncuerpo", "x.md")!;
    expect(toAgentFile(hat)).toContain("skills: [a, b]\n");
    expect(hatSkills(hat)).toEqual(["a", "b"]);
  });
});

describe("installSkills", () => {
  it("siembra el vault, cambia {{VAULT}} por la ruta real y no pisa un skill escrito a mano", () => {
    const root = mkdtempSync(join(tmpdir(), "cos-skills-"));
    const vaultSkills = join(root, "vault", "_empresa", "skills");
    const skillsDir = join(root, "skills");
    mkdirSync(join(skillsDir, "presupuesto-agente"), { recursive: true });
    writeFileSync(join(skillsDir, "presupuesto-agente", "SKILL.md"), "---\nname: presupuesto-agente\ndescription: mío\n---\nhecho a mano\n");

    const r = installSkills(DEFAULT_SKILLS, vaultSkills, skillsDir, "/ruta/al/vault");
    expect(r.seeded.sort()).toEqual(["presupuesto-agente", "vault-convenciones"]);
    expect(r.skipped).toEqual(["presupuesto-agente"]);
    expect(readFileSync(join(skillsDir, "presupuesto-agente", "SKILL.md"), "utf8")).toContain("hecho a mano");

    const installed = readFileSync(join(skillsDir, "vault-convenciones", "SKILL.md"), "utf8");
    expect(installed).toContain("/ruta/al/vault");
    expect(installed).not.toContain("{{VAULT}}");
    expect(installed).toContain(SKILL_MARKER);
    expect(existsSync(join(vaultSkills, "vault-convenciones", "SKILL.md"))).toBe(true);

    const again = installSkills(DEFAULT_SKILLS, vaultSkills, skillsDir, "/ruta/al/vault");
    expect(again.seeded).toEqual([]);
    expect(again.installed).toEqual(["vault-convenciones"]);
  });
});
