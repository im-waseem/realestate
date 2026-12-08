import type { MetadataRoute } from "next";
import { DEMO_MODE } from "@/lib/demo/config";
import { getGuideArticles } from "@/lib/real-estate-guide";
import { PUBLIC_TRUST_PATHS, SITE_URL } from "@/lib/site-config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const activeAgencyIds = new Set<string>();

  if (!DEMO_MODE && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = createSupabaseAdminClient();
      const agencyResult = await admin.from("agencies").select("id,created_at").eq("status", "approved");
      if (!agencyResult.error) {
        for (const agency of agencyResult.data || []) {
          activeAgencyIds.add(agency.id);
        }
      }
    } catch {
      // Keep public routes indexed even when backend admin lookup is unavailable.
    }
  }

  return [
    { url: SITE_URL, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/guide`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    ...PUBLIC_TRUST_PATHS.map((path) => ({
      url: `${SITE_URL}${path}`,
      lastModified: now,
      changeFrequency: (path === "/contact" || path === "/faq" || path === "/about" ? "monthly" : "yearly") as "monthly" | "yearly",
      priority: path === "/about" || path === "/contact" || path === "/faq" ? 0.8 : 0.6,
    })),
    ...getGuideArticles().map((article) => ({
      url: `${SITE_URL}/guide/${article.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...[...activeAgencyIds].map((id) => ({
      url: `${SITE_URL}/agency/${id}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
