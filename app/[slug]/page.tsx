import { AgencyCatalogView, type AgencyCatalogSearchParams } from "@/components/agency-catalog-page-view";
import { generateAgencyCatalogMetadata } from "@/lib/seo/agency-metadata";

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
  return <AgencyCatalogView idOrSlug={slug} query={query} />;
}
