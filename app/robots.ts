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
    ],
    host: SITE_URL,
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
