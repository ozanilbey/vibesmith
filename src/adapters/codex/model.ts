// Adapter, Codex: the model transport. `codex exec` headless, read-only sandbox, no approvals, JSONL
// events on stdout with the answer in the agent_message item; the prompt goes on stdin (`-`). Facts
// and citations: docs/agents.md. Any failure returns null and the run continues with generic wording.

// Modules
import { buildPromptPrompt, normalizePhrase, normalizeSelect, phrasePrompt, phraseSchema, selectPrompt, selectSchema } from "../../prompts.js";
import type { Bank, Question } from "../../types.js";
import { answersVersion, eventText, jsonLines, parseLooseJson, runWithStdin } from "../transport.js";
import type { ModelAdapter } from "../types.js";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The binary
export interface CodexOptions {
  binary?: string; // default $CODEX_BIN or "codex"
  timeoutMs?: number;
  args?: string[];
}

export function codexBinary(binary?: string): string {
  return binary ?? process.env.CODEX_BIN ?? "codex";
}

export const codexAvailable = (binary = codexBinary()) => answersVersion(binary);

// Reading what `codex exec --json` prints
/** The agent's final message: the last item.completed event whose item is an agent_message; the last text of any kind otherwise. */
export function extractCodexText(stdout: string): string | null {
  const events = jsonLines(stdout);
  if (events.some((e) => e.type === "turn.failed" || e.type === "error")) return null;
  const messages = events.filter((e) => e.type === "item.completed" && (e.item as Record<string, unknown> | undefined)?.type === "agent_message");
  const last = messages.length ? messages[messages.length - 1]! : [...events].reverse().find((e) => eventText(e));
  return last ? eventText(last) : parseLooseJson(stdout) ? stdout : null;
}

// The adapter
export function codexAdapter(opts: CodexOptions = {}): ModelAdapter {
  const binary = codexBinary(opts.binary);
  const timeout = opts.timeoutMs ?? 120_000;
  const ask = async (prompt: string, schema?: object): Promise<string | null> => {
    // Read-only sandbox and no approvals: the call is one turn that answers and stops. --skip-git-repo-check
    // because the scaffolder runs outside any repository; --ephemeral keeps no session files.
    // The schema goes in a file (--output-schema takes a path); the prompt on stdin (`-`), never as an argument.
    let schemaDir: string | null = null;
    const args = ["exec", "--json", "--sandbox", "read-only", "--ask-for-approval", "never", "--skip-git-repo-check", "--ephemeral", ...(opts.args ?? [])];
    if (schema) {
      schemaDir = await mkdtemp(join(tmpdir(), "vibesmith-schema-"));
      const file = join(schemaDir, "schema.json");
      await writeFile(file, JSON.stringify(schema));
      args.push("--output-schema", file);
    }
    try {
      return await runWithStdin(binary, [...args, "-"], prompt, timeout);
    } finally {
      if (schemaDir) await rm(schemaDir, { recursive: true, force: true });
    }
  };
  return {
    name: "codex",
    async select(idea: string, bank: Bank) {
      const out = await ask(selectPrompt(idea, bank), selectSchema);
      const text = out ? extractCodexText(out) : null;
      return text ? normalizeSelect(bank, parseLooseJson(text)) : null;
    },
    async phrase(idea: string, q: Question) {
      const out = await ask(phrasePrompt(idea, q), phraseSchema);
      const text = out ? extractCodexText(out) : null;
      return text ? normalizePhrase(q, parseLooseJson(text)) : null;
    },
    async buildPrompt(idea, decisionsMd, rulesMd, rulesFile) {
      const out = await ask(buildPromptPrompt(idea, decisionsMd, rulesMd, rulesFile));
      const text = out ? extractCodexText(out)?.trim() ?? "" : "";
      return text.length > 100 ? text : null;
    },
  };
}
