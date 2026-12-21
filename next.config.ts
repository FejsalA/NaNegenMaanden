import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      ...["/admin/:path*", "/checkout/:path*", "/api/:path*"].map((source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      })),
    ];
  },
  outputFileTracingIncludes: {
    "/api/checkout": ["./src/lib/server/fonts/*"],
    "/api/checkout/reconcile": ["./src/lib/server/fonts/*"],
    "/api/webhooks/stripe": ["./src/lib/server/fonts/*"],
    "/api/tickets/email": ["./src/lib/server/fonts/*"],
    "/checkout/success/tickets/*": ["./src/lib/server/fonts/*"],
    "/admin/orders/*": ["./src/lib/server/fonts/*"],
    "/admin/sandbox": ["./src/lib/server/fonts/*"],
  },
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
