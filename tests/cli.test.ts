// Tests: the CLI end to end. Non-interactive runs, offline, without create-next-app, into a temp dir.

// Modules
import { execFile } from "node:child_process";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "cca-e2e-"));
  await run("npx", ["tsx", "src/cli.ts", "demo", "a marketplace where researchers publish and sell fine-tuned models", "--claude", "--yes", "--depth", "thorough", "--offline", "--no-scaffold", "--no-install", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1" } });
}, 150_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("create-claude-app --yes --offline", () => {
  it("writes the aggregates", async () => {
    const decisions = JSON.parse(await readFile(join(dir, "demo/decisions.json"), "utf8"));
    expect(decisions.decisions).toHaveLength(39);
    expect(decisions.model).toBe("offline");
    const md = await readFile(join(dir, "demo/DECISIONS.md"), "utf8");
    expect(md).toContain("## Product management");
    const claude = await readFile(join(dir, "demo/CLAUDE.md"), "utf8");
    expect(claude).toContain("## Security");
    expect(claude).toContain("## Hooks and denials");
    const agents = await readFile(join(dir, "demo/AGENTS.md"), "utf8");
    expect(agents).toContain("CLAUDE.md");
    const settings = JSON.parse(await readFile(join(dir, "demo/.claude/settings.json"), "utf8"));
    expect(settings.hooks.Stop[0].hooks[0].command).toContain("hook-stop-check.sh"); // recommended: block
    expect(settings.hooks.PreToolUse.flatMap((e: { hooks: { command: string }[] }) => e.hooks.map((h) => h.command)).some((c: string) => c.includes("hook-no-client-in-public"))).toBe(true);
    const pkg = JSON.parse(await readFile(join(dir, "demo/package.json"), "utf8"));
    expect(pkg.scripts["check:ssr"]).toBeDefined();
    expect(pkg.scripts.check).toContain("check:");
  });

  it("pins Vitest to the major that clears npm audit (F13)", async () => {
    // Vitest 3 and 4 pull tinypool and @vitest/mocker versions with critical advisories, so the
    // always-on `npm audit --audit-level=high` gate failed on every fresh scaffold. Vitest 5 clears it.
    const pkg = JSON.parse(await readFile(join(dir, "demo/package.json"), "utf8"));
    expect(pkg.devDependencies.vitest).toBe("^5");
    expect(pkg.devDependencies["@vitest/coverage-v8"]).toBe("^5");
  });

  it("recommended answers imply teams from seat pricing", async () => {
    const decisions = JSON.parse(await readFile(join(dir, "demo/decisions.json"), "utf8")) as { decisions: { id: string; value: string; status: string }[] };
    const tenancy = decisions.decisions.find((d) => d.id === "pe.tenancy");
    expect(tenancy).toMatchObject({ value: "teams", status: "implied" });
  });

  it("writes a templated build prompt with the fixed header", async () => {
    const prompt = await readFile(join(dir, "demo/BUILD_PROMPT.md"), "utf8");
    expect(prompt.startsWith("# Build prompt for demo")).toBe(true);
    expect(prompt).toContain("CLAUDE.md");
    expect(prompt).toContain("npm run check");
  });

  it("says so when the model call for the build prompt fails", async () => {
    // A claude that answers --version and fails everything else: the run is "with model", the
    // build prompt falls back to the template, and the CLI must not report a model-written prompt.
    const fake = join(dir, "fake-claude");
    await writeFile(fake, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo "9.9.9 (Claude Code)"; exit 0; fi\ncat > /dev/null\nexit 1\n');
    await chmod(fake, 0o755);
    const out = await run("npx", ["tsx", "src/cli.ts", "fallback", "a simple game I can play with my friends online", "--claude", "--yes", "--depth", "quick", "--no-scaffold", "--no-install", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1", CLAUDE_BIN: fake } });
    const plain = out.stdout.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "");
    expect(plain).toMatch(/BUILD_PROMPT\.md written \(templated; the model call failed\)/);
    const prompt = await readFile(join(dir, "fallback/BUILD_PROMPT.md"), "utf8");
    expect(prompt.startsWith("# Build prompt for fallback")).toBe(true);
  }, 150_000);

  it("--answers without --yes defaults the questions the file does not answer, instead of accepting recommended", async () => {
    const answers = join(dir, "partial-answers.json");
    await writeFile(answers, JSON.stringify({ decisions: [{ id: "pe.database", value: "sqlite", status: "answered" }, { id: "pe.rendering", value: "ssr", status: "answered" }] }));
    await run("npx", ["tsx", "src/cli.ts", "partial", "a notebook for my own garden", "--claude", "--answers", answers, "--depth", "thorough", "--offline", "--no-scaffold", "--no-install", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1" } });
    const decisions = JSON.parse(await readFile(join(dir, "partial/decisions.json"), "utf8")) as { decisions: { id: string; value: string; status: string; source?: string }[] };
    const by = new Map(decisions.decisions.map((d) => [d.id, d]));
    expect(by.get("pe.database")).toMatchObject({ value: "sqlite", status: "answered" });
    expect(by.get("do.hosting")).toMatchObject({ value: "none", status: "implied" });
    expect(by.get("pe.auth")).toMatchObject({ value: "email-password", status: "defaulted" }); // the default, not the recommended
    expect(decisions.decisions.filter((d) => d.status === "answered")).toHaveLength(2);
  }, 150_000);

  it("--agent claude and --claude write the same project (roadmap phase 1: nothing user-visible changes)", async () => {
    await run("npx", ["tsx", "src/cli.ts", "agented", "a marketplace where researchers publish and sell fine-tuned models", "--agent", "claude", "--yes", "--depth", "thorough", "--offline", "--no-scaffold", "--no-install", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1" } });
    for (const f of ["CLAUDE.md", "AGENTS.md", "BUILD_PROMPT.md", ".claude/settings.json", "package.json"]) {
      expect((await readFile(join(dir, "agented", f), "utf8")).replaceAll("agented", "demo"), f).toBe(await readFile(join(dir, "demo", f), "utf8"));
    }
    const decisions = await readFile(join(dir, "agented/DECISIONS.md"), "utf8");
    expect(decisions).not.toContain("## Not enforced by this agent");
    expect(decisions).not.toContain("held as gate");
  }, 150_000);

  it("--agent with an unknown name stops before asking anything and lists the valid names", async () => {
    const result = await run("npx", ["tsx", "src/cli.ts", "nope", "a simple game I can play with my friends online", "--agent", "cursor", "--yes", "--offline", "--no-scaffold", "--no-install", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1" } }).then(
      () => null,
      (e: Error & { code?: number; stdout?: string; stderr?: string }) => e,
    );
    expect(result?.code).toBe(1);
    expect(`${result?.stdout}${result?.stderr}`).toMatch(/Unknown agent "cursor".*Valid: claude, codex, grok, gemini, muse/);
    await expect(readFile(join(dir, "nope/package.json"))).rejects.toThrow();
  }, 150_000);

  it("--dry-run writes nothing", async () => {
    const out = await run("npx", ["tsx", "src/cli.ts", "dry", "a simple game I can play with my friends online", "--claude", "--yes", "--depth", "quick", "--offline", "--dry-run", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1" } });
    expect(out.stdout).toContain("Dry run");
    await expect(readFile(join(dir, "dry/package.json"))).rejects.toThrow();
  }, 150_000);
});
