import type { MetadataRoute } from "next";
import { DEMO_MODE } from "@/lib/demo/config";
import { getGuideArticles } from "@/lib/real-estate-guide";
import { absoluteUrl } from "@/lib/seo/canonical";
import { FEATURE_PAGES } from "@/lib/seo/features";
import { KARNATAKA_LOCALITIES } from "@/lib/seo/localities";
import { getPublicSitemapRecords } from "@/lib/seo/public-catalog";
import { normalizeSitemapEntries } from "@/lib/seo/sitemap-utils";
import { LEGAL_VERSION, PUBLIC_TRUST_PATHS } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (DEMO_MODE) {
    return [];
  }

  const legalDate = new Date(LEGAL_VERSION);
  const guideDate = new Date("2026-11-29");
  const coreUpdateDate = new Date("2026-12-11");

  const { agencies, properties } = await getPublicSitemapRecords();

  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: coreUpdateDate, changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/properties"), lastModified: coreUpdateDate, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/properties/buy"), lastModified: coreUpdateDate, changeFrequency: "daily", priority: 0.85 },
    { url: absoluteUrl("/properties/rent"), lastModified: coreUpdateDate, changeFrequency: "daily", priority: 0.85 },
    { url: absoluteUrl("/properties/lease"), lastModified: coreUpdateDate, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/features"), lastModified: coreUpdateDate, changeFrequency: "monthly", priority: 0.85 },
    { url: absoluteUrl("/register"), lastModified: coreUpdateDate, changeFrequency: "monthly", priority: 0.8 },
    { url: absoluteUrl("/guide"), lastModified: guideDate, changeFrequency: "monthly", priority: 0.85 },
    ...KARNATAKA_LOCALITIES.map((locality) => ({
      url: absoluteUrl(`/properties/${locality.slug}`),
      lastModified: coreUpdateDate,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...FEATURE_PAGES.map((feature) => ({
      url: absoluteUrl(`/features/${feature.slug}`),
      lastModified: coreUpdateDate,
      changeFrequency: "monthly" as const,
      priority: 0.75,
    })),
    ...PUBLIC_TRUST_PATHS.map((path) => ({
      url: absoluteUrl(path),
      lastModified: legalDate,
      changeFrequency: (path === "/contact" || path === "/faq" || path === "/about" ? "monthly" : "yearly") as "monthly" | "yearly",
      priority: path === "/about" || path === "/contact" || path === "/faq" ? 0.8 : 0.6,
    })),
    ...getGuideArticles().map((article) => ({
      url: absoluteUrl(`/guide/${article.slug}`),
      lastModified: guideDate,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...agencies.flatMap((agency) => {
      const slugEncoded = encodeURIComponent(agency.slug);
      return [
        {
          url: absoluteUrl(`/${slugEncoded}`),
          lastModified: agency.lastModified,
          changeFrequency: "weekly" as const,
          priority: 0.75,
        },
        {
          url: absoluteUrl(`/${slugEncoded}/properties`),
          lastModified: agency.lastModified,
          changeFrequency: "daily" as const,
          priority: 0.7,
        },
        {
          url: absoluteUrl(`/${slugEncoded}/about`),
          lastModified: agency.lastModified,
          changeFrequency: "monthly" as const,
          priority: 0.65,
        },
        {
          url: absoluteUrl(`/${slugEncoded}/contact`),
          lastModified: agency.lastModified,
          changeFrequency: "monthly" as const,
          priority: 0.65,
        },
      ];
    }),
    ...properties.map((property) => ({
      url: absoluteUrl(`/${encodeURIComponent(property.agencySlug)}/property/${encodeURIComponent(property.id)}`),
      lastModified: property.lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.7,
      ...(property.images.length > 0
        ? { images: property.images.map((img) => absoluteUrl(img)) }
        : {}),
    })),
  ];

  return normalizeSitemapEntries(entries);
}
