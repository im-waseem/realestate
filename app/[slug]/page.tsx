import { AgencyCatalogView, type AgencyCatalogSearchParams } from "@/components/agency-catalog-page-view";
import { generateAgencyCatalogMetadata } from "@/lib/seo/agency-metadata";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<AgencyCatalogSearchParams>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  return generateAgencyCatalogMetadata(slug, query);
}

export default async function AgencySlugPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<AgencyCatalogSearchParams>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency) notFound();
  return <AgencyCatalogView idOrSlug={slug} query={query} />;
}
