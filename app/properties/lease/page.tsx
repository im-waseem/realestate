import type { Metadata } from "next";
import { PublicDiscoveryView } from "@/components/public-discovery-page";
import { hasActiveListingFilters } from "@/lib/seo/canonical";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { searchPublicProperties } from "@/lib/seo/public-catalog";

export const dynamic = "force-dynamic";

const TITLE = "Commercial & Residential Properties for Lease in Karnataka";
const DESCRIPTION =
  "Browse offices, retail showrooms, warehouses, and residential properties available for lease across Karnataka from approved agencies on NammaBhoomi.";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}): Promise<Metadata> {
  const query = await searchParams;
  return buildPageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: "/properties/lease",
    index: !hasActiveListingFilters(query),
    follow: true,
  });
}

export default async function LeasePropertiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const query = await searchParams;
  const num = (value: string | undefined, fallback: number) =>
    value?.trim() && Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;
  const page = Math.min(1000, Math.max(1, Math.floor(num(query.page, 1))));
  const sort: "newest" | "price-low" | "price-high" =
    query.sort === "price-low" || query.sort === "price-high" ? query.sort : "newest";
  const filters = {
    page,
    searchText: query.q?.trim().slice(0, 100) || "",
    intent: "lease",
    propertyType: query.type?.trim().slice(0, 60) || "",
    minPrice: num(query.min, 0),
    maxPrice: num(query.max, 1e12),
    minBeds: Math.min(50, Math.floor(num(query.beds, 0))),
    sort,
  };
  const result = await searchPublicProperties(filters);

  return (
    <PublicDiscoveryView
      basePath="/properties/lease"
      eyebrow="LEASE PROPERTIES · KARNATAKA"
      heading="Properties for lease in"
      headingAccent="Karnataka."
      intro="Discover offices, showrooms, warehouses, and residential properties available on lease from approved real estate agencies across Karnataka."
      pageTitleForSchema={`${TITLE} | NammaBhoomi`}
      pageDescriptionForSchema={DESCRIPTION}
      breadcrumbs={[
        { name: "Home", path: "/" },
        { name: "Properties", path: "/properties" },
        { name: "Lease", path: "/properties/lease" },
      ]}
      lockedIntent="lease"
      properties={result.items}
      total={result.total}
      page={page}
      sort={sort}
      query={query}
    />
  );
}
