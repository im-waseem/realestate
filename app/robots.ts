import type { MetadataRoute } from "next";
import { PUBLIC_TRUST_PATHS, SITE_URL } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*",
      allow: ["/", "/agency/", "/guide/", ...PUBLIC_TRUST_PATHS],
      disallow: ["/dashboard", "/properties", "/login", "/register", "/invite", "/no-access", "/api/", "/media/"],
    }],
    host: SITE_URL,
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
