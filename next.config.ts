import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  outputFileTracingIncludes: {
    "/api/checkout": ["./src/lib/server/fonts/*"],
    "/api/checkout/reconcile": ["./src/lib/server/fonts/*"],
    "/api/webhooks/stripe": ["./src/lib/server/fonts/*"],
    "/api/tickets/email": ["./src/lib/server/fonts/*"],
    "/checkout/success/tickets/*": ["./src/lib/server/fonts/*"],
    "/admin/orders/*": ["./src/lib/server/fonts/*"],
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
