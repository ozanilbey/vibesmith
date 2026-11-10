// Created by create-claude-app (base scaffold). See DECISIONS.md.
// Decisions that need Next.js options merge them into config/next.json; it is spread last so the
// two never drift. Add options there, not here.
import type { NextConfig } from "next";
import nextJson from "./config/next.json";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(nextJson as NextConfig),
};

export default nextConfig;
