// Adapters: running an agent binary headless. Shared by every model adapter: spawn with the prompt on
// stdin or in a file, collect stdout, give up on any failure, and read a JSON answer out of loose text.

// Modules
import { execFile, spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// Is it there
/** Whether `binary --version` answers with a version number. */
export async function answersVersion(binary: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(binary, ["--version"], { timeout: 10_000 });
    return /\d+\.\d+/.test(stdout);
  } catch {
    return false;
  }
}

// Running it
/** Spawn `binary args`, write `input` to stdin, resolve with stdout; null on any failure. */
export function runWithStdin(binary: string, args: string[], input: string, timeoutMs: number, env: NodeJS.ProcessEnv = {}): Promise<string | null> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(binary, args, { env: { ...process.env, CI: "1", ...env }, stdio: ["pipe", "pipe", "ignore"] });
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

/** Spawn with the prompt written to a temporary file, for binaries that take `--prompt-file` and not stdin. `args(file)` builds the argument list. */
export async function runWithPromptFile(binary: string, args: (file: string) => string[], prompt: string, timeoutMs: number): Promise<string | null> {
  const dir = await mkdtemp(join(tmpdir(), "vibesmith-prompt-"));
  const file = join(dir, "prompt.md");
  try {
    await writeFile(file, prompt);
    return await runWithStdin(binary, args(file), "", timeoutMs);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Reading the answer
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

/** Every JSON line of a JSONL stream that parses; other lines are skipped. */
export function jsonLines(stdout: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    try {
      out.push(JSON.parse(t) as Record<string, unknown>);
    } catch {
      /* progress text between events */
    }
  }
  return out;
}

/** The text fields of a JSONL event, wherever the agent put them: text, content, message, result, item.text, message.content. */
export function eventText(ev: Record<string, unknown>): string | null {
  const direct = (o: Record<string, unknown>): string | null => {
    for (const key of ["text", "content", "message", "result", "response", "output", "last_assistant_message"]) {
      const v = o[key];
      if (typeof v === "string" && v.trim()) return v;
    }
    return null;
  };
  const own = direct(ev);
  if (own) return own;
  for (const key of ["item", "message", "payload", "delta"]) {
    const v = ev[key];
    if (v && typeof v === "object") {
      const inner = direct(v as Record<string, unknown>);
      if (inner) return inner;
    }
  }
  return null;
}
