// Created by create-claude-app for decision pe.auth. See DECISIONS.md.
// Mounts every Better Auth endpoint under /api/auth. Rate limited by middleware.ts.
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(auth);
