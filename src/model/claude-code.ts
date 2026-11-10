// Model adapter over the Claude Code binary: `claude -p` with JSON output and a JSON schema for
// structured output. Nothing else in the code base knows the binary exists. Reuses the
// engineer's Claude Code login; no API key, no other provider. Any failure returns null and the
// run continues with generic wording.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Bank, Question } from "../types.js";
import { buildPromptPrompt, normalizePhrase, normalizeSelect, phrasePrompt, phraseSchema, selectPrompt, selectSchema, type ModelAdapter, type PhraseResult, type SelectResult } from "./index.js";

const run = promisify(execFile);

export interface ClaudeCodeOptions {
  binary?: string; // default $CLAUDE_BIN or "claude"
  timeoutMs?: number;
  /** Extra args, e.g. ["--model", "sonnet"]. */
  args?: string[];
}

export function claudeBinary(binary?: string): string {
  return binary ?? process.env.CLAUDE_BIN ?? "claude";
}

export async function claudeCodeAvailable(binary = claudeBinary()): Promise<boolean> {
  try {
    const { stdout } = await run(binary, ["--version"], { timeout: 10_000 });
    return /\d+\.\d+/.test(stdout);
  } catch {
    return false;
  }
}

/** Last JSON object in a text, fenced or not. */
export function parseLoose(text: string): unknown | null {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].pop();
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * The answer from a `claude -p --output-format json` result. With --json-schema the result
 * carries `structured_output`; without it, the answer is the `result` text, parsed defensively.
 */
export function extractStructured(stdout: string): unknown | null {
  let envelope: unknown;
  try {
    envelope = JSON.parse(stdout);
  } catch {
    return parseLoose(stdout);
  }
  if (Array.isArray(envelope)) {
    const events = envelope as unknown[];
    envelope = [...events].reverse().find((e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "result") ?? events[events.length - 1];
  }
  if (!envelope || typeof envelope !== "object") return null;
  const r = envelope as Record<string, unknown>;
  if (r.is_error === true) return null;
  if (r.structured_output && typeof r.structured_output === "object") return r.structured_output;
  if (typeof r.result === "string") return parseLoose(r.result);
  return null;
}

/** The plain text of a `--output-format json` result. */
export function extractText(stdout: string): string | null {
  try {
    const envelope = JSON.parse(stdout) as Record<string, unknown>;
    if (envelope.is_error === true) return null;
    return typeof envelope.result === "string" ? envelope.result : null;
  } catch {
    return stdout.trim() || null;
  }
}

export function claudeCodeAdapter(opts: ClaudeCodeOptions = {}): ModelAdapter {
  const binary = claudeBinary(opts.binary);
  const timeout = opts.timeoutMs ?? 120_000;
  const exec = async (prompt: string, schema?: object): Promise<string | null> => {
    try {
      // No tools: the model only reads the prompt and answers, so a call is one turn.
      const args = ["-p", "--output-format", "json", "--tools", "", ...(schema ? ["--json-schema", JSON.stringify(schema)] : []), ...(opts.args ?? []), prompt];
      const { stdout } = await run(binary, args, { timeout, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, CI: "1" } });
      return stdout;
    } catch {
      return null;
    }
  };
  return {
    name: "claude-code",
    async select(idea: string, bank: Bank): Promise<SelectResult | null> {
      const out = await exec(selectPrompt(idea, bank), selectSchema);
      return out ? normalizeSelect(bank, extractStructured(out)) : null;
    },
    async phrase(idea: string, q: Question): Promise<PhraseResult | null> {
      const out = await exec(phrasePrompt(idea, q), phraseSchema);
      return out ? normalizePhrase(q, extractStructured(out)) : null;
    },
    async buildPrompt(idea, decisionsMd, rulesMd) {
      const out = await exec(buildPromptPrompt(idea, decisionsMd, rulesMd));
      if (!out) return null;
      const text = extractText(out)?.trim() ?? "";
      return text.length > 100 ? text : null;
    },
  };
}
