// Created by create-claude-app for decision ad.roles=permissions. See DECISIONS.md.
// Tests the static permission table through can(). Pure: no database, no server. Add a case here
// for every new action before it gets a UI.
import { describe, expect, it } from "vitest";
import { can, permissions } from "../../lib/authz";

describe("authz permission table", () => {
  it("admin can access the admin area", () => {
    expect(can("admin", "admin.access")).toBe(true);
  });

  it("member cannot access the admin area", () => {
    expect(can("member", "admin.access")).toBe(false);
    expect(permissions.member).not.toContain("admin.access");
  });

  it("member can do the everyday actions", () => {
    expect(can("member", "content.read")).toBe(true);
    expect(can("member", "content.write")).toBe(true);
  });

  it("unknown actions are refused for everyone", () => {
    for (const role of Object.keys(permissions) as (keyof typeof permissions)[]) {
      expect(can(role, "not.an.action")).toBe(false);
    }
  });
});
