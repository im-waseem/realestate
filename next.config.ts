import type { NextConfig } from "next";

if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") {
  // Keep any accidentally configured Supabase credentials out of a demo build.
  process.env.NEXT_PUBLIC_SUPABASE_URL = "";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "";
  process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";
}

const nextConfig: NextConfig = {
  distDir: process.env.REALTY_TEST_DIST || ".next",
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/brand-logo.png",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/brand-mark.svg",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/apple-icon.png",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/favicon.ico",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/opengraph-image",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.nammabhoomi.in" }],
        destination: "https://nammabhoomi.in/:path*",
        permanent: true,
      },
    ];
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
