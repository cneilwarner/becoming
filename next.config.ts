import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen shows live personal data, so pages render per request (no Cache Components).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
