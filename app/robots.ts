import type { MetadataRoute } from "next";
import { PUBLIC_TRUST_PATHS, SITE_URL } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/properties",
          "/properties/",
          "/features",
          "/features/",
          "/guide",
          "/guide/",
          "/register",
          "/media/",
          "/opengraph-image",
          "/llms.txt",
          ...PUBLIC_TRUST_PATHS,
        ],
        disallow: [
          "/dashboard",
          "/login",
          "/forgot-password",
          "/reset-password",
          "/invite",
          "/no-access",
          "/account-status",
          "/demo",
          "/api/",
        ],
      },
      {
        userAgent: "GPTBot",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "ChatGPT-User",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "ClaudeBot",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "PerplexityBot",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "Google-Extended",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "Applebot-Extended",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "Bytespider",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "CCBot",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "anthropic-ai",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "FacebookBot",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
      {
        userAgent: "Amazonbot",
        allow: ["/", "/properties", "/features", "/guide", "/register", "/llms.txt", ...PUBLIC_TRUST_PATHS],
        disallow: ["/dashboard", "/login", "/api/", "/demo", "/invite", "/no-access", "/account-status"],
      },
    ],
    host: SITE_URL,
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
