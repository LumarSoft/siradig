import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen is private and per user, so nothing is prerendered or cached.
  cacheComponents: false,
  // These load .wasm files from their own folder at runtime.
  serverExternalPackages: ["@hyzyla/pdfium", "zxing-wasm"],
  outputFileTracingIncludes: {
    "/api/documentos": ["./node_modules/zxing-wasm/dist/reader/*.wasm", "./node_modules/@hyzyla/pdfium/dist/*.wasm"],
  },
  // A self-contained server in .next/standalone, for hosting outside Vercel.
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // "same-origin" keeps the login token out of external Referer headers
          // without turning the Origin of our own form posts into "null".
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
