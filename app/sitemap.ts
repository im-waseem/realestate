import type { MetadataRoute } from "next";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getGuideArticles } from "@/lib/real-estate-guide";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://realestatewaseem.vercel.app").replace(/\/$/, "");
  const admin = createSupabaseAdminClient();
  const [agencyResult] = await Promise.all([
    admin.from("agencies").select("id,created_at").eq("status", "approved"),
  ]);
  if (agencyResult.error) throw new Error("Unable to generate sitemap.");
  const activeAgencyIds = new Set((agencyResult.data || []).map((agency) => agency.id));
  const now = new Date();
  return [
    { url: siteUrl, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/guide`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    ...getGuideArticles().map((article) => ({ url: `${siteUrl}/guide/${article.slug}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...[...activeAgencyIds].map((id) => ({ url: `${siteUrl}/agency/${id}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
