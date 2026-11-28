// Created by create-claude-app for decision ad.exports=csv. See DECISIONS.md.
// Pure tests: CSV escaping and the scope guard that refuses an export query without a tenant or
// owner predicate. Nothing here needs a database; the query is a stub with toSQL().
import { describe, expect, it } from "vitest";
import { assertScoped, csvLine, escapeCsv, streamCsv, UnscopedQueryError } from "../../lib/export";
import { scope } from "../../lib/tenant";

async function* rows(items: Record<string, unknown>[]) {
  for (const item of items) yield item;
}

describe("csv escaping", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(escapeCsv("a,b")).toBe('"a,b"');
    expect(escapeCsv('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsv("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCsv("plain")).toBe("plain");
  });

  it("renders null, dates and objects", () => {
    expect(escapeCsv(null)).toBe("");
    expect(escapeCsv(new Date("2026-01-02T03:04:05.000Z"))).toBe("2026-01-02T03:04:05.000Z");
    expect(escapeCsv({ a: 1 })).toBe('"{""a"":1}"');
    expect(csvLine([1, "x,y", null])).toBe('1,"x,y",\r\n');
  });

  it("streams a header and one line per row", async () => {
    const text = await new Response(
      streamCsv(
        rows([
          { id: 1, name: "a,b" },
          { id: 2, name: "c" },
        ]),
      ),
    ).text();
    expect(text).toBe('id,name\r\n1,"a,b"\r\n2,c\r\n');
  });

  it("writes only the header for an empty source with explicit columns", async () => {
    const text = await new Response(streamCsv(rows([]), ["id", "name"])).text();
    expect(text).toBe("id,name\r\n");
  });
});

describe("assertScoped", () => {
  const query = (sql: string) => ({ toSQL: () => ({ sql, params: [] }) });

  it("accepts a query scoped by organisation", () => {
    expect(() =>
      assertScoped(query('select * from "projects" where "projects"."organisation_id" = $1')),
    ).not.toThrow();
  });

  it("accepts a query scoped by owner", () => {
    expect(() =>
      assertScoped(query('select * from "notes" where "notes"."user_id" = $1')),
    ).not.toThrow();
  });

  it("refuses a query that walks around tenancy, unless the workspace is shared by decision", () => {
    const unscoped = () => assertScoped(query('select * from "projects"'));
    if (scope === "shared") expect(unscoped).not.toThrow();
    else expect(unscoped).toThrow(UnscopedQueryError);
  });
});
