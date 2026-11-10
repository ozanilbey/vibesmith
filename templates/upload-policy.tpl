// Created by create-claude-app for decision pe.uploads=object-storage. See DECISIONS.md.
// Server-side upload policy: which MIME types and how large. Checked before a signed URL is
// issued (lib/storage.ts). Pure, so tests/uploads runs it without a bucket.
import { z } from "zod";
import { parse } from "@/lib/validate";

export const ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
] as const;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB

export const uploadRequestSchema = z.object({
  contentType: z.enum(ALLOWED_TYPES),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  filename: z.string().min(1).max(255),
});

export type UploadRequest = z.infer<typeof uploadRequestSchema>;

/** Throws ValidationError (from lib/validate.ts) when the upload is not allowed. */
export function assertAllowed(input: unknown): UploadRequest {
  return parse(uploadRequestSchema, input);
}

/** Object key for a new upload; never trusts the client's filename beyond its extension. */
export function objectKey(ownerId: string, filename: string): string {
  const ext = filename.includes(".") ? filename.split(".").pop()!.toLowerCase().slice(0, 8) : "";
  const safeExt = /^[a-z0-9]+$/.test(ext) ? `.${ext}` : "";
  return `${ownerId}/${crypto.randomUUID()}${safeExt}`;
}
