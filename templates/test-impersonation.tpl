// Created by create-claude-app for decision ad.impersonation=audited. See DECISIONS.md.
// The refusal rules and the cookie signature are pure functions: tested here without a server,
// cookies or database by passing the context and secret in explicitly.
import { describe, expect, it } from "vitest";
import {
  assertNotImpersonating,
  decodeImpersonation,
  encodeImpersonation,
  IMPERSONATION_TTL_MS,
  ImpersonationRefusedError,
  type ImpersonationContext,
} from "../../lib/impersonation";

const ctx: ImpersonationContext = {
  adminId: "admin_1",
  targetUserId: "user_2",
  expiresAt: Date.now() + IMPERSONATION_TTL_MS,
};
const secret = "test-secret-not-used-anywhere-else";

describe("assertNotImpersonating", () => {
  it("refuses billing actions while impersonating", async () => {
    await expect(assertNotImpersonating("billing.update", ctx)).rejects.toBeInstanceOf(
      ImpersonationRefusedError,
    );
  });

  it("refuses credential actions while impersonating", async () => {
    await expect(assertNotImpersonating("auth.password.change", ctx)).rejects.toThrow(/refused/);
  });

  it("allows ordinary actions while impersonating", async () => {
    await expect(assertNotImpersonating("project.update", ctx)).resolves.toBeUndefined();
  });

  it("allows everything when nobody is impersonating", async () => {
    await expect(assertNotImpersonating("billing.update", null)).resolves.toBeUndefined();
  });
});

describe("impersonation cookie", () => {
  it("round-trips a signed context", () => {
    expect(decodeImpersonation(encodeImpersonation(ctx, secret), secret)).toEqual(ctx);
  });

  it("rejects a tampered or foreign signature", () => {
    const value = encodeImpersonation(ctx, secret);
    expect(decodeImpersonation(value, "another-secret")).toBeNull();
    expect(decodeImpersonation(value.slice(0, -2) + "xx", secret)).toBeNull();
  });

  it("rejects an expired context", () => {
    const expired = { ...ctx, expiresAt: Date.now() - 1 };
    expect(decodeImpersonation(encodeImpersonation(expired, secret), secret)).toBeNull();
  });
});
