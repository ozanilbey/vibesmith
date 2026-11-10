// Created by create-claude-app for decision do.hosting. See DECISIONS.md.
// Liveness probe for the hosting platform, load balancer or compose healthcheck. It deliberately
// touches nothing (no database) so it answers "the process is up", not "everything works".
export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json(
    { ok: true, time: new Date().toISOString() },
    { headers: { "cache-control": "no-store" } },
  );
}
