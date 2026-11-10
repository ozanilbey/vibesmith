// Created by create-claude-app for decision pe.api=rest-openapi. See DECISIONS.md.
// API keys are a first-class credential: shown once, stored hashed, sent as a Bearer token.
// authenticateApiKey() is the only way a /api/v1 handler learns who is calling; the result
// carries the same tenant scope rules as the UI (lib/tenant.ts).
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { apiKeys } from "@/db/schema/api-keys";

const PREFIX =
  "{{name}}"
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 8)
    .toLowerCase() || "key";

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** A new plaintext key (show it once) with the hash and lookup prefix to store. */
export function generateApiKey(): { key: string; hash: string; prefix: string } {
  const key = `${PREFIX}_${randomBytes(24).toString("base64url")}`;
  return { key, hash: hashApiKey(key), prefix: key.slice(0, PREFIX.length + 9) };
}

export interface ApiPrincipal {
  keyId: string;
  userId: string;
  organisationId: string | null;
}

function bearer(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token : null;
}

/** Resolve the caller from the Authorization header, or null for anonymous or revoked keys. */
export async function authenticateApiKey(request: Request): Promise<ApiPrincipal | null> {
  const token = bearer(request);
  if (!token) return null;
  const hash = hashApiKey(token);
  const rows = await db.select().from(apiKeys).where(eq(apiKeys.hash, hash)).limit(1);
  const row = rows[0];
  if (!row || row.revokedAt) return null;
  // Constant-time compare even though the lookup was by hash: no early-return timing signal.
  if (!timingSafeEqual(Buffer.from(row.hash), Buffer.from(hash))) return null;
  void db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.id));
  return { keyId: row.id, userId: row.userId, organisationId: row.organisationId };
}
