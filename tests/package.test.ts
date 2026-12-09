// Tests: the package manifest publishes under the scope and installs the bare command (D23).
// Modules
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { packageRoot } from "../src/bank.js";

const pkg = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));

describe("the published package (D23)", () => {
  it("is named in the vibesmith scope and is not private", () => {
    expect(pkg.name).toBe("@vibesmith/claude");
    expect(pkg.private).toBeUndefined();
  });

  it("installs the bare create-claude-app command whatever the package is called", () => {
    expect(Object.keys(pkg.bin)).toEqual(["create-claude-app"]);
    expect(pkg.bin["create-claude-app"]).toBe("bin/create-claude-app.mjs");
  });

  it("ships the bin, the bundle, the bank, the templates and the schema", () => {
    expect(pkg.files).toEqual(["bin", "dist", "questions", "templates", "schema"]);
  });

  it("builds and checks before any publish, so a stale dist cannot ship", () => {
    expect(pkg.scripts.prepublishOnly).toBe("npm run check && npm run build");
  });

  it("is a public scoped package under MIT, with a LICENSE file", () => {
    expect(pkg.publishConfig).toEqual({ access: "public" });
    expect(pkg.license).toBe("MIT");
    expect(readFileSync(join(packageRoot, "LICENSE"), "utf8")).toContain("MIT License");
  });
});
