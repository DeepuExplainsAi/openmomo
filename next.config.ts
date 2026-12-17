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
  // Lint + typecheck run as their own CI/script steps (`pnpm lint`,
  // `pnpm typecheck` with tsc --noEmit — the enforced gates). The build keeps
  // its own copy of these checks off to avoid double-running the compiler.
  eslint: {
    ignoreDuringBuilds: true,
  },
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
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: ["**/node_modules/**", "**/.git/**", "**/data/**"],
      };
    }
    return config;
  },
};

export default nextConfig;
