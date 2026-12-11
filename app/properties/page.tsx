import type { Metadata } from "next";
import { PublicDiscoveryView } from "@/components/public-discovery-page";
import { hasActiveListingFilters } from "@/lib/seo/canonical";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { searchPublicProperties } from "@/lib/seo/public-catalog";

export const dynamic = "force-dynamic";

const BASE_TITLE = "Properties for Sale and Rent in Karnataka";
const BASE_DESCRIPTION =
  "Discover customer-visible properties for sale, rent, and lease across Karnataka. Filter by city, property type, bedrooms, and budget, and enquire directly with listing agencies.";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}): Promise<Metadata> {
  const query = await searchParams;
  const filtered = hasActiveListingFilters(query);
  return buildPageMetadata({
    title: BASE_TITLE,
    description: BASE_DESCRIPTION,
    path: "/properties",
    index: !filtered,
    follow: true,
  });
}

function parseFilterParams(query: Record<string, string | undefined>) {
  const num = (value: string | undefined, fallback: number) =>
    value?.trim() && Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;
  const page = Math.min(1000, Math.max(1, Math.floor(num(query.page, 1))));
  const searchText = query.q?.trim().slice(0, 100) || "";
  const intent = query.intent === "sale" || query.intent === "rent" || query.intent === "lease" ? query.intent : "";
  const propertyType = query.type?.trim().slice(0, 60) || "";
  const minPrice = num(query.min, 0);
  const maxPrice = num(query.max, 1e12);
  const minBeds = Math.min(50, Math.floor(num(query.beds, 0)));
  const sort: "newest" | "price-low" | "price-high" =
    query.sort === "price-low" || query.sort === "price-high" ? query.sort : "newest";
  return { page, searchText, intent, propertyType, minPrice, maxPrice, minBeds, sort };
}

export default async function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const query = await searchParams;
  const filters = parseFilterParams(query);
  const result = await searchPublicProperties(filters);

  return (
    <PublicDiscoveryView
      basePath="/properties"
      eyebrow="PUBLIC PROPERTY DISCOVERY · KARNATAKA"
      heading="Discover properties across"
      headingAccent="Karnataka."
      intro="Search customer-visible apartments, independent houses, plots, and commercial listings from approved real estate agencies, and send enquiries directly to the listing agency."
      pageTitleForSchema={`${BASE_TITLE} | NammaBhoomi`}
      pageDescriptionForSchema={BASE_DESCRIPTION}
      breadcrumbs={[{ name: "Home", path: "/" }, { name: "Properties", path: "/properties" }]}
      properties={result.items}
      total={result.total}
      page={filters.page}
      sort={filters.sort}
      query={query}
    />
  );
}
