// Tests: auto-detect. With no --agent and no sugar flag, the CLI looks for the agents' binaries:
// one found means use it and say so, several means ask (or stop under --yes and name the flag),
// none means the null agent: AGENTS.md, no hooks. Fake binaries stand in for the real ones.

// Modules
import { execFile } from "node:child_process";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const exec = promisify(execFile);
const root = join(import.meta.dirname, "..");
const NONE = { CLAUDE_BIN: "/nonexistent/claude", CODEX_BIN: "/nonexistent/codex", GROK_BIN: "/nonexistent/grok", GEMINI_BIN: "/nonexistent/gemini", MUSE_BIN: "/nonexistent/muse" };
let dir: string;

beforeEach(async () => (dir = await mkdtemp(join(tmpdir(), "cca-detect-"))));
afterEach(() => rm(dir, { recursive: true, force: true }));

/** A binary that answers --version like the real one and fails at everything else. */
async function fake(name: string) {
  const file = join(dir, name);
  await writeFile(file, '#!/bin/sh\nif [ "$1" = "--version" ]; then echo "1.2.3"; exit 0; fi\nexit 1\n');
  await chmod(file, 0o755);
  return file;
}

function run(env: Record<string, string>, ...extra: string[]) {
  return exec("npx", ["tsx", "src/cli.ts", "demo", "a marketplace for fine-tuned models", "--yes", "--offline", "--no-scaffold", "--no-install", "--dir", dir, ...extra], { cwd: root, timeout: 120_000, env: { ...process.env, CI: "1", ...NONE, ...env } });
}

describe("auto-detect without --agent", () => {
  it("uses the one agent it finds and says so", async () => {
    const { stdout } = await run({ CODEX_BIN: await fake("codex") });
    expect(stdout).toContain("Found Codex");
    expect(existsSync(join(dir, "demo/.codex/hooks.json"))).toBe(true);
    expect(existsSync(join(dir, "demo/CLAUDE.md"))).toBe(false);
    expect(await readFile(join(dir, "demo/DECISIONS.md"), "utf8")).toContain("create-codex-app");
  }, 150_000);

  it("with none found runs the null agent: AGENTS.md, no hooks", async () => {
    const { stdout } = await run({});
    expect(stdout).toContain("No coding agent found");
    expect(existsSync(join(dir, "demo/AGENTS.md"))).toBe(true);
    expect(existsSync(join(dir, "demo/CLAUDE.md"))).toBe(false);
    expect(existsSync(join(dir, "demo/.claude"))).toBe(false);
    const decisions = JSON.parse(await readFile(join(dir, "demo/decisions.json"), "utf8"));
    expect(decisions.decisions.length).toBe(39);
  }, 150_000);

  it("with several found and --yes stops and names the flag", async () => {
    const env = { CLAUDE_BIN: await fake("claude"), GEMINI_BIN: await fake("gemini") };
    const result = (await run(env).catch((e: unknown) => e)) as { code?: number; stdout: string; stderr: string };
    expect(result.code).toBe(1);
    expect(result.stdout + result.stderr).toMatch(/Several coding agents/);
    expect(result.stdout + result.stderr).toContain("--agent claude");
    expect(result.stdout + result.stderr).toContain("--agent gemini");
    expect(existsSync(join(dir, "demo"))).toBe(false);
  }, 150_000);

  it("a named agent skips detection", async () => {
    const { stdout } = await run({ CLAUDE_BIN: await fake("claude"), GEMINI_BIN: await fake("gemini") }, "--codex");
    expect(stdout).not.toContain("Found");
    expect(existsSync(join(dir, "demo/.codex/hooks.json"))).toBe(true);
  }, 150_000);
});
