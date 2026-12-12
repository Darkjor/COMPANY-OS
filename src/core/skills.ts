import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Hat } from "./hats.ts";

/**
 * Shared skills (presupuesto-agente, vault-convenciones, …): text that every HAT used to repeat.
 * Source of truth: `<vault>/_empresa/skills/<name>/SKILL.md`, seeded from the repo's `skills/`.
 * Installed as Claude Code user skills in `~/.claude/skills/<name>/SKILL.md`; HATs preload them with
 * the `skills:` frontmatter field. `{{VAULT}}` in a skill is replaced with the real vault path.
 */
export const SKILL_MARKER = "<!-- company-os:skill";
const FM = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export interface Skill {
  name: string;
  description: string;
  body: string;
}

export function parseSkill(text: string): Skill | null {
  const m = FM.exec(text);
  if (!m) return null;
  const get = (k: string) => new RegExp(`^${k}:\\s*(.*)$`, "m").exec(m[1])?.[1]?.trim();
  const name = get("name");
  const description = get("description");
  if (!name || !/^[a-z0-9-]+$/.test(name) || !description) return null;
  return { name, description, body: m[2].trim() };
}

export function loadSkills(dir: string): Skill[] {
  if (!existsSync(dir)) return [];
  const out: Skill[] = [];
  for (const d of readdirSync(dir)) {
    const file = join(dir, d, "SKILL.md");
    if (!existsSync(file)) continue;
    const s = parseSkill(readFileSync(file, "utf8"));
    if (s && s.name === d) out.push(s);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Skill names a HAT preloads, from `skills: [a, b]` or `skills: a, b`. */
export function hatSkills(hat: Hat): string[] {
  const raw = hat.agentFields.find(([k]) => k === "skills")?.[1] ?? "";
  return raw.replace(/^\[|\]$/g, "").split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
}

export function toSkillFile(skill: Skill, vaultDir: string): string {
  return [
    "---",
    `name: ${skill.name}`,
    `description: ${skill.description}`,
    "---",
    "",
    `${SKILL_MARKER} generado desde el vault de Company OS; edita el vault, no este archivo -->`,
    "",
    skill.body.replaceAll("{{VAULT}}", vaultDir),
    "",
  ].join("\n");
}

export interface SkillInstallResult {
  seeded: string[];
  installed: string[];
  skipped: string[];
}

/** 1) Seed the vault with default skills it lacks. 2) Write every vault skill into the skills dir. */
export function installSkills(defaultsDir: string, vaultSkillsDir: string, skillsDir: string, vaultDir: string): SkillInstallResult {
  const result: SkillInstallResult = { seeded: [], installed: [], skipped: [] };
  mkdirSync(vaultSkillsDir, { recursive: true });
  mkdirSync(skillsDir, { recursive: true });
  if (existsSync(defaultsDir)) {
    for (const d of readdirSync(defaultsDir)) {
      if (!existsSync(join(defaultsDir, d, "SKILL.md")) || existsSync(join(vaultSkillsDir, d))) continue;
      cpSync(join(defaultsDir, d), join(vaultSkillsDir, d), { recursive: true });
      result.seeded.push(d);
    }
  }
  for (const skill of loadSkills(vaultSkillsDir)) {
    const target = join(skillsDir, skill.name, "SKILL.md");
    if (existsSync(target) && !readFileSync(target, "utf8").includes(SKILL_MARKER)) {
      result.skipped.push(skill.name); // a hand-written skill with the same name: never clobber it
      continue;
    }
    mkdirSync(join(skillsDir, skill.name), { recursive: true });
    writeFileSync(target, toSkillFile(skill, vaultDir), "utf8");
    result.installed.push(skill.name);
  }
  return result;
}

/** HAT → skills it preloads that are not installed (Claude Code skips them silently). */
export function missingSkills(hats: Hat[], available: Set<string>): [string, string[]][] {
  return hats.flatMap((h) => {
    const miss = hatSkills(h).filter((s) => !available.has(s));
    return miss.length ? [[h.name, miss] as [string, string[]]] : [];
  });
}
