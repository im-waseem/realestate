import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgencyAboutView } from "@/components/agency-website/AgencyWebsitePages";
import {
  getPublicAgencyProperties,
  getPublicAgencyServices,
  getPublicAgencyTeam,
} from "@/lib/agency-website/data";
import { resolveWebsitePageContext } from "@/lib/agency-website/viewer";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { agencyCanonicalPath } from "@/lib/seo/canonical";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency || agency.websiteConfig.published === false) {
    return { title: "About Agency", robots: { index: false, follow: false } };
  }
  return buildPageMetadata({
    title: `About ${agency.name}${agency.city ? ` · ${agency.city}` : ""}`,
    description:
      agency.description?.trim().slice(0, 155) ||
      `Learn about ${agency.name}, service areas, advisors, and real estate expertise.`,
    path: `${agencyCanonicalPath(agency)}/about`,
    ogImage: agency.logo_url || undefined,
    index: true,
    follow: true,
  });
}

export default async function AgencyAboutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ previewTemplate?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency) notFound();

  const [{ isStaffViewer, previewTemplateId, effectiveConfig }, team, services, props] =
    await Promise.all([
      resolveWebsitePageContext(agency, query.previewTemplate),
      getPublicAgencyTeam(agency.id),
      getPublicAgencyServices(agency.id),
      getPublicAgencyProperties({
        agencyId: agency.id,
        agencyName: agency.name,
        limit: 1,
      }),
    ]);

  return (
    <AgencyAboutView
      agency={agency}
      config={effectiveConfig}
      team={team}
      services={services}
      publishedCount={props.total}
      previewTemplateId={previewTemplateId}
      isStaffViewer={isStaffViewer}
    />
  );
}
