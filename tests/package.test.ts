// Tests: the package manifests. `@vibesmith/cli` holds all the code and every bin (D28); bare
// `vibesmith` and each `@vibesmith/<agent>` are thin aliases with one bin that runs the same engine,
// the first with no agent preset (auto-detect), the others with theirs.
// Modules
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_NAMES } from "../src/adapters/index.js";
import { packageRoot } from "../src/bank.js";

const pkg = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
const COMMANDS = AGENT_NAMES.map((n) => `create-${n}-app`);
const RANGE = "^0.1.0-alpha.4";

describe("the main package, @vibesmith/cli (D28)", () => {
  it("is in the scope, public, under MIT, with a LICENSE file", () => {
    expect(pkg.name).toBe("@vibesmith/cli");
    expect(pkg.private).toBeUndefined();
    expect(pkg.publishConfig).toEqual({ access: "public" });
    expect(pkg.license).toBe("MIT");
    expect(readFileSync(join(packageRoot, "LICENSE"), "utf8")).toContain("MIT License");
  });

  it("installs vibesmith and one create-<agent>-app per agent", () => {
    expect(Object.keys(pkg.bin)).toEqual(["vibesmith", ...COMMANDS]);
    for (const [name, file] of Object.entries(pkg.bin)) expect(file).toBe(`bin/${name}.mjs`);
  });

  it("exposes the engine for the alias packages", () => {
    expect(pkg.exports["./cli"]).toBe("./dist/cli.js");
  });

  it("ships the bin, the bundle, the bank, the templates and the schema", () => {
    expect(pkg.files).toEqual(["bin", "dist", "questions", "templates", "schema"]);
  });

  it("builds and checks before any publish, so a stale dist cannot ship", () => {
    expect(pkg.scripts.prepublishOnly).toBe("npm run check && npm run build");
  });

  it("every bin presets its agent except vibesmith, which detects", () => {
    expect(readFileSync(join(packageRoot, "bin/vibesmith.mjs"), "utf8")).not.toContain("--agent");
    for (const n of AGENT_NAMES) expect(readFileSync(join(packageRoot, `bin/create-${n}-app.mjs`), "utf8")).toContain(`"--agent", "${n}"`);
  });
});

describe("the alias packages", () => {
  const dirs = readdirSync(join(packageRoot, "packages")).sort();

  it("exist for vibesmith and every agent, and nothing else", () => {
    expect(dirs).toEqual(["vibesmith", ...AGENT_NAMES].sort());
  });

  /** What every alias shares: one bin, the engine from @vibesmith/cli by a caret range, public, MIT. */
  function alias(dir: string, name: string, bin: string) {
    const manifest = JSON.parse(readFileSync(join(packageRoot, "packages", dir, "package.json"), "utf8"));
    expect(manifest.name).toBe(name);
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(manifest.bin).toEqual({ [bin]: "bin.mjs" });
    expect(manifest.dependencies).toEqual({ "@vibesmith/cli": RANGE });
    expect(manifest.publishConfig).toEqual({ access: "public" });
    expect(manifest.license).toBe("MIT");
    expect(manifest.files).toEqual(["bin.mjs"]);
    const script = readFileSync(join(packageRoot, "packages", dir, "bin.mjs"), "utf8");
    expect(script).toContain('import("@vibesmith/cli/cli")');
    return script;
  }

  it("vibesmith is the bare name for npx: one bin, no agent preset", () => {
    expect(alias("vibesmith", "vibesmith", "vibesmith")).not.toContain("--agent");
  });

  for (const n of AGENT_NAMES) {
    it(`@vibesmith/${n} is one bin that runs the engine with --agent ${n}`, () => {
      expect(alias(n, `@vibesmith/${n}`, `create-${n}-app`)).toContain(`"--agent", "${n}"`);
    });
  }
});
