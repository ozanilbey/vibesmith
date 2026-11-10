// Created by create-claude-app for decision pe.i18n=multi. See DECISIONS.md.
// Locale routing. Add a locale here and a messages/<locale>.json file; nothing else changes.
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["en"],
  defaultLocale: "en",
  localePrefix: "as-needed",
});

export type Locale = (typeof routing.locales)[number];
