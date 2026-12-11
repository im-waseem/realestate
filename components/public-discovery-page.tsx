import Link from "next/link";
import { PlatformHeader } from "@/components/platform";
import { PropertyCard } from "@/components/property-card";
import { SiteFooter } from "@/components/site-footer";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import type { BreadcrumbEntry } from "@/lib/seo/structured-data";
import {
  buildBreadcrumbSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import { KARNATAKA_LOCALITIES, type LocalityDefinition } from "@/lib/seo/localities";
import type { PublicAgencySummary, PublicCatalogProperty } from "@/lib/seo/public-catalog";
import styles from "@/components/property-market.module.css";

const PROPERTY_TYPES = [
  "Apartment",
  "Villa",
  "Independent house",
  "Builder floor",
  "Penthouse",
  "Studio",
  "Plot",
  "Farm house",
  "Office",
  "Shop",
  "Showroom",
  "Warehouse",
] as const;

export type PublicDiscoveryViewProps = {
  basePath: string;
  eyebrow: string;
  heading: string;
  headingAccent?: string;
  intro: string;
  pageTitleForSchema: string;
  pageDescriptionForSchema: string;
  breadcrumbs: BreadcrumbEntry[];
  lockedIntent?: "sale" | "rent" | "lease";
  locality?: LocalityDefinition;
  localAgencies?: PublicAgencySummary[];
  properties: PublicCatalogProperty[];
  total: number;
  page: number;
  sort: "newest" | "price-low" | "price-high";
  query: Record<string, string | undefined>;
};

export function PublicDiscoveryView({
  basePath,
  eyebrow,
  heading,
  headingAccent,
  intro,
  pageTitleForSchema,
  pageDescriptionForSchema,
  breadcrumbs,
  lockedIntent,
  locality,
  localAgencies = [],
  properties,
  total,
  page,
  sort,
  query,
}: PublicDiscoveryViewProps) {
  function pageHref(nextPage: number, nextSort = sort) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value && key !== "page" && key !== "sort") params.set(key, value);
    }
    if (nextSort !== "newest") params.set("sort", nextSort);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }

  const jsonLd = wrapJsonLdGraph([
    buildBreadcrumbSchema(breadcrumbs),
    buildWebPageSchema({
      path: basePath,
      name: pageTitleForSchema,
      description: pageDescriptionForSchema,
    }),
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <main className={styles.market} id="main-content" tabIndex={-1}>
        <PageBreadcrumb items={breadcrumbs.map((b) => ({ label: b.name, href: b.path }))} />

        <div className={styles.marketHeader}>
          <div>
            <p className="kicker">{eyebrow}</p>
            <h1>
              {heading} {headingAccent && <em>{headingAccent}</em>}
            </h1>
            <p className={styles.intro}>{intro}</p>
          </div>
          <Link className="btn" href="/register">Register your agency →</Link>
        </div>

        <nav aria-label="Property discovery categories" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
          <Link className="btn small workspace-secondary" href="/properties" aria-current={basePath === "/properties" ? "page" : undefined}>All Properties</Link>
          <Link className="btn small workspace-secondary" href="/properties/buy" aria-current={basePath === "/properties/buy" ? "page" : undefined}>Buy (Sale)</Link>
          <Link className="btn small workspace-secondary" href="/properties/rent" aria-current={basePath === "/properties/rent" ? "page" : undefined}>Rent</Link>
          <Link className="btn small workspace-secondary" href="/properties/lease" aria-current={basePath === "/properties/lease" ? "page" : undefined}>Lease</Link>
          <Link className="btn small workspace-secondary" href="/guide">Karnataka Property Guide</Link>
        </nav>

        <section className={styles.filtersShell} aria-label="Search and filter public properties">
          <form action={basePath} className={styles.filters}>
            <label>
              City, neighbourhood or property
              <input
                name="q"
                type="search"
                defaultValue={query.q}
                maxLength={100}
                placeholder={locality ? `Search in ${locality.name}...` : "Bengaluru, Mysuru, Kolar, Whitefield..."}
              />
            </label>
            {!lockedIntent && (
              <label>
                Looking to
                <select name="intent" defaultValue={query.intent || ""}>
                  <option value="">Buy, rent or lease</option>
                  <option value="sale">Buy</option>
                  <option value="rent">Rent</option>
                  <option value="lease">Lease</option>
                </select>
              </label>
            )}
            <label>
              Property type
              <select name="type" defaultValue={query.type || ""}>
                <option value="">All types</option>
                {PROPERTY_TYPES.map((typeOption) => (
                  <option key={typeOption} value={typeOption}>{typeOption}</option>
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
              <button className="btn" type="submit">Search properties</button>
              <Link href={basePath}>Clear filters</Link>
            </div>
          </form>
        </section>

        <div className={styles.resultsBar}>
          <p className={styles.intro}>
            {total
              ? `${total} customer-visible ${total === 1 ? "property" : "properties"} available`
              : "No matching customer-visible listings found right now"}
          </p>
          <div className={styles.sortLinks} aria-label="Sort properties">
            <span>Sort:</span>
            <Link href={pageHref(1, "newest")} aria-current={sort === "newest" ? "true" : undefined}>Newest</Link>
            <Link href={pageHref(1, "price-low")} aria-current={sort === "price-low" ? "true" : undefined}>Price: Low to High</Link>
            <Link href={pageHref(1, "price-high")} aria-current={sort === "price-high" ? "true" : undefined}>Price: High to Low</Link>
          </div>
        </div>

        {properties.length > 0 ? (
          <div className={styles.grid}>
            {properties.map((property) => (
              <PropertyCard key={property.id} property={property} agencySlug={property.agency_slug} />
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <h2>No matching listings currently published.</h2>
            <p>
              Try adjusting your filters or explore another Karnataka locality. Real estate agencies can register for a workspace to publish customer-visible listings.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
              <Link className="btn" href={basePath === "/properties" ? "/guide" : "/properties"}>
                {basePath === "/properties" ? "Read Karnataka Property Guide" : "View all properties"}
              </Link>
              <Link className="btn workspace-secondary" href="/register">Register your agency</Link>
            </div>
          </div>
        )}

        {(page > 1 || page * 12 < total) && (
          <nav className={styles.pagination} aria-label="Property pages">
            {page > 1 && <Link href={pageHref(page - 1)}>← Previous</Link>}
            <span>Page {page}</span>
            {page * 12 < total && <Link href={pageHref(page + 1)}>Next →</Link>}
          </nav>
        )}

        {locality && (
          <section style={{ marginTop: 40, padding: "24px", border: "1px solid var(--nb-border)", borderRadius: "var(--nb-radius-lg)", background: "var(--nb-surface)", display: "grid", gap: 16 }}>
            <div>
              <p className="kicker" style={{ margin: "0 0 6px" }}>{locality.name.toUpperCase()} REAL ESTATE OVERVIEW</p>
              <h2 style={{ margin: "0 0 8px" }}>Buying, renting &amp; verifying property in {locality.name}</h2>
              <p className="intro" style={{ maxWidth: "none" }}>{locality.intro}</p>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, color: "var(--nb-text-secondary)", fontSize: 14 }}>
              {locality.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div>
              <strong style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--nb-text-secondary)" }}>
                Popular corridors &amp; micro-markets:
              </strong>{" "}
              <span style={{ fontSize: 14, color: "var(--nb-text)" }}>{locality.nearbyAreas.join(" · ")}</span>
            </div>

            {localAgencies.length > 0 && (
              <div>
                <h3 style={{ fontFamily: "var(--serif)", fontSize: 20, margin: "4px 0 10px" }}>
                  Approved agency catalogues in {locality.name}
                </h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  {localAgencies.map((agency) => (
                    <Link
                      key={agency.id}
                      href={`/${encodeURIComponent(agency.slug)}`}
                      className="btn small workspace-secondary"
                    >
                      {agency.name} ({agency.listingCount})
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", borderTop: "1px solid var(--nb-border)", paddingTop: 14, fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>Nearby Karnataka markets:</span>
              {locality.nearbySlugs.map((nearbySlug) => {
                const nearby = KARNATAKA_LOCALITIES.find((item) => item.slug === nearbySlug);
                if (!nearby) return null;
                return (
                  <Link key={nearby.slug} href={`/properties/${nearby.slug}`}>
                    Properties in {nearby.name}
                  </Link>
                );
              })}
              <Link href="/guide">Karnataka Property Guide</Link>
            </div>
          </section>
        )}

        <section style={{ marginTop: 32, padding: "22px 24px", border: "1px solid var(--nb-border)", borderRadius: "var(--nb-radius-lg)", background: "var(--nb-surface)" }}>
          <p className="kicker" style={{ margin: "0 0 6px" }}>EXPLORE BY KARNATAKA CITY</p>
          <nav aria-label="Karnataka city property pages" style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", fontSize: 13.5 }}>
            {KARNATAKA_LOCALITIES.map((item) => (
              <Link key={item.slug} href={`/properties/${item.slug}`}>
                {item.name}
              </Link>
            ))}
          </nav>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
