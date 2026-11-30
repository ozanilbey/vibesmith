// Tests: the option matrix (examples/matrix.mjs). Which trees it builds, the invariants, the
// composition onto a scaffold, and one offline run end to end.

// Modules
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { combinations, composeOnBase, invariants, runMatrix } from "../examples/matrix.mjs";
import { loadBank } from "../scripts/lib.mjs";

const bank = loadBank();
type Question = { id: string; default: string; options: { value: string; recommended?: boolean }[] };
const questions: Question[] = bank.flatMap((f: { data: { questions?: Question[] } }) => f.data.questions ?? []);
const optionCount = questions.reduce((n, q) => n + q.options.length, 0);
const dirs: string[] = [];
afterAll(() => Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true }))));

describe("combinations", () => {
  it("against the defaults base, one tree per option that is not the default, with unique names", () => {
    const combos = combinations(bank, { bases: ["defaults"] });
    expect(combos).toHaveLength(optionCount - questions.length);
    expect(new Set(combos.map((c) => c.name)).size).toBe(combos.length);
    for (const c of combos) {
      const [id, value] = Object.entries(c.answers)[0]!;
      const q = questions.find((x) => x.id === id)!;
      expect(value).not.toBe(q.default);
      expect(c.base).toBe("defaults");
    }
  });

  it("against the recommended base, one tree per option that is not recommended", () => {
    const combos = combinations(bank, { bases: ["recommended"] });
    expect(combos).toHaveLength(optionCount - questions.length);
    for (const c of combos) {
      const [id, value] = Object.entries(c.answers)[0]!;
      const q = questions.find((x) => x.id === id)!;
      expect(q.options.find((o) => o.value === value)?.recommended).toBeFalsy();
    }
  });

  it("--only limits the questions, and the named combinations come along only when asked", () => {
    expect(combinations(bank, { bases: ["defaults"], only: ["pe.database"] }).map((c) => c.answers)).toEqual([{ "pe.database": "sqlite" }]);
    const named = combinations(bank, { bases: [], named: true });
    expect(named.length).toBeGreaterThan(3);
    for (const c of named) for (const [id, value] of Object.entries(c.answers)) expect(questions.find((q) => q.id === id)?.options.some((o) => o.value === value)).toBe(true);
  });
});

describe("invariants", () => {
  it("reports a missing template, an unreachable check, a leaked placeholder and a hook without a script", async () => {
    const tree = await mkdtemp(join(tmpdir(), "cca-matrix-inv-"));
    dirs.push(tree);
    await mkdir(join(tree, ".claude/hooks"), { recursive: true });
    await writeFile(join(tree, "DECISIONS.md"), "# Decisions\n\n## Not yet generated\n\n- `x`\n");
    await writeFile(join(tree, "package.json"), JSON.stringify({ scripts: { check: "npm run check:fast", "check:fast": "npm run check:types", "check:types": "tsc", "check:lint": "eslint ." } }));
    await writeFile(join(tree, "env.ts"), "export const idea = \"{{idea}}\";\n");
    await writeFile(join(tree, ".claude/settings.json"), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "$CLAUDE_PROJECT_DIR/.claude/hooks/hook-stop-check.sh" }] }] } }));
    const problems = await invariants(tree);
    expect(problems.join("\n")).toMatch(/Not yet generated/);
    expect(problems.join("\n")).toMatch(/check:lint.*not reachable/);
    expect(problems.join("\n")).toMatch(/placeholder.*\{\{idea\}\}/);
    expect(problems.join("\n")).toMatch(/hook-stop-check\.sh.*missing/);
    expect(problems).toHaveLength(4);
  });

  it("is quiet on a clean tree", async () => {
    const tree = await mkdtemp(join(tmpdir(), "cca-matrix-ok-"));
    dirs.push(tree);
    await mkdir(join(tree, ".claude/hooks"), { recursive: true });
    await writeFile(join(tree, "DECISIONS.md"), "# Decisions\n");
    await writeFile(join(tree, "package.json"), JSON.stringify({ scripts: { check: "npm run check:fast", "check:fast": "npm run check:types", "check:types": "tsc" } }));
    await writeFile(join(tree, ".claude/hooks/hook-stop-check.sh"), "#!/bin/sh\nexit 0\n");
    await chmod(join(tree, ".claude/hooks/hook-stop-check.sh"), 0o755);
    await writeFile(join(tree, ".claude/settings.json"), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "$CLAUDE_PROJECT_DIR/.claude/hooks/hook-stop-check.sh" }] }] } }));
    expect(await invariants(tree)).toEqual([]);
  });
});

describe("composeOnBase", () => {
  it("lays the scaffold under the generated tree: the engine's files win, the scaffold fills the rest, package.json merges as the CLI merges it", async () => {
    const base = await mkdtemp(join(tmpdir(), "cca-matrix-base-"));
    const tree = await mkdtemp(join(tmpdir(), "cca-matrix-tree-"));
    dirs.push(base, tree);
    await mkdir(join(base, "app"), { recursive: true });
    await mkdir(join(base, "node_modules/x"), { recursive: true });
    await mkdir(join(tree, "app"), { recursive: true });
    await writeFile(join(base, "app/page.tsx"), "scaffold page");
    await writeFile(join(base, "app/layout.tsx"), "scaffold layout");
    await writeFile(join(base, ".gitignore"), "node_modules\n");
    await writeFile(join(base, "AGENTS.md"), "scaffold notes");
    await writeFile(join(base, "node_modules/x/index.js"), "");
    await writeFile(join(base, "package-lock.json"), "{}");
    await writeFile(join(base, "package.json"), JSON.stringify({ name: "base", scripts: { dev: "next dev", lint: "eslint" }, dependencies: { next: "16.0.0", react: "19.0.0" }, devDependencies: { "@types/node": "^20", typescript: "^5" } }));
    await writeFile(join(tree, "app/page.tsx"), "engine page");
    await writeFile(join(tree, "AGENTS.md"), "engine notes");
    await writeFile(join(tree, "package.json"), JSON.stringify({ name: "tree", private: true, scripts: { check: "npm run check:types", "check:types": "tsc --noEmit", lint: "eslint . --max-warnings 0" }, dependencies: { zod: "latest", react: "latest" }, devDependencies: { vitest: "^5", typescript: "latest" } }));
    await composeOnBase(base, tree);
    expect(await readFile(join(tree, "app/page.tsx"), "utf8")).toBe("engine page");
    expect(await readFile(join(tree, "app/layout.tsx"), "utf8")).toBe("scaffold layout");
    expect(await readFile(join(tree, ".gitignore"), "utf8")).toBe("node_modules\n");
    expect(await readFile(join(tree, "AGENTS.md"), "utf8")).toBe("engine notes");
    await expect(readFile(join(tree, "node_modules/x/index.js"))).rejects.toThrow();
    await expect(readFile(join(tree, "package-lock.json"))).rejects.toThrow();
    const pkg = JSON.parse(await readFile(join(tree, "package.json"), "utf8"));
    expect(pkg.name).toBe("tree");
    expect(pkg.scripts).toEqual({ dev: "next dev", lint: "eslint . --max-warnings 0", check: "npm run check:types", "check:types": "tsc --noEmit" });
    expect(pkg.dependencies).toEqual({ next: "16.0.0", react: "19.0.0", zod: "latest" }); // the scaffold's version of react is kept, as the CLI keeps it
    expect(pkg.devDependencies).toEqual({ "@types/node": "^22", typescript: "^5", vitest: "^5" }); // @types/node lifted, as the CLI lifts it
  });
});

describe("runMatrix (offline, no scaffold)", () => {
  it("generates one tree per combination, verifies it and writes the report", async () => {
    const out = await mkdtemp(join(tmpdir(), "cca-matrix-run-"));
    dirs.push(out);
    const result = await runMatrix({ bases: ["defaults"], only: ["pe.database"], out, jobs: 1 });
    expect(result.rows).toHaveLength(1);
    const row = result.rows[0]!;
    expect(row.answers).toEqual({ "pe.database": "sqlite" });
    expect(row.generated).toBe(true);
    expect(row.fidelity).toEqual({ ok: true, notApplicable: [] });
    expect(row.enforcement.problems).toEqual([]);
    expect(row.invariants).toEqual([]);
    expect(result.ok).toBe(true);
    const report = await readFile(join(out, "report.md"), "utf8");
    expect(report).toContain("pe.database=sqlite");
    expect(report).toMatch(/1 of 1 .*pass/);
  }, 60_000);
});
