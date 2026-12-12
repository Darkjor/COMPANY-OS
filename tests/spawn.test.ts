import { describe, expect, it } from "vitest";
import { parseHat } from "../src/core/hats.ts";
import { SpawnRefused, planSpawn } from "../src/core/spawn.ts";

const investigador = parseHat(
  "---\nname: investigador\ndescription: d\nmodel: sonnet\ntools: Read, WebSearch, WebFetch, Write\nmodelos_prohibidos: haiku\ndepartamento: research\n---\ncuerpo",
  "investigador.md",
)!;
const dev = parseHat("---\nname: dev-backend\ndescription: d\nmodel: sonnet\ndepartamento: desarrollo\n---\ncuerpo", "dev.md")!;
const brief = "## Objetivo\nX\n## Contexto\nY mínimo necesario para la tarea.\n## Entregable\nProyectos/demo/research/2026-10-01-x/informe.md";

describe("planSpawn", () => {
  it("only dev HATs keep the Ponytail plugin", () => {
    expect(planSpawn(dev, brief, { vaultDir: "V" }).args).not.toContain("--settings");
    const p = planSpawn(investigador, brief, { vaultDir: "V" });
    expect(JSON.parse(p.args[p.args.indexOf("--settings") + 1])).toEqual({ enabledPlugins: { "ponytail@ponytail": false } });
  });

  it("refuses a session without a HAT", () => {
    expect(() => planSpawn(undefined, brief, { vaultDir: "V" })).toThrow(SpawnRefused);
  });

  it("refuses a model the HAT forbids (haiku for research)", () => {
    expect(() => planSpawn(investigador, brief, { vaultDir: "V", model: "claude-haiku-4-5" })).toThrow(/prohibido/);
  });

  it("uses the HAT's model and tools by default", () => {
    const p = planSpawn(investigador, brief, { vaultDir: "V" });
    expect(p.model).toBe("sonnet");
    expect(p.args).toEqual(expect.arrayContaining(["--agent", "investigador", "--allowedTools", "Read WebSearch WebFetch Write"]));
    expect(p.warnings).toEqual([]);
  });

  it("dev HATs work like a senior: Bash allowed with no prompts, irreversible commands denied", () => {
    const p = planSpawn(dev, brief, { vaultDir: "V" });
    expect(p.args[p.args.indexOf("--allowedTools") + 1]).toContain("Bash");
    expect(p.args).toEqual(expect.arrayContaining(["--disallowedTools", "Bash(git push *)", "Bash(rm -rf *)"]));
    expect(p.warnings).toEqual([]);
    const off = planSpawn(dev, brief, { vaultDir: "V", noBash: true });
    expect(off.args[off.args.indexOf("--allowedTools") + 1]).not.toContain("Bash");
    expect(off.args).not.toContain("--disallowedTools");
  });

  it("department HATs with a tools limit never get Bash", () => {
    const p = planSpawn(investigador, brief, { vaultDir: "V" });
    expect(p.args.join(" ")).not.toContain("Bash");
  });

  it("warns when the brief misses required sections and refuses an empty one", () => {
    expect(planSpawn(investigador, "Investiga cualquier cosa sobre el mercado inmobiliario de Tulum y dame un informe completo por favor.", { vaultDir: "V" }).warnings.join()).toMatch(/faltan secciones/);
    expect(() => planSpawn(investigador, "hola", { vaultDir: "V" })).toThrow(/brief/);
  });
});

it("añade el texto de los skills al system prompt (--agent no los precarga)", () => {
  const hat = parseHat("---\nname: x\ndescription: d\n---\ncuerpo", "x.md")!;
  const brief = "## Objetivo\nProbar.\n## Contexto\nNinguno en particular, es una prueba.\n## Entregable\nNada.";
  const { args } = planSpawn(hat, brief, { vaultDir: "/v", skillsText: "REGLAS" });
  expect(args[args.indexOf("--append-system-prompt") + 1]).toBe("REGLAS");
  expect(planSpawn(hat, brief, { vaultDir: "/v" }).args).not.toContain("--append-system-prompt");
});
