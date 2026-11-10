// Created by create-claude-app for decision ds.theming=system. See DECISIONS.md.
// Wraps next-themes: the `dark` class on <html> follows the system preference until the person
// picks one. Render it inside <body> in app/layout.tsx and add suppressHydrationWarning to <html>.
"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
