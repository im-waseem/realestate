import { notFound } from "next/navigation";
import { AgencyWebsiteHome } from "@/components/agency-website/AgencyWebsiteHome";
import {
  getPublicAgencyProperties,
  getPublicAgencyServices,
  getPublicAgencyTeam,
} from "@/lib/agency-website/data";
import { resolveWebsitePageContext } from "@/lib/agency-website/viewer";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { generateAgencyCatalogMetadata } from "@/lib/seo/agency-metadata";
import {
  buildAgencySchema,
  buildOrganizationSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";

export const dynamic = "force-dynamic";

type HomeSearchParams = {
  previewTemplate?: string;
  q?: string;
  intent?: string;
  type?: string;
};

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<HomeSearchParams>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  return generateAgencyCatalogMetadata(slug, query);
}

export default async function AgencySlugPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<HomeSearchParams>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency) notFound();

  const [{ isStaffViewer, previewTemplateId, effectiveConfig }, listings, team, services] =
    await Promise.all([
      resolveWebsitePageContext(agency, query.previewTemplate),
      getPublicAgencyProperties({
        agencyId: agency.id,
        agencyName: agency.name,
        limit: 50,
      }),
      getPublicAgencyTeam(agency.id),
      getPublicAgencyServices(agency.id),
    ]);

  const jsonLd = wrapJsonLdGraph([
    buildOrganizationSchema(),
    buildAgencySchema({
      id: agency.id,
      name: agency.name,
      public_catalog_slug: agency.public_catalog_slug,
      description: agency.description,
      city: agency.city,
      state: agency.state,
      phone: agency.phone,
      website: agency.website,
      logo_url: agency.logo_url,
      service_areas: agency.service_areas,
    }),
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <AgencyWebsiteHome
        agency={agency}
        config={effectiveConfig}
        listings={listings}
        team={team}
        services={services}
        previewTemplateId={previewTemplateId}
        isStaffViewer={isStaffViewer}
      />
    </>
  );
}
