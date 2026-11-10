// Created by create-claude-app for decision ad.admin-ui=builtin. See DECISIONS.md.
// Admin overview. Gated by app/(admin)/layout.tsx; this page does no gating of its own.
import Link from "next/link";

// A placeholder inside JSX would be reformatted by prettier, so the name lives in a string.
const productName = "{{name}}";

const sections = [
  { href: "/admin/users", title: "Users", text: "Everyone with an account, newest first." },
  // Other decisions add their pages here: moderation queue, feature flags, invites.
];

export default function AdminHomePage() {
  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{productName} admin</h1>
        <p className="text-sm text-muted-foreground">
          Internal tools. Every action taken here is audited.
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {sections.map((s) => (
          <li key={s.href} className="rounded-lg border border-border bg-card p-4">
            <Link href={s.href} className="font-medium hover:underline">
              {s.title}
            </Link>
            <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
