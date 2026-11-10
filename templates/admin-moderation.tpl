// Created by create-claude-app for decision ad.moderation=queue. See DECISIONS.md.
// The moderation queue: open reports, oldest first. Resolving, hiding and banning are server
// actions that call authorize(), the helpers in lib/moderation.ts and audit(); add them beside
// this page. Gated by app/(admin)/layout.tsx.
import { openReports } from "@/lib/moderation";

export const dynamic = "force-dynamic";

export default async function AdminModerationPage() {
  const queue = await openReports();

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Moderation queue</h1>
      <p className="text-sm text-muted-foreground">
        {queue.length} open report{queue.length === 1 ? "" : "s"}.
      </p>
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {queue.map((r) => (
          <li key={r.id} className="space-y-1 p-4 text-sm">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-medium">
                {r.targetType}{" "}
                <span className="font-mono text-xs text-muted-foreground">{r.targetId}</span>
              </span>
              <time
                dateTime={r.createdAt.toISOString()}
                className="ml-auto text-xs text-muted-foreground"
              >
                {r.createdAt.toISOString().slice(0, 16).replace("T", " ")}
              </time>
            </div>
            <p>{r.reason}</p>
            <p className="text-xs text-muted-foreground">
              reported by <span className="font-mono">{r.reporterId}</span>
            </p>
          </li>
        ))}
        {queue.length === 0 && (
          <li className="p-6 text-center text-sm text-muted-foreground">Nothing to review.</li>
        )}
      </ul>
    </section>
  );
}
