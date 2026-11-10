// Created by create-claude-app for decision pe.uploads=object-storage. See DECISIONS.md.
// The upload policy rejects disallowed types and oversize files before any signed URL exists.
import { describe, expect, it } from "vitest";
import { assertAllowed, MAX_UPLOAD_BYTES, objectKey } from "@/lib/upload-policy";
import { ValidationError } from "@/lib/validate";

const ok = { contentType: "image/png", size: 1024, filename: "logo.png" };

describe("upload policy", () => {
  it("accepts an allowed type within the size limit", () => {
    expect(assertAllowed(ok)).toEqual(ok);
  });

  it("rejects a disallowed MIME type", () => {
    expect(() => assertAllowed({ ...ok, contentType: "application/x-sh" })).toThrow(
      ValidationError,
    );
    expect(() => assertAllowed({ ...ok, contentType: "text/html" })).toThrow(ValidationError);
  });

  it("rejects an oversize file", () => {
    expect(() => assertAllowed({ ...ok, size: MAX_UPLOAD_BYTES + 1 })).toThrow(ValidationError);
  });

  it("does not echo the input in the error", () => {
    try {
      assertAllowed({ ...ok, contentType: "application/x-sh" });
    } catch (error) {
      expect((error as Error).message).not.toContain("x-sh");
    }
  });

  it("builds keys that ignore the client's path and name", () => {
    const key = objectKey("user_1", "../../etc/passwd.PNG");
    expect(key.startsWith("user_1/")).toBe(true);
    expect(key).not.toContain("..");
    expect(key.endsWith(".png")).toBe(true);
  });
});
