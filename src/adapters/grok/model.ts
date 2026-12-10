// Adapter, Grok Build: the model transport. `grok -p` print mode with JSON output; the answer is the
// `text` field. The prompt is the positional argument, last, because headless mode does not read
// stdin. Facts and citations: docs/agents.md. Any failure returns null.

// Modules
import { buildPromptPrompt, normalizePhrase, normalizeSelect, phrasePrompt, selectPrompt } from "../../prompts.js";
import type { Bank, Question } from "../../types.js";
import { answersVersion, parseLooseJson, runWithStdin } from "../transport.js";
import type { ModelAdapter } from "../types.js";

// The binary
export interface GrokOptions {
  binary?: string; // default $GROK_BIN or "grok"
  timeoutMs?: number;
  args?: string[];
}

export function grokBinary(binary?: string): string {
  return binary ?? process.env.GROK_BIN ?? "grok";
}

export const grokAvailable = (binary = grokBinary()) => answersVersion(binary);

// Reading what `grok -p --output-format json` prints
export function extractGrokText(stdout: string): string | null {
  try {
    const envelope = JSON.parse(stdout) as Record<string, unknown>;
    if (typeof envelope.text === "string") return envelope.text;
    if (typeof envelope.result === "string") return envelope.result;
    return null;
  } catch {
    return stdout.trim() || null;
  }
}

// The adapter
export function grokAdapter(opts: GrokOptions = {}): ModelAdapter {
  const binary = grokBinary(opts.binary);
  const timeout = opts.timeoutMs ?? 120_000;
  // Read-only sandbox and one turn: the model reads the prompt and answers. The prompt is the last
  // argument so no list flag can swallow it (examples/README.md, F1).
  const ask = (prompt: string) => runWithStdin(binary, ["-p", "--output-format", "json", "--sandbox", "read-only", "--max-turns", "1", ...(opts.args ?? []), prompt], "", timeout);
  return {
    name: "grok",
    async select(idea: string, bank: Bank) {
      const out = await ask(selectPrompt(idea, bank));
      const text = out ? extractGrokText(out) : null;
      return text ? normalizeSelect(bank, parseLooseJson(text)) : null;
    },
    async phrase(idea: string, q: Question) {
      const out = await ask(phrasePrompt(idea, q));
      const text = out ? extractGrokText(out) : null;
      return text ? normalizePhrase(q, parseLooseJson(text)) : null;
    },
    async buildPrompt(idea, decisionsMd, rulesMd, rulesFile) {
      const out = await ask(buildPromptPrompt(idea, decisionsMd, rulesMd, rulesFile));
      const text = out ? extractGrokText(out)?.trim() ?? "" : "";
      return text.length > 100 ? text : null;
    },
  };
}
