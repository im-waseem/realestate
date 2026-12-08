import Link from "next/link";
import { PlatformHeader } from "@/components/platform";
import { PropertyCard } from "@/components/property-card";
import { SiteFooter } from "@/components/site-footer";
import { DEMO_MODE } from "@/lib/demo/config";
import { createDemoSeed } from "@/lib/demo/seed";
import { publicProperties } from "@/lib/public-properties";
import type { PublicProperty } from "@/lib/supabase/database.types";
import styles from "@/components/property-market.module.css";
import type { Metadata } from "next";
import { requireAgencyUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Agency properties",
  description: "View property listings belonging to your agency.",
  robots: { index: false, follow: false },
};

export default async function Properties({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const num = (value: string | undefined, fallback: number) =>
    value?.trim() && Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;
  const page = Math.min(10000, Math.max(1, Math.floor(num(query.page, 1))));
  const searchText = query.q?.trim().slice(0, 100) || "";
  const intent = query.intent || "";
  const type = query.type || "";
  const minPrice = num(query.min, 0);
  const maxPrice = num(query.max, 1e12);
  const minBeds = Math.min(50, Math.floor(num(query.beds, 0)));

  let rawProperties: PublicProperty[];
  if (DEMO_MODE) {
    const demo = createDemoSeed();
    const needle = searchText.toLowerCase();
    const matched: PublicProperty[] = demo.properties
      .filter((item) => {
        const hay = `${item.title} ${item.locality} ${item.city} ${item.type} ${item.description}`.toLowerCase();
        const matchesQuery = !needle || hay.includes(needle);
        const matchesIntent = !intent || item.intent.toLowerCase() === intent.toLowerCase();
        const matchesType = !type || item.type.toLowerCase() === type.toLowerCase();
        const matchesPrice = item.price >= minPrice && item.price <= maxPrice;
        const matchesBeds = item.beds >= minBeds;
        return matchesQuery && matchesIntent && matchesType && matchesPrice && matchesBeds;
      })
      .map((item) => ({
        id: item.id,
        agency_name: demo.agency.name,
        title: item.title,
        description: item.description,
        price: item.price,
        type: item.type,
        intent: item.intent.toLowerCase(),
        beds: item.beds,
        baths: item.baths,
        area: item.sqft,
        locality: item.locality,
        city: item.city,
        amenities: "Lift, security, power backup",
        images: JSON.stringify([item.image]),
        furnishing: "semi_furnished",
        floor_number: 0,
        total_floors: null,
        car_parking: 1,
        two_wheeler_parking: 1,
        age_years: null,
        map_lat: 12.9716,
        map_lng: 77.5946,
        total_count: 0,
      }));
    const withTotal = matched.map((item) => ({ ...item, total_count: matched.length }));
    rawProperties = withTotal.slice((page - 1) * 12, page * 12);
  } else {
    await requireAgencyUser();
    rawProperties = await publicProperties({
      search_text: searchText,
      listing_intent: intent,
      property_type: type,
      minimum_price: minPrice,
      maximum_price: maxPrice,
      minimum_beds: minBeds,
      page_number: page,
    });
  }

  const sort = query.sort === "price-low" || query.sort === "price-high" ? query.sort : "newest";
  const properties = [...rawProperties].sort((a, b) =>
    sort === "price-low" ? a.price - b.price : sort === "price-high" ? b.price - a.price : 0
  );
  const total = Number(rawProperties[0]?.total_count || 0);

  function pageHref(next: number, nextSort = sort) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value && key !== "page" && key !== "sort") params.set(key, value);
    }
    if (nextSort !== "newest") params.set("sort", nextSort);
    params.set("page", String(next));
    return `/properties?${params}`;
  }

  return (
    <>
      <PlatformHeader />
      <main className={styles.market}>
        <div className={styles.marketHeader}>
          <div>
            <p className="kicker">CURATED AGENCY PORTFOLIO</p>
            <h1>Your agency <em>properties.</em></h1>
            <p className={styles.intro}>
              Discover and filter properties assigned to your agency across sale, rent, and lease listings.
            </p>
          </div>
          <Link className="btn" href="/dashboard/properties/new">+ Add property</Link>
        </div>

        <section className={styles.filtersShell} aria-label="Search and filter properties">
          <form action="/properties" className={styles.filters}>
            <label>
              City, neighbourhood or property
              <input name="q" type="search" defaultValue={query.q} maxLength={100} placeholder="Search your agency listings" />
            </label>
            <label>
              Looking to
              <select name="intent" defaultValue={query.intent || ""}>
                <option value="">Buy, rent or lease</option>
                <option value="sale">Buy</option>
                <option value="rent">Rent</option>
                <option value="lease">Lease</option>
              </select>
            </label>
            <label>
              Property type
              <select name="type" defaultValue={query.type || ""}>
                <option value="">All types</option>
                {["Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Plot", "Farm house", "Office", "Shop", "Showroom", "Warehouse"].map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <label>
              Bedrooms
              <select name="beds" defaultValue={query.beds || "0"}>
                <option value="0">Any bedrooms</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n}+ bedrooms</option>
                ))}
              </select>
            </label>
            <label>
              Minimum price (₹)
              <input name="min" type="number" min="0" max="1000000000000" defaultValue={query.min} placeholder="No minimum" />
            </label>
            <label>
              Maximum price (₹)
              <input name="max" type="number" min="0" max="1000000000000" defaultValue={query.max} placeholder="No maximum" />
            </label>
            <input type="hidden" name="sort" value={sort} />
            <div className={styles.filterActions}>
              <button className="btn">Search properties</button>
              <Link href="/properties">Clear filters</Link>
            </div>
          </form>
        </section>

        <div className={styles.resultsBar}>
          <p className={styles.intro}>
            {total ? `${total} agency ${total === 1 ? "property" : "properties"} found` : "No matching agency properties on this page"}
          </p>
          <div className={styles.sortLinks} aria-label="Sort properties">
            <span>Sort:</span>
            <Link href={pageHref(1, "newest")} aria-current={sort === "newest" ? "true" : undefined}>Newest</Link>
            <Link href={pageHref(1, "price-low")} aria-current={sort === "price-low" ? "true" : undefined}>Price: Low to High</Link>
            <Link href={pageHref(1, "price-high")} aria-current={sort === "price-high" ? "true" : undefined}>Price: High to Low</Link>
          </div>
        </div>

        {properties.length ? (
          <div className={styles.grid}>
            {properties.map((property) => <PropertyCard key={property.id} property={property} />)}
          </div>
        ) : (
          <div className={styles.empty}>
            <h2>No properties found.</h2>
            <p>Try a different search or manage all your agency listings from the workspace.</p>
            <Link className="btn" href="/dashboard/properties">Open agency properties</Link>
          </div>
        )}

        <nav className={styles.pagination} aria-label="Property pages">
          {page > 1 && <Link href={pageHref(page - 1)}>← Previous</Link>}
          <span>Page {page}</span>
          {page * 12 < total && <Link href={pageHref(page + 1)}>Next →</Link>}
        </nav>
      </main>
      <SiteFooter />
    </>
  );
}
