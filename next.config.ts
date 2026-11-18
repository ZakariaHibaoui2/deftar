import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // production deploys ship .next/standalone (server.js + only the modules it needs) — see .github/workflows/ci-cd.yml
  output: "standalone",
  // phones/tablets on the same Wi-Fi open the dev server by LAN IP
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*", "172.16.*.*", "*.local"],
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
};

export default nextConfig;
