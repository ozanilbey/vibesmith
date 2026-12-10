// Tests: the four adapters built on the extracted core (Codex, Grok Build, Gemini CLI, Muse Code).
// Each declares its words and capability row, renders its own hooks file from the plan, installs the
// shim, and generates a project that names no other agent. The model transports are tested against
// fake binaries that record their arguments, as the Claude Code one is.

// Modules
import { chmod, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { codexAgent } from "../src/adapters/codex/index.js";
import { codexAdapter, codexAvailable } from "../src/adapters/codex/model.js";
import { geminiAgent } from "../src/adapters/gemini/index.js";
import { geminiAdapter, geminiAvailable } from "../src/adapters/gemini/model.js";
import { grokAgent } from "../src/adapters/grok/index.js";
import { grokAdapter, grokAvailable } from "../src/adapters/grok/model.js";
import { AGENT_NAMES, agentByName } from "../src/adapters/index.js";
import { museAgent } from "../src/adapters/muse/index.js";
import { museAdapter, museAvailable } from "../src/adapters/muse/model.js";
import { DENY_RULES_FILE, SHIM_SCRIPT } from "../src/adapters/shim.js";
import { ALL_CAPABILITIES, type AgentAdapter } from "../src/adapters/types.js";
import { buildPlan } from "../src/apply.js";
import { loadBank } from "../src/bank.js";
import { materialize } from "../src/materialize.js";
import { createRun, finalize } from "../src/resolve.js";

const meta = { name: "demo", idea: "a marketplace for fine-tuned models", depth: "standard", model: "offline", createdAt: "2026-12-09" };
const agents: { agent: AgentAdapter; flag: string; dir: string; hooksFile: string }[] = [
  { agent: codexAgent, flag: "codex", dir: ".codex", hooksFile: ".codex/hooks.json" },
  { agent: grokAgent, flag: "grok", dir: ".grok", hooksFile: ".grok/hooks/vibesmith.json" },
  { agent: geminiAgent, flag: "gemini", dir: ".gemini", hooksFile: ".gemini/settings.json" },
  { agent: museAgent, flag: "muse", dir: ".muse", hooksFile: ".muse/hooks.json" },
];

describe("the registry", () => {
  it("lists every agent, claude first", () => {
    expect(AGENT_NAMES).toEqual(["claude", "codex", "grok", "gemini", "muse"]);
    for (const { agent, flag } of agents) expect(agentByName(flag)).toBe(agent);
  });

  it("every adapter has the full capability row, because every one runs pre-tool and stop hooks and the shim enforces denials", () => {
    for (const { agent } of agents) expect(agent.capabilities, agent.name).toEqual(ALL_CAPABILITIES);
  });

  it("every adapter's words are its own and its skills live in the cross-agent folder", () => {
    const seen = new Set<string>();
    for (const { agent, flag, dir } of agents) {
      const w = agent.context.words;
      expect(w.generator).toBe(`create-${flag}-app`);
      expect(w.package).toBe(`@vibesmith/${flag}`);
      expect(w.skillsDir).toBe(".agents/skills");
      expect(w.hooksDir.startsWith(dir + "/")).toBe(true);
      expect(w.settingsFile.startsWith(dir + "/")).toBe(true);
      expect(seen.has(w.agent)).toBe(false);
      seen.add(w.agent);
    }
  });
});

describe("hooks files", () => {
  const plan = (agent: AgentAdapter, bank: Awaited<ReturnType<typeof loadBank>>) => buildPlan(bank, finalize(bank, createRun(bank)), agent.capabilities);

  it("Codex: Claude-shaped hooks.json, apply_patch and shell matchers, relative shim commands, a deny entry for every tool", async () => {
    const bank = await loadBank({ words: codexAgent.context.words });
    const p = plan(codexAgent, bank);
    const merges = codexAgent.enforcement.settingsMerges(p.hooks, p.denies.map((d) => d.rule));
    const settings = merges.get(".codex/hooks.json") as { hooks: Record<string, { matcher?: string; hooks: { command: string }[] }[]> };
    expect(settings).toBeDefined();
    const pre = settings.hooks.PreToolUse!;
    expect(pre.some((e) => /apply_patch/.test(e.matcher ?? "") && /Edit\|Write/.test(e.matcher ?? ""))).toBe(true);
    expect(pre.some((e) => /shell/.test(e.matcher ?? ""))).toBe(true);
    expect(pre.flatMap((e) => e.hooks).every((h) => h.command.includes(`.codex/hooks/${SHIM_SCRIPT}`))).toBe(true);
    expect(pre.some((e) => e.matcher === ".*" && e.hooks.some((h) => h.command.endsWith(" deny")))).toBe(true);
    expect(settings.hooks.Stop![0]!.hooks[0]!.command).toContain("hook-stop-check");
  });

  it("Gemini: hooks under settings.json, BeforeTool with Gemini tool names, AfterAgent for the stop hook, millisecond timeouts", async () => {
    const bank = await loadBank({ words: geminiAgent.context.words });
    const p = plan(geminiAgent, bank);
    const settings = geminiAgent.enforcement.settingsMerges(p.hooks, p.denies.map((d) => d.rule)).get(".gemini/settings.json") as { hooks: Record<string, { matcher?: string; hooks: { name: string; command: string; timeout: number }[] }[]> };
    expect(Object.keys(settings.hooks).sort()).toEqual(["AfterAgent", "BeforeTool"]);
    expect(settings.hooks.BeforeTool!.some((e) => /write_file/.test(e.matcher ?? "") && /replace/.test(e.matcher ?? "") && /run_shell_command/.test(e.matcher ?? ""))).toBe(true);
    const stop = settings.hooks.AfterAgent![0]!;
    expect(stop.matcher).toBeUndefined();
    expect(stop.hooks[0]!.timeout).toBe(600_000);
    expect(stop.hooks[0]!.command).toContain("$GEMINI_PROJECT_DIR");
  });

  it("Grok Build: its own hooks file under .grok/hooks, Claude tool names, the workspace root variable", async () => {
    const bank = await loadBank({ words: grokAgent.context.words });
    const p = plan(grokAgent, bank);
    const settings = grokAgent.enforcement.settingsMerges(p.hooks, p.denies.map((d) => d.rule)).get(".grok/hooks/vibesmith.json") as { hooks: Record<string, { matcher?: string; hooks: { command: string }[] }[]> };
    expect(settings.hooks.PreToolUse!.some((e) => e.matcher === "Edit|Write|Bash")).toBe(true);
    expect(settings.hooks.PreToolUse![0]!.hooks[0]!.command).toContain("GROK_WORKSPACE_ROOT");
    expect(settings.hooks.Stop).toBeDefined();
  });

  it("Muse Code: hooks.json with relative commands, since Muse clears the environment", async () => {
    const bank = await loadBank({ words: museAgent.context.words });
    const p = plan(museAgent, bank);
    const settings = museAgent.enforcement.settingsMerges(p.hooks, p.denies.map((d) => d.rule)).get(".muse/hooks.json") as { hooks: Record<string, { hooks: { command: string }[] }[]> };
    expect(settings.hooks.PreToolUse![0]!.hooks[0]!.command).toMatch(/^node \.\/\.muse\/hooks\//);
    expect(settings.hooks.Stop).toBeDefined();
  });

  it("no hooks and no denials means no settings file and no shim", async () => {
    for (const { agent } of agents) {
      expect(agent.enforcement.settingsMerges([], []).size).toBe(0);
      expect((await agent.enforcement.files!([], [], { ...agent.context.words, name: "x", idea: "y" })).size).toBe(0);
    }
  });
});

describe("a generated project per agent", () => {
  let dir: string;
  afterEach(async () => dir && rm(dir, { recursive: true, force: true }));

  for (const { agent, dir: agentDir, hooksFile } of agents) {
    it(`${agent.name}: writes its own files, the shim and the deny rules, and names no other agent`, async () => {
      dir = await mkdtemp(join(tmpdir(), "cca-agent-"));
      const bank = await loadBank({ words: agent.context.words });
      const run = finalize(bank, createRun(bank));
      const plan = buildPlan(bank, run, agent.capabilities);
      const result = await materialize(dir, bank, run, plan, meta, agent);
      const top = await readdir(dir);
      expect(top).toContain(agentDir);
      expect(top).toContain("AGENTS.md");
      expect(top).not.toContain("CLAUDE.md");
      expect(top).toContain(agent.context.words.rulesFile);
      expect(result.written).toContain(hooksFile);
      expect(result.written).toContain(`${agent.context.words.hooksDir}/${SHIM_SCRIPT}`);
      expect(result.written).toContain(`${agent.context.words.hooksDir}/${DENY_RULES_FILE}`);
      expect(result.written).toContain(`${agent.context.words.hooksDir}/hook-protect-secrets.sh`);
      expect(result.written).toContain(".agents/skills/revisit-decision/SKILL.md");
      expect(result.written.some((f) => f.startsWith(".claude/"))).toBe(false);
      const rules = await readFile(join(dir, agent.context.words.rulesFile), "utf8");
      expect(rules).toContain("## Hooks and denials");
      expect(rules.replace(/CLAUDE_PROJECT_DIR/g, "")).not.toMatch(/claude/i);
      const decisions = await readFile(join(dir, "DECISIONS.md"), "utf8");
      expect(decisions).not.toMatch(/claude/i);
      expect(decisions).not.toContain("## Not enforced by this agent");
      const denyRules = JSON.parse(await readFile(join(dir, agent.context.words.hooksDir, DENY_RULES_FILE), "utf8")) as { deny: string[] };
      expect(denyRules.deny).toContain("Read(./.env)");
      expect(denyRules.deny).toContain(`Edit(./${agent.context.words.settingsFile})`);
      const ignore = await readFile(join(dir, ".prettierignore"), "utf8");
      expect(ignore).toContain(agentDir);
    });
  }
});

describe("model transports against fake binaries", () => {
  let dir: string;
  beforeEach(async () => (dir = await mkdtemp(join(tmpdir(), "cca-fake-"))));
  afterEach(async () => dir && rm(dir, { recursive: true, force: true }));
  const bankP = loadBank();
  const fake = async (name: string, script: string) => {
    const path = join(dir, name);
    await writeFile(path, `#!/bin/sh\n${script}\n`);
    await chmod(path, 0o755);
    return path;
  };

  it("Codex: codex exec --json on stdin, read-only, no approvals; the agent_message item carries the answer", async () => {
    const bank = await bankP;
    const bin = await fake("codex", [`echo "$@" > "$(dirname "$0")/codex-args"`, 'cat > /dev/null', `printf '%s\\n' '{"type":"thread.started","thread_id":"t"}' '{"type":"item.completed","item":{"type":"agent_message","text":"{\\"ask\\":[{\\"id\\":\\"pe.rendering\\",\\"reason\\":\\"seo\\"}],\\"skip\\":[]}"}}' '{"type":"turn.completed","usage":{}}'`].join("\n"));
    const r = await codexAdapter({ binary: bin }).select("idea", bank);
    expect(r?.ask.find((a) => a.id === "pe.rendering")?.reason).toBe("seo");
    const args = await readFile(join(dir, "codex-args"), "utf8");
    expect(args).toContain("exec");
    expect(args).toContain("--json");
    expect(args).toMatch(/--sandbox read-only|-s read-only/);
    expect(args).toMatch(/--ask-for-approval never|-a never/);
    expect(args).toContain("--skip-git-repo-check");
    expect(args.trim().endsWith(" -")).toBe(true);
  });

  it("Gemini: the answer is the response field; the prompt goes on stdin", async () => {
    const bank = await bankP;
    const bin = await fake("gemini", [`echo "$@" > "$(dirname "$0")/gemini-args"`, 'cat > /dev/null', `printf '%s' '{"session_id":"s","response":"\`\`\`json\\n{\\"ask\\":[],\\"skip\\":[{\\"id\\":\\"pm.pricing\\",\\"reason\\":\\"free\\"}]}\\n\`\`\`","stats":{}}'`].join("\n"));
    const r = await geminiAdapter({ binary: bin }).select("idea", bank);
    expect(r?.skip.map((s) => s.id)).toEqual(["pm.pricing"]);
    const args = await readFile(join(dir, "gemini-args"), "utf8");
    expect(args).toContain("--output-format json");
    expect(args).toContain("--approval-mode plan");
  });

  it("Grok Build: print mode with JSON output; the answer is the text field", async () => {
    const bank = await bankP;
    const bin = await fake("grok", [`echo "$@" > "$(dirname "$0")/grok-args"`, `printf '%s' '{"text":"{\\"ask\\":[],\\"skip\\":[]}","stopReason":"end","sessionId":"s"}'`].join("\n"));
    const r = await grokAdapter({ binary: bin }).select("idea", bank);
    expect(r).not.toBeNull();
    expect(r!.ask.length + r!.skip.length).toBe(bank.questions.size);
    const args = await readFile(join(dir, "grok-args"), "utf8");
    expect(args).toContain("-p");
    expect(args).toContain("--output-format json");
    expect(args).toContain("--sandbox read-only");
  });

  it("Muse Code: muse exec --json with the prompt in a file; the last text in the stream is the answer", async () => {
    const bank = await bankP;
    const bin = await fake("muse", [`echo "$@" > "$(dirname "$0")/muse-args"`, `printf '%s\\n' '{"type":"turn/started"}' '{"type":"item/completed","item":{"type":"assistant_message","text":"{\\"ask\\":[],\\"skip\\":[]}"}}' '{"type":"turn/completed"}'`].join("\n"));
    const r = await museAdapter({ binary: bin }).select("idea", bank);
    expect(r).not.toBeNull();
    const args = await readFile(join(dir, "muse-args"), "utf8");
    expect(args).toContain("exec");
    expect(args).toContain("--json");
    expect(args).toContain("--prompt-file");
  });

  it("every transport returns null when the binary fails, and availability follows --version", async () => {
    const bank = await bankP;
    const bad = await fake("bad", 'if [ "$1" = "--version" ]; then echo "1.2.3"; exit 0; fi\ncat > /dev/null\nexit 1');
    for (const make of [codexAdapter, geminiAdapter, grokAdapter, museAdapter]) {
      const a = make({ binary: bad });
      expect(await a.select("idea", bank)).toBeNull();
      expect(await a.buildPrompt("idea", "d", "r", "AGENTS.md")).toBeNull();
    }
    const missing = join(dir, "no-such-binary");
    for (const available of [codexAvailable, geminiAvailable, grokAvailable, museAvailable]) {
      expect(await available(bad)).toBe(true);
      expect(await available(missing)).toBe(false);
    }
  });
});
