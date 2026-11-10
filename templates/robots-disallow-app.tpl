// Created by create-claude-app for decision pe.rendering=spa. See DECISIONS.md.
// Only marketing and auth pages are indexable. The app and the API are kept out of search.
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app/", "/api/"] },
  };
}
