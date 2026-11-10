// Created by create-claude-app for decision ad.admin-ui=builtin. See DECISIONS.md.
// Lists users from the Better Auth user table. Read-only; mutations belong in server actions that
// call authorize() and audit(). Gated by app/(admin)/layout.tsx.
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 100;

export default async function AdminUsersPage() {
  const users = await db
    .select({ id: user.id, email: user.email, name: user.name, createdAt: user.createdAt })
    .from(user)
    .orderBy(desc(user.createdAt))
    .limit(PAGE_SIZE);

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Users</h1>
      <p className="text-sm text-muted-foreground">
        Showing the newest {users.length} of at most {PAGE_SIZE}.
      </p>
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">
              Name
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Email
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Joined
            </th>
            <th scope="col" className="py-2 font-medium">
              Id
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-b border-border">
              <td className="py-2 pr-4">{u.name}</td>
              <td className="py-2 pr-4">{u.email}</td>
              <td className="py-2 pr-4">{u.createdAt.toISOString().slice(0, 10)}</td>
              <td className="py-2 font-mono text-xs text-muted-foreground">{u.id}</td>
            </tr>
          ))}
          {users.length === 0 && (
            <tr>
              <td colSpan={4} className="py-6 text-center text-muted-foreground">
                No users yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}
