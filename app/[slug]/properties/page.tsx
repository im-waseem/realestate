import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgencyPropertiesView } from "@/components/agency-website/AgencyWebsitePages";
import { getPublicAgencyProperties } from "@/lib/agency-website/data";
import { resolveWebsitePageContext } from "@/lib/agency-website/viewer";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { agencyCanonicalPath, hasActiveListingFilters } from "@/lib/seo/canonical";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const dynamic = "force-dynamic";

type PropertiesSearchParams = {
  q?: string;
  intent?: string;
  type?: string;
  minPrice?: string;
  maxPrice?: string;
  beds?: string;
  sort?: string;
  previewTemplate?: string;
};

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<PropertiesSearchParams>;
}): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency || agency.websiteConfig.published === false) {
    return { title: "Properties", robots: { index: false, follow: false } };
  }
  const canonical = `${agencyCanonicalPath(agency)}/properties`;
  return buildPageMetadata({
    title: `Properties by ${agency.name}${agency.city ? ` in ${agency.city}` : ""}`,
    description: `Browse verified buy, rent, and lease properties published by ${agency.name}.`,
    path: canonical,
    ogImage: agency.logo_url || agency.websiteConfig.heroImageUrl || undefined,
    index: !hasActiveListingFilters(query),
    follow: true,
  });
}

export default async function AgencyPropertiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<PropertiesSearchParams>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency) notFound();

  const minPrice = query.minPrice ? Number(query.minPrice) : undefined;
  const maxPrice = query.maxPrice ? Number(query.maxPrice) : undefined;
  const minBeds = query.beds ? Number(query.beds) : undefined;
  const sort =
    query.sort === "price-low" || query.sort === "price-high" ? query.sort : "newest";

  const [{ isStaffViewer, previewTemplateId, effectiveConfig }, result] = await Promise.all([
    resolveWebsitePageContext(agency, query.previewTemplate),
    getPublicAgencyProperties({
      agencyId: agency.id,
      agencyName: agency.name,
      searchText: query.q,
      intent: query.intent,
      propertyType: query.type,
      minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
      maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
      minBeds: Number.isFinite(minBeds) ? minBeds : undefined,
      sort,
      limit: 120,
    }),
  ]);

  return (
    <AgencyPropertiesView
      agency={agency}
      config={effectiveConfig}
      result={result}
      filters={query}
      previewTemplateId={previewTemplateId}
      isStaffViewer={isStaffViewer}
    />
  );
}
