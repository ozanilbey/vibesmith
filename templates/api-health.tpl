// Created by create-claude-app for decision pe.api=rest-openapi. See DECISIONS.md.
// GET /api/v1/health. The smallest registered endpoint; copy its shape for new ones.
import { NextResponse } from "next/server";
import { z } from "zod";
import { register } from "@/app/api/v1/openapi";

export const healthResponse = z.object({
  status: z.literal("ok"),
  version: z.string(),
  time: z.string(),
});

register("/api/v1/health", "get", {
  operationId: "getHealth",
  summary: "Service health",
  tags: ["meta"],
  security: [], // public: no API key
  responses: {
    "200": {
      description: "The service is up",
      content: { "application/json": { schema: healthResponse } },
    },
  },
});

export function GET() {
  const body: z.infer<typeof healthResponse> = {
    status: "ok",
    version: "v1",
    time: new Date().toISOString(),
  };
  return NextResponse.json(body);
}
