// Adapter, Claude Code: the model transport. `claude -p` with JSON output and a JSON schema for
// structured output; nothing outside this folder knows the binary exists. Reuses the engineer's Claude Code login,
// no API key, no other provider. Any failure returns null and the run continues with generic wording.

// Modules
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { buildPromptPrompt, normalizePhrase, normalizeSelect, phrasePrompt, phraseSchema, selectPrompt, selectSchema } from "../../prompts.js";
import type { Bank, Question } from "../../types.js";
import type { ModelAdapter, PhraseResult, SelectResult } from "../types.js";

const execFileAsync = promisify(execFile);

// The binary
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
    const { stdout } = await execFileAsync(binary, ["--version"], { timeout: 10_000 });
    return /\d+\.\d+/.test(stdout);
  } catch {
    return false;
  }
}

// Reading what `claude -p` prints
/** Last JSON object in a text, fenced or not. */
export function parseLooseJson(text: string): unknown | null {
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
    return parseLooseJson(stdout);
  }
  if (Array.isArray(envelope)) {
    const events = envelope as unknown[];
    envelope = [...events].reverse().find((e) => e && typeof e === "object" && (e as Record<string, unknown>).type === "result") ?? events[events.length - 1];
  }
  if (!envelope || typeof envelope !== "object") return null;
  const r = envelope as Record<string, unknown>;
  if (r.is_error === true) return null;
  if (r.structured_output && typeof r.structured_output === "object") return r.structured_output;
  if (typeof r.result === "string") return parseLooseJson(r.result);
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

// Running the binary
/** Spawn `binary args`, write `input` to stdin, resolve with stdout; null on any failure. */
export function runWithStdin(binary: string, args: string[], input: string, timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(binary, args, { env: { ...process.env, CI: "1" }, stdio: ["pipe", "pipe", "ignore"] });
    } catch {
      return resolve(null);
    }
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => child.kill(), timeoutMs);
    let settled = false;
    const done = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    child.on("error", () => done(null));
    child.stdout?.on("data", (c: Buffer) => chunks.push(c));
    child.on("close", (code) => done(code === 0 ? Buffer.concat(chunks).toString("utf8") : null));
    child.stdin?.on("error", () => {}); // EPIPE when the binary exits before reading
    child.stdin?.end(input);
  });
}

// The adapter
export function claudeCodeAdapter(opts: ClaudeCodeOptions = {}): ModelAdapter {
  const binary = claudeBinary(opts.binary);
  const timeout = opts.timeoutMs ?? 120_000;
  const ask = async (prompt: string, schema?: object): Promise<string | null> => {
    // No tools: the model only reads the prompt and answers, so a call is one turn. The prompt
    // goes on stdin, never as a positional argument: `--tools` (and `--mcp-config`) are list
    // flags that swallow a following argument, which is how the build prompt went missing
    // (examples/README.md, F1). Stdin also has no ARG_MAX.
    // No MCP servers either: with the user's own servers attached every call read ~62k cached
    // tokens of tool context the model never uses (examples/README.md, F10). Both list flags take
    // the `=` form so nothing after them can be read as a value.
    const args = ["-p", "--output-format", "json", "--tools", "", "--strict-mcp-config", '--mcp-config={"mcpServers":{}}', ...(schema ? ["--json-schema", JSON.stringify(schema)] : []), ...(opts.args ?? [])];
    return runWithStdin(binary, args, prompt, timeout);
  };
  return {
    name: "claude-code",
    async select(idea: string, bank: Bank): Promise<SelectResult | null> {
      const out = await ask(selectPrompt(idea, bank), selectSchema);
      return out ? normalizeSelect(bank, extractStructured(out)) : null;
    },
    async phrase(idea: string, q: Question): Promise<PhraseResult | null> {
      const out = await ask(phrasePrompt(idea, q), phraseSchema);
      return out ? normalizePhrase(q, extractStructured(out)) : null;
    },
    async buildPrompt(idea, decisionsMd, rulesMd, rulesFile) {
      const out = await ask(buildPromptPrompt(idea, decisionsMd, rulesMd, rulesFile));
      if (!out) return null;
      const text = extractText(out)?.trim() ?? "";
      return text.length > 100 ? text : null;
    },
  };
}
