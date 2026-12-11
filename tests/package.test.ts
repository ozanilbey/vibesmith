// Tests: the package manifests. `vibesmith` holds all the code and every bin (D27); each
// `@vibesmith/<agent>` is a thin alias with one bin that runs the same engine with its agent preset,
// depending on vibesmith by a caret range so only a breaking change needs the aliases republished.
// Modules
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_NAMES } from "../src/adapters/index.js";
import { packageRoot } from "../src/bank.js";

const pkg = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
const COMMANDS = AGENT_NAMES.map((n) => `create-${n}-app`);

describe("the main package, vibesmith (D27)", () => {
  it("is the bare name, public, under MIT, with a LICENSE file", () => {
    expect(pkg.name).toBe("vibesmith");
    expect(pkg.private).toBeUndefined();
    expect(pkg.publishConfig).toEqual({ access: "public" });
    expect(pkg.license).toBe("MIT");
    expect(readFileSync(join(packageRoot, "LICENSE"), "utf8")).toContain("MIT License");
  });

  it("installs vibesmith and one create-<agent>-app per agent; npx picks the bin named like the package", () => {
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

describe("the alias packages, @vibesmith/<agent>", () => {
  const dirs = readdirSync(join(packageRoot, "packages")).sort();

  it("exist for every agent and nothing else", () => {
    expect(dirs).toEqual([...AGENT_NAMES].sort());
  });

  for (const n of AGENT_NAMES) {
    it(`@vibesmith/${n} is one bin that runs vibesmith with --agent ${n}`, () => {
      const alias = JSON.parse(readFileSync(join(packageRoot, "packages", n, "package.json"), "utf8"));
      expect(alias.name).toBe(`@vibesmith/${n}`);
      expect(alias.version).toMatch(/^\d+\.\d+\.\d+/);
      expect(alias.bin).toEqual({ [`create-${n}-app`]: "bin.mjs" });
      // A caret range, so a vibesmith patch or prerelease (a README fix, say) needs no alias publish
      expect(alias.dependencies).toEqual({ vibesmith: "^0.1.0-alpha.2" });
      expect(alias.publishConfig).toEqual({ access: "public" });
      expect(alias.license).toBe("MIT");
      expect(alias.files).toEqual(["bin.mjs"]);
      const bin = readFileSync(join(packageRoot, "packages", n, "bin.mjs"), "utf8");
      expect(bin).toContain(`"--agent", "${n}"`);
      expect(bin).toContain('import("vibesmith/cli")');
    });
  }
});
