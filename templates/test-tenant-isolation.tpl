// Created by create-claude-app for decision pe.tenancy=teams. See DECISIONS.md.
// Proves the tenant scope reaches the SQL. No database: the query is built with Drizzle's
// standalone QueryBuilder and inspected with toSQL(). Add a case here for every new domain table
// before it gets a UI (CLAUDE.md).
import { eq } from "drizzle-orm";
import { pgTable, QueryBuilder, text } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { memberships } from "@/db/schema/organisations";
import { tenantWhere, withTenant } from "@/lib/tenant";

// A stand-in domain table; replace with real tables as they appear.
const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  organisationId: text("organisation_id").notNull(),
  name: text("name").notNull(),
});

const qb = new QueryBuilder();
const TENANT = "org_a";
const OTHER = "org_b";

describe("tenant isolation", () => {
  it("scopes a select to the organisation", () => {
    const { sql, params } = qb.select().from(projects).where(withTenant(projects, TENANT)).toSQL();
    expect(sql).toContain('"projects"."organisation_id" = $1');
    expect(params).toEqual([TENANT]);
  });

  it("keeps the tenant scope when more conditions are added", () => {
    const { sql, params } = qb
      .select()
      .from(projects)
      .where(tenantWhere(projects, TENANT, eq(projects.id, "p1")))
      .toSQL();
    expect(sql).toContain('"projects"."organisation_id" = $1');
    expect(params).toEqual([TENANT, "p1"]);
  });

  it("cannot be built for another tenant's rows by accident", () => {
    const { params } = qb.select().from(projects).where(withTenant(projects, TENANT)).toSQL();
    expect(params).not.toContain(OTHER);
    expect(() => withTenant(projects, "")).toThrow();
  });

  it("memberships carry the organisation boundary", () => {
    const { sql } = qb.select().from(memberships).where(withTenant(memberships, TENANT)).toSQL();
    expect(sql).toContain('"memberships"."organisation_id" = $1');
  });
});
