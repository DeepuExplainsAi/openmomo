import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self)",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Android/Capacitor builds use `NEXT_OUTPUT=export` (scripts/build-export.mjs)
  // to produce a fully static `out/` directory; desktop packaging uses
  // `NEXT_STANDALONE=1` (scripts/build-desktop.mjs) for a self-contained server;
  // plain `next build` is the normal server build.
  ...(process.env.NEXT_OUTPUT === "export"
    ? { output: "export" as const }
    : process.env.NEXT_STANDALONE === "1"
      ? { output: "standalone" as const }
      : {}),
  images: {
    unoptimized: true,
  },
  // Typecheck runs as its own CI step (`pnpm typecheck`, tsc --noEmit);
  // the build skips its own copy to avoid double-running the compiler.
  typescript: {
    ignoreBuildErrors: true,
  },
  serverExternalPackages: ["agentmail", "@composio/core", "sherpa-onnx-node", "onnxruntime-node", "sharp"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
