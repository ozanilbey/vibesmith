// End-to-end: run the CLI non-interactively, offline, without create-next-app, into a temp dir.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "cca-e2e-"));
  await run("npx", ["tsx", "src/cli.ts", "demo", "a marketplace where researchers publish and sell fine-tuned models", "--yes", "--depth", "thorough", "--offline", "--no-scaffold", "--no-install", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1" } });
}, 150_000);
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("create-claude-app --yes --offline", () => {
  it("writes the aggregates", async () => {
    const decisions = JSON.parse(await readFile(join(dir, "demo/decisions.json"), "utf8"));
    expect(decisions.decisions).toHaveLength(38);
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

  it("--dry-run writes nothing", async () => {
    const out = await run("npx", ["tsx", "src/cli.ts", "dry", "a simple game I can play with my friends online", "--yes", "--depth", "quick", "--offline", "--dry-run", "--dir", dir], { cwd: join(import.meta.dirname, ".."), timeout: 120_000, env: { ...process.env, CI: "1" } });
    expect(out.stdout).toContain("Dry run");
    await expect(readFile(join(dir, "dry/package.json"))).rejects.toThrow();
  }, 150_000);
});
