// Created by create-claude-app for decision ad.exports=csv. See DECISIONS.md.
// Streaming CSV export. Callers build the row source through withTenant()/withOwner() from
// lib/tenant.ts (assertScoped() refuses a query that is not, unless the workspace is shared by
// decision), rate limit the route, and write an audit row ("export.<entity>") before streaming.
// The CSV functions are pure.
import { scope } from "@/lib/tenant";

export type CsvRow = Record<string, unknown>;

export class UnscopedQueryError extends Error {
  constructor() {
    super(
      "export query is not scoped to a tenant or owner (no organisation_id or user_id predicate)",
    );
    this.name = "UnscopedQueryError";
  }
}

/** Throws unless the compiled SQL mentions the tenant or owner column. Call before iterating. */
export function assertScoped(query: { toSQL(): { sql: string } }): void {
  if (scope === "shared") return; // one workspace by decision (pe.tenancy=shared): nothing to scope by
  const sql = query.toSQL().sql.toLowerCase();
  if (!/\b(organisation_id|user_id)\b/.test(sql)) throw new UnscopedQueryError();
}

export function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvLine(values: readonly unknown[]): string {
  return values.map(escapeCsv).join(",") + "\r\n";
}

/**
 * Streams rows as UTF-8 CSV with a header. Columns default to the keys of the first row; pass
 * them explicitly when rows may have missing keys. Consumes the source lazily, one row at a time.
 */
export function streamCsv(
  rows: AsyncIterable<CsvRow>,
  columns?: readonly string[],
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const iterator = rows[Symbol.asyncIterator]();
  let header: readonly string[] | undefined = columns;
  let headerWritten = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) {
        if (!headerWritten && header) controller.enqueue(encoder.encode(csvLine(header)));
        controller.close();
        return;
      }
      const cols = header ?? (header = Object.keys(next.value));
      let chunk = headerWritten ? "" : csvLine(cols);
      headerWritten = true;
      chunk += csvLine(cols.map((c) => next.value[c]));
      controller.enqueue(encoder.encode(chunk));
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

/** Wraps a CSV stream as a download response. */
export function csvResponse(stream: ReadableStream<Uint8Array>, filename: string): Response {
  return new Response(stream, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "cache-control": "no-store",
    },
  });
}
