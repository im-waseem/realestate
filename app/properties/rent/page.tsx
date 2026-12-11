import type { Metadata } from "next";
import { PublicDiscoveryView } from "@/components/public-discovery-page";
import { hasActiveListingFilters } from "@/lib/seo/canonical";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { searchPublicProperties } from "@/lib/seo/public-catalog";

export const dynamic = "force-dynamic";

const TITLE = "Properties for Rent in Karnataka | Flats & Houses";
const DESCRIPTION =
  "Find flats, independent houses, villas, and commercial spaces for rent across Bengaluru, Mysuru, and Karnataka on NammaBhoomi with transparent rent and deposit details.";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}): Promise<Metadata> {
  const query = await searchParams;
  return buildPageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: "/properties/rent",
    index: !hasActiveListingFilters(query),
    follow: true,
  });
}

export default async function RentPropertiesPage({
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
    intent: "rent",
    propertyType: query.type?.trim().slice(0, 60) || "",
    minPrice: num(query.min, 0),
    maxPrice: num(query.max, 1e12),
    minBeds: Math.min(50, Math.floor(num(query.beds, 0))),
    sort,
  };
  const result = await searchPublicProperties(filters);

  return (
    <PublicDiscoveryView
      basePath="/properties/rent"
      eyebrow="RENTAL PROPERTIES · KARNATAKA"
      heading="Houses & flats for rent in"
      headingAccent="Karnataka."
      intro="Explore customer-visible apartments, independent houses, and commercial spaces for rent with monthly rent, deposit, furnishing, and agency contact details."
      pageTitleForSchema={`${TITLE} | NammaBhoomi`}
      pageDescriptionForSchema={DESCRIPTION}
      breadcrumbs={[
        { name: "Home", path: "/" },
        { name: "Properties", path: "/properties" },
        { name: "Rent", path: "/properties/rent" },
      ]}
      lockedIntent="rent"
      properties={result.items}
      total={result.total}
      page={page}
      sort={sort}
      query={query}
    />
  );
}
