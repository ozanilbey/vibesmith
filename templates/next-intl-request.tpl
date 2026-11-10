// Created by create-claude-app for decision pe.i18n=multi. See DECISIONS.md.
// next-intl request config: resolves the locale for a request and loads its messages. Wire it in
// next.config.ts with createNextIntlPlugin("./i18n/request.ts") and add the locale middleware.
import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
