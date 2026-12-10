// Adapter, Muse Code (Meta): the model transport. `muse exec --json` headless with the prompt in a
// file (`--prompt-file`; stdin is not documented), one model step, no approvals. The JSONL event shape
// is not documented, so the answer is the last text any event carries that parses as the JSON the
// prompt asked for. Facts and citations: docs/agents.md. Any failure returns null.

// Modules
import { buildPromptPrompt, normalizePhrase, normalizeSelect, phrasePrompt, selectPrompt } from "../../prompts.js";
import type { Bank, Question } from "../../types.js";
import { answersVersion, eventText, jsonLines, parseLooseJson, runWithPromptFile } from "../transport.js";
import type { ModelAdapter } from "../types.js";

// The binary
export interface MuseOptions {
  binary?: string; // default $MUSE_BIN or "muse"
  timeoutMs?: number;
  args?: string[];
}

export function museBinary(binary?: string): string {
  return binary ?? process.env.MUSE_BIN ?? "muse";
}

export const museAvailable = (binary = museBinary()) => answersVersion(binary);

// Reading what `muse exec --json` prints
/** The last text in the stream that holds a JSON object, else the last text at all. */
export function extractMuseText(stdout: string): string | null {
  const texts = jsonLines(stdout).map(eventText).filter((t): t is string => Boolean(t));
  const withJson = [...texts].reverse().find((t) => parseLooseJson(t));
  return withJson ?? texts[texts.length - 1] ?? (stdout.trim() || null);
}

// The adapter
export function museAdapter(opts: MuseOptions = {}): ModelAdapter {
  const binary = museBinary(opts.binary);
  const timeout = opts.timeoutMs ?? 120_000;
  const ask = (prompt: string) => runWithPromptFile(binary, (file) => ["exec", "--json", "--prompt-file", file, "--max-model-steps", "1", "--disable-approval", "--no-session-log", ...(opts.args ?? [])], prompt, timeout);
  return {
    name: "muse",
    async select(idea: string, bank: Bank) {
      const out = await ask(selectPrompt(idea, bank));
      const text = out ? extractMuseText(out) : null;
      return text ? normalizeSelect(bank, parseLooseJson(text)) : null;
    },
    async phrase(idea: string, q: Question) {
      const out = await ask(phrasePrompt(idea, q));
      const text = out ? extractMuseText(out) : null;
      return text ? normalizePhrase(q, parseLooseJson(text)) : null;
    },
    async buildPrompt(idea, decisionsMd, rulesMd, rulesFile) {
      const out = await ask(buildPromptPrompt(idea, decisionsMd, rulesMd, rulesFile));
      const text = out ? extractMuseText(out)?.trim() ?? "" : "";
      return text.length > 100 ? text : null;
    },
  };
}
