import type { NextConfig } from "next";
import { parsePublicEnv } from "./src/lib/env";

// Stops the build when a variable is wrong, such as a secret key in a public one.
parsePublicEnv(process.env);

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Development only: opens the app on a phone in the same home or office network.
  allowedDevOrigins: ["192.168.*.*"],
  // By default the dev server prints what forms send, including passwords.
  logging: { serverFunctions: false },
  // A document of at most 4 MB, and the rest of the form.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
