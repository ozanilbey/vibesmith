// Created by create-claude-app for decision pe.rendering=ssr. See DECISIONS.md.
// Server component layout for every indexable route. No "use client" here or in any page below;
// a hook refuses it and check:ssr fails on it. Interactive bits go in leaf components.
import type { ReactNode } from "react";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-5xl px-4 py-8">{children}</main>;
}
