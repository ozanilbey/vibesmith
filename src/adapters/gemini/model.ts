// Adapter, Gemini CLI: the model transport. `gemini -p` headless with JSON output; the answer is the
// `response` field. The prompt goes on stdin, where the CLI appends the -p text to it. Plan mode
// keeps the call read-only. Facts and citations: docs/agents.md. Any failure returns null.

// Modules
import { buildPromptPrompt, normalizePhrase, normalizeSelect, phrasePrompt, selectPrompt } from "../../prompts.js";
import type { Bank, Question } from "../../types.js";
import { answersVersion, parseLooseJson, runWithStdin } from "../transport.js";
import type { ModelAdapter } from "../types.js";

// The binary
export interface GeminiOptions {
  binary?: string; // default $GEMINI_BIN or "gemini"
  timeoutMs?: number;
  args?: string[];
}

export function geminiBinary(binary?: string): string {
  return binary ?? process.env.GEMINI_BIN ?? "gemini";
}

export const geminiAvailable = (binary = geminiBinary()) => answersVersion(binary);

// Reading what `gemini --output-format json` prints
export function extractGeminiText(stdout: string): string | null {
  try {
    const envelope = JSON.parse(stdout) as Record<string, unknown>;
    if (envelope.error) return null;
    return typeof envelope.response === "string" ? envelope.response : null;
  } catch {
    return stdout.trim() || null;
  }
}

// The adapter
export function geminiAdapter(opts: GeminiOptions = {}): ModelAdapter {
  const binary = geminiBinary(opts.binary);
  const timeout = opts.timeoutMs ?? 120_000;
  // The prompt on stdin; -p carries only the instruction to answer it, so no ARG_MAX and no flag can
  // swallow it. Plan mode allows read-only tools only, the nearest thing to no tools for one call.
  const ask = (prompt: string) => runWithStdin(binary, ["--output-format", "json", "--approval-mode", "plan", ...(opts.args ?? []), "-p", "Follow the instructions above and answer in exactly the format they ask for."], prompt, timeout);
  return {
    name: "gemini",
    async select(idea: string, bank: Bank) {
      const out = await ask(selectPrompt(idea, bank));
      const text = out ? extractGeminiText(out) : null;
      return text ? normalizeSelect(bank, parseLooseJson(text)) : null;
    },
    async phrase(idea: string, q: Question) {
      const out = await ask(phrasePrompt(idea, q));
      const text = out ? extractGeminiText(out) : null;
      return text ? normalizePhrase(q, parseLooseJson(text)) : null;
    },
    async buildPrompt(idea, decisionsMd, rulesMd, rulesFile) {
      const out = await ask(buildPromptPrompt(idea, decisionsMd, rulesMd, rulesFile));
      const text = out ? extractGeminiText(out)?.trim() ?? "" : "";
      return text.length > 100 ? text : null;
    },
  };
}
