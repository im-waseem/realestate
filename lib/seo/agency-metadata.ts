import type { Metadata } from "next";
import { agencyCanonicalPath, hasActiveListingFilters } from "@/lib/seo/canonical";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { getPublicAgencyProperties } from "@/lib/agency-website/data";

export async function generateAgencyCatalogMetadata(
  idOrSlug: string,
  query: Record<string, string | undefined> = {},
): Promise<Metadata> {
  const agency = await publicAgencyByIdOrSlug(idOrSlug);
  if (!agency) {
    return {
      title: "Agency property listings",
      robots: { index: false, follow: false },
    };
  }

  if (agency.websiteConfig.published === false) {
    return {
      title: `${agency.name} | Website Offline`,
      robots: { index: false, follow: false },
    };
  }

  const canonical = agencyCanonicalPath(agency);
  const place = [agency.city, agency.state].filter(Boolean).join(", ");
  const title = place ? `${agency.name} | Properties in ${place}` : `${agency.name} | Property Listings`;
  const rawDesc = (agency.websiteConfig.heroDescription || agency.description || "").trim();
  const description = rawDesc
    ? `${rawDesc.slice(0, 145)}${rawDesc.length > 145 ? "…" : ""}`
    : `Explore verified properties from ${agency.name}${place ? ` in ${place}` : ""}. View specifications, photos, and contact the agency directly on NammaBhoomi.`;

  let hasListings = false;
  try {
    const result = await getPublicAgencyProperties({
      agencyId: agency.id,
      agencyName: agency.name,
      limit: 1,
    });
    hasListings = result.total > 0;
  } catch {
    hasListings = false;
  }

  const hasSubstantiveContent = hasListings || Boolean(agency.description?.trim());
  const indexable = hasSubstantiveContent && !hasActiveListingFilters(query);

  return buildPageMetadata({
    title,
    description,
    path: canonical,
    ogImage: agency.logo_url || agency.websiteConfig.heroImageUrl || undefined,
    ogImageAlt: `${agency.name} property catalogue`,
    index: indexable,
    follow: true,
  });
}
