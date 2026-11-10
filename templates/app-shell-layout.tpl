// Created by create-claude-app for decision pe.rendering=spa. See DECISIONS.md.
// Layout for the authenticated app. This file stays a server component; put the interactive
// shell (navigation state, menus) in a client component under components/ and render it here.
import type { ReactNode } from "react";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b px-4 py-3 text-sm font-medium">{"{{name}}"}</header>
      <div className="flex flex-1">{children}</div>
    </div>
  );
}
