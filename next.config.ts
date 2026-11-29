import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.REALTY_TEST_DIST || ".next",
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
        pathname: "/**",
      },
    ],
  },
  outputFileTracingIncludes: {
    "/guide/*": ["./COMPONENT_REQUIREMENTS.md"],
    "/sitemap.xml": ["./COMPONENT_REQUIREMENTS.md"],
  },
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    rules: {
      // Only the global Tailwind entry needs this loader. CSS Modules must
      // keep Next.js native module processing and scoped class exports.
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
