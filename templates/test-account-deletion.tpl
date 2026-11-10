// Created by create-claude-app for decision pm.privacy=gdpr. See DECISIONS.md.
// Guards the shape of account deletion without a database: the list of personal-data tables is
// non-empty and well formed, and deleteAccount exists. Completeness of the list is a review
// duty; this test makes an empty list, or a vanished helper, a failing check.
import { describe, expect, it } from "vitest";
import { deleteAccount, personalDataTables } from "@/lib/account-deletion";

describe("account deletion", () => {
  it("lists at least one table holding personal data", () => {
    expect(personalDataTables.length).toBeGreaterThan(0);
  });

  it("every entry names a table and a column", () => {
    for (const entry of personalDataTables) {
      expect(entry.table).toMatch(/^[a-z_][a-z0-9_]*$/);
      expect(entry.column).toMatch(/^[a-z_][a-z0-9_]*$/);
    }
  });

  it("deletes the user row last so references are gone first", () => {
    const userIndex = personalDataTables.findIndex((entry) => entry.table === "user");
    if (userIndex === -1) return; // renamed user table: ordering is the author's responsibility
    expect(userIndex).toBe(personalDataTables.length - 1);
  });

  it("exposes deleteAccount", () => {
    expect(typeof deleteAccount).toBe("function");
  });
});
