import { permanentRedirect } from "next/navigation";
import { AgencyCatalogView, type AgencyCatalogSearchParams } from "@/components/agency-catalog-page-view";
import { agencySlug } from "@/lib/agency-slug";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { generateAgencyCatalogMetadata } from "@/lib/seo/agency-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<AgencyCatalogSearchParams>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return generateAgencyCatalogMetadata(id, query);
}

export default async function AgencyQrPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<AgencyCatalogSearchParams>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(id);
  if (agency) {
    const canonicalSlug = agency.public_catalog_slug || agencySlug(agency.name);
    if (canonicalSlug && id !== canonicalSlug) {
      const qs = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) {
        if (value) qs.set(key, value);
      }
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      permanentRedirect(`/${encodeURIComponent(canonicalSlug)}${suffix}`);
    }
  }
  return <AgencyCatalogView idOrSlug={id} query={query} />;
}
