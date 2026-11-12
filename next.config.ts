import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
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
