import type { NextConfig } from "next";

// Inline scripts: Next.js streams each page's data as small inline scripts that differ per page and request, so they
// can't be listed by hash ahead of time; a nonce would require rendering every page per request (no Partial
// Prerendering). So inline stays allowed, but script FILES must come from this site with a matching integrity hash
// (Subresource Integrity, below), and nothing can be loaded from any other site.

/**
 * Browser protections on every response. The app loads nothing from other sites (fonts are self-hosted), so the
 * policy only allows its own origin. Inline scripts stay allowed because Next.js streams its page data inline.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    // build-time hashes on every script file: tampered files are refused by the browser
    sri: { algorithm: "sha256" },
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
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
