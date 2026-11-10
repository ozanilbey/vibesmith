// Created by create-claude-app for decision ad.admin-ui=builtin. See DECISIONS.md.
// The only gate for app/(admin): refuses anyone without "admin.access" on the server and sends
// them home. Pages under this layout never do their own gating. Admin routes are noindex.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSession } from "@/lib/auth";
import { authorize } from "@/lib/authz";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

const nav = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  // Add links here as admin pages are added (moderation, flags, invites).
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/");
  const allowed = await authorize(session.user, "admin.access").then(
    () => true,
    () => false,
  );
  if (!allowed) redirect("/");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <nav
          aria-label="Admin"
          className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3 text-sm"
        >
          <span className="font-semibold">Admin</span>
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted-foreground hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
          <Link href="/" className="ml-auto text-muted-foreground hover:text-foreground">
            Back to app
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
