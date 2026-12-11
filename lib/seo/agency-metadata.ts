import type { Metadata } from "next";
import { agencyCanonicalPath, hasActiveListingFilters } from "@/lib/seo/canonical";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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

  const canonical = agencyCanonicalPath(agency);
  const place = [agency.city, agency.state].filter(Boolean).join(", ");
  const title = place ? `${agency.name} | Properties in ${place}` : `${agency.name} | Property Listings`;
  const description = agency.description?.trim()
    ? `${agency.description.trim().slice(0, 145)}${agency.description.trim().length > 145 ? "…" : ""}`
    : `Explore customer-visible properties from ${agency.name}${place ? ` in ${place}` : ""}. View specifications, photos, and contact the agency directly on NammaBhoomi.`;

  let hasListings = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.rpc("realty_public_agency_properties", {
      target_agency_id: agency.id,
      page_number: 1,
    });
    hasListings = Boolean(data && data.length > 0);
  } catch {
    hasListings = false;
  }

  const hasSubstantiveContent = hasListings || Boolean(agency.description?.trim());
  const indexable = hasSubstantiveContent && !hasActiveListingFilters(query);

  return buildPageMetadata({
    title,
    description,
    path: canonical,
    ogImage: agency.logo_url || undefined,
    ogImageAlt: `${agency.name} property catalogue`,
    index: indexable,
    follow: true,
  });
}
