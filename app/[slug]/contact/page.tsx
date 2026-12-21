import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgencyContactView } from "@/components/agency-website/AgencyWebsitePages";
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
    return { title: "Contact Agency", robots: { index: false, follow: false } };
  }
  return buildPageMetadata({
    title: `Contact ${agency.name}${agency.city ? ` · ${agency.city}` : ""}`,
    description: `Contact ${agency.name} directly by phone, WhatsApp, or enquiry form for property viewings and consultations.`,
    path: `${agencyCanonicalPath(agency)}/contact`,
    ogImage: agency.logo_url || undefined,
    index: true,
    follow: true,
  });
}

export default async function AgencyContactPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sent?: string; message?: string; previewTemplate?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency) notFound();

  const { isStaffViewer, previewTemplateId, effectiveConfig } =
    await resolveWebsitePageContext(agency, query.previewTemplate);

  return (
    <AgencyContactView
      agency={agency}
      config={effectiveConfig}
      query={query}
      previewTemplateId={previewTemplateId}
      isStaffViewer={isStaffViewer}
    />
  );
}
