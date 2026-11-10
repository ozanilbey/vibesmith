// Created by create-claude-app for decision pe.rendering=ssr. See DECISIONS.md.
// Every public entity page is listed here (rule in CLAUDE.md). Set NEXT_PUBLIC_SITE_URL in
// production; it falls back to localhost for development.
import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

const siteUrl =
  (publicEnv as Partial<Record<string, string>>).NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: siteUrl, lastModified: new Date(), changeFrequency: "weekly", priority: 1 }];
}
