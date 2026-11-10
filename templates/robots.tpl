// Created by create-claude-app for decision pe.rendering=ssr. See DECISIONS.md.
// Public pages are indexable; the sitemap lists them. Set NEXT_PUBLIC_SITE_URL in production.
import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

const siteUrl =
  (publicEnv as Partial<Record<string, string>>).NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
