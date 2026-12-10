// Tests: the model layer. The normalizers against bad model output, and the Claude Code adapter
// against a fake `claude` binary that records its arguments.

// Modules
import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBank } from "../src/bank.js";
import { claudeCodeAdapter, claudeCodeAvailable, extractStructured, extractText, parseLooseJson } from "../src/adapters/claude-code/model.js";
import { normalizePhrase, normalizeSelect } from "../src/prompts.js";

const bank = await loadBank();
const rendering = bank.questions.get("pe.rendering")!.question;

describe("normalizers keep the model honest", () => {
  it("select: unknown ids dropped, unclassified ids default to ask", () => {
    const r = normalizeSelect(bank, { ask: [{ id: "pe.rendering", reason: "seo", essential: true }], skip: [{ id: "pm.pricing", reason: "free game" }, { id: "nope.x", reason: "" }] })!;
    expect(r.ask.find((a) => a.id === "pe.rendering")?.essential).toBe(true);
    expect(r.skip.map((s) => s.id)).toEqual(["pm.pricing"]);
    expect(r.ask.length + r.skip.length).toBe(bank.questions.size);
  });

  it("phrase: rejects a result that drops or invents an option value", () => {
    expect(normalizePhrase(rendering, { prompt: "x", options: [{ value: "ssr", label: "a" }] })).toBeNull();
    expect(normalizePhrase(rendering, { prompt: "x", options: [{ value: "ssr", label: "a" }, { value: "spa", label: "b" }, { value: "zzz", label: "c" }] })).toBeNull();
  });

  it("phrase: accepts a complete rewording and keeps value order", () => {
    const r = normalizePhrase(rendering, { prompt: "Find model pages on Google?", options: [{ value: "spa", label: "No" }, { value: "ssr", label: "Yes, index model pages" }] })!;
    expect(r.options.map((o) => o.value)).toEqual(["ssr", "spa"]);
    expect(r.options[0]!.label).toBe("Yes, index model pages");
  });
});

describe("claude -p output parsing", () => {
  it("prefers structured_output from the JSON envelope", () => {
    const out = JSON.stringify({ type: "result", is_error: false, result: "{\"ask\":[]}", structured_output: { ask: [{ id: "pe.rendering", reason: "seo" }], skip: [] } });
    expect(extractStructured(out)).toEqual({ ask: [{ id: "pe.rendering", reason: "seo" }], skip: [] });
  });

  it("falls back to the last JSON object in the result text, fenced or not", () => {
    expect(extractStructured(JSON.stringify({ type: "result", result: "Sure.\n```json\n{\"prompt\":\"p\",\"options\":[]}\n```" }))).toEqual({ prompt: "p", options: [] });
    expect(extractStructured('not json at all {"a":1}')).toEqual({ a: 1 });
    expect(parseLooseJson("nothing here")).toBeNull();
  });

  it("treats an error envelope as no answer", () => {
    const out = JSON.stringify({ type: "result", is_error: true, result: "Failed to authenticate", structured_output: { ask: [], skip: [] } });
    expect(extractStructured(out)).toBeNull();
    expect(extractText(out)).toBeNull();
  });
});

describe("claude-code adapter with a fake binary", () => {
  it("passes a schema, parses the structured answer, and returns null when the binary fails or is missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fake-claude-"));
    const fake = join(dir, "claude");
    // Echoes a result envelope; records its arguments so the test can see the flags.
    await writeFile(
      fake,
      [
        "#!/bin/sh",
        'if [ "$1" = "--version" ]; then echo "9.9.9 (Claude Code)"; exit 0; fi',
        'printf "%s\\n" "$@" > "$(dirname "$0")/args.txt"',
        'cat > "$(dirname "$0")/stdin.txt"',
        `echo '{"type":"result","is_error":false,"result":"ok","structured_output":{"prompt":"Index model pages?","options":[{"value":"ssr","label":"Yes"},{"value":"spa","label":"No"}]}}'`,
        "",
      ].join("\n"),
    );
    await chmod(fake, 0o755);
    expect(await claudeCodeAvailable(fake)).toBe(true);
    const adapter = claudeCodeAdapter({ binary: fake });
    const r = await adapter.phrase("a model marketplace", rendering);
    expect(r?.prompt).toBe("Index model pages?");
    const { readFile } = await import("node:fs/promises");
    const args = (await readFile(join(dir, "args.txt"), "utf8")).split("\n");
    expect(args).toContain("-p");
    expect(args).toContain("--json-schema");
    expect(args.slice(args.indexOf("--output-format"), args.indexOf("--output-format") + 2)).toEqual(["--output-format", "json"]);
    expect(args[args.indexOf("--json-schema") + 1]).toContain('"prompt"');
    // Headless calls carry none of the user's MCP servers: ~62k cached tokens per call otherwise (F10).
    expect(args).toContain("--strict-mcp-config");
    expect(args.some((a) => a.startsWith("--mcp-config=") && a.includes('"mcpServers":{}'))).toBe(true);
    // The prompt travels on stdin: --tools (and any extra list flag) can then never swallow it.
    const stdin = await readFile(join(dir, "stdin.txt"), "utf8");
    expect(stdin).toContain("a model marketplace");
    expect(args.some((a) => a.includes("a model marketplace"))).toBe(false);
    expect(args[args.indexOf("--tools") + 1] ?? "").not.toMatch(/model marketplace/);

    // buildPrompt: a plain text result comes back as the prompt body.
    await writeFile(fake, ["#!/bin/sh", "cat > /dev/null", `printf '%s' '{"type":"result","is_error":false,"result":"${"# Build\\n".padEnd(120, "x")}"}'`, ""].join("\n"));
    const body = await adapter.buildPrompt("idea", "decisions", "rules", "CLAUDE.md");
    expect(body?.startsWith("# Build")).toBe(true);

    const broken = claudeCodeAdapter({ binary: join(dir, "missing") });
    expect(await broken.phrase("x", rendering)).toBeNull();
    expect(await claudeCodeAvailable(join(dir, "missing"))).toBe(false);

    await writeFile(fake, "#!/bin/sh\nexit 1\n");
    expect(await adapter.select("x", bank)).toBeNull();
  }, 30_000); // spawns several processes; slow under a full parallel run
});
