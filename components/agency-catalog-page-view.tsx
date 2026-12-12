import type { CSSProperties } from "react";
import Link from "next/link";
import Image from "next/image";
import { submitAgencyQrEnquiry } from "@/app/actions";
import { AgencyCatalogHeader } from "@/components/agency-catalog-header";
import { AgencyCatalogResults } from "@/components/agency-catalog-results";
import { AgencyQrUpdateForm } from "@/components/agency-qr-update-form";
import { AgencySearchDock } from "@/components/agency-search-dock";
import { MotionReveal } from "@/components/motion";
import { SiteFooter } from "@/components/site-footer";
import { UiIcon } from "@/components/ui-icon";
import { agencySlug } from "@/lib/agency-slug";
import { propertyImages } from "@/lib/property-images";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { agencyCanonicalPath } from "@/lib/seo/canonical";
import { getLocalitySlugForCity } from "@/lib/seo/localities";
import {
  buildAgencySchema,
  buildBreadcrumbSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import type { PublicProperty } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AgencyCatalogSearchParams = {
  sent?: string;
  message?: string;
  page?: string;
  q?: string;
  intent?: string;
  type?: string;
  min?: string;
  max?: string;
  beds?: string;
};

const publicPropertyTypes = [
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

/*
const AGENCY_CATEGORY_CARDS = [
  {
    type: "Apartment",
    title: "Apartments",
    description: "Contemporary urban flats with light-filled layouts and shared amenities.",
    image: "/images/interior.jpg",
    icon: "building" as const,
  },
  {
    type: "Villa",
    title: "Villas",
    description: "Spacious private villas designed for quiet neighbourhood living.",
    image: "/images/architecture.jpg",
    icon: "home" as const,
  },
  {
    type: "Independent house",
    title: "Independent Houses",
    description: "Standalone homes and residential residences built for families.",
    image: "/images/architecture.jpg",
    icon: "home" as const,
  },
  {
    type: "Plot",
    title: "Plots & Land",
    description: "Clear-title residential plots and development-ready land parcels.",
    image: "/images/architecture.jpg",
    icon: "land" as const,
  },
  {
    type: "Office",
    title: "Commercial Spaces",
    description: "Strategic office suites, retail showrooms, and business spaces.",
    image: "/images/interior.jpg",
    icon: "building" as const,
  },
  {
    type: "Farm house",
    title: "Farm & Estates",
    description: "Expansive farm houses, estates, and green acreage outside the city.",
    image: "/images/architecture.jpg",
    icon: "land" as const,
  },
];
*/

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

function CategorySvg({ name }: { name: "home" | "building" | "land" | "arrow" | "check" | "shield" | "pin" | "search" }) {
  const paths: Record<typeof name, React.ReactNode> = {
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    check: <path d="m5 12 4 4L19 6" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    pin: (
      <>
        <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
        <circle cx="12" cy="10" r="2.4" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 4.5 6.5v5.8c0 4.9 3.2 8.2 7.5 9.2 4.3-1 7.5-4.3 7.5-9.2V6.5L12 3Z" />
        <path d="m9.2 12.2 2 2 3.8-4" />
      </>
    ),
    home: <path d="m3 10.5 9-7.5 9 7.5M5.5 9.5V20h13V9.5M9.5 20v-6.5h5V20" />,
    building: <path d="M4 21V5l8-3 8 3v16M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4" />,
    land: <path d="M3 19h18M5 19l5-8 4 5 3-4 2 7" />,
  };
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      {paths[name]}
    </svg>
  );
}

export async function AgencyCatalogView({
  idOrSlug,
  query,
}: {
  idOrSlug: string;
  query: AgencyCatalogSearchParams;
}) {
  const page = Math.max(1, Math.min(1000, Number.parseInt(query.page || "1", 10) || 1));
  const searchText = (query.q || "").trim().slice(0, 100);
  const intent = query.intent === "sale" || query.intent === "rent" || query.intent === "lease" ? query.intent : "";
  const propertyType = (publicPropertyTypes as readonly string[]).includes(query.type || "") ? query.type! : "";
  const numberFilter = (value: string | undefined, fallback: number) =>
    value && Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;
  const minimumPrice = numberFilter(query.min, 0);
  const maximumPrice = Math.max(minimumPrice, numberFilter(query.max, 1_000_000_000_000));
  const minimumBeds = Math.min(50, Math.floor(numberFilter(query.beds, 0)));

  const supabase = await createSupabaseServerClient();
  const agency = await publicAgencyByIdOrSlug(idOrSlug);
  const publicSlug = agency ? agency.public_catalog_slug || agencySlug(agency.name) : idOrSlug;
  const displayName = agency ? agency.card_title || agency.name : "NAMMABHOOMI";
  const agencyThemeStyle = {
    "--agency-brand": agency?.card_color || "#173b30",
    "--agency-accent": agency?.card_accent || "#b8d9bd",
  } as CSSProperties;

  let listings: PublicProperty[] = [];
  let listingCount = 0;
  let saleCount = 0;
  let rentCount = 0;
  let leaseCount = 0;
  let catalogLoadFailed = false;

  if (agency) {
    const baseArgs = {
      target_agency_id: agency.id,
      page_number: 1,
      search_text: searchText,
      property_type: propertyType,
      minimum_price: minimumPrice,
      maximum_price: maximumPrice,
      minimum_beds: minimumBeds,
    };
    const [catalogResult, saleResult, rentResult, leaseResult] = await Promise.all([
      supabase.rpc("realty_public_agency_properties", { ...baseArgs, target_agency_id: agency.id, page_number: page, listing_intent: intent }),
      supabase.rpc("realty_public_agency_properties", { ...baseArgs, listing_intent: "sale" }),
      supabase.rpc("realty_public_agency_properties", { ...baseArgs, listing_intent: "rent" }),
      supabase.rpc("realty_public_agency_properties", { ...baseArgs, listing_intent: "lease" }),
    ]);
    catalogLoadFailed = Boolean(catalogResult.error || saleResult.error || rentResult.error || leaseResult.error);
    listings = (catalogResult.data || []) as PublicProperty[];
    listingCount = Number(listings[0]?.total_count || 0);
    saleCount = Number(saleResult.data?.[0]?.total_count || 0);
    rentCount = Number(rentResult.data?.[0]?.total_count || 0);
    leaseCount = Number(leaseResult.data?.[0]?.total_count || 0);
  }

  const pageCount = Math.ceil(listingCount / 12);
  const totalPortfolioCount = saleCount + rentCount + leaseCount;
  const showcaseProperty = listings[0] || null;
  const showcaseImage = showcaseProperty ? propertyImages(showcaseProperty.images)[0] || "/images/architecture.jpg" : "/images/architecture.jpg";
  const localitySlug = agency?.city ? getLocalitySlugForCity(agency.city) : null;

  let qrEditsEnabled = false;
  if (agency) {
    try {
      const admin = createSupabaseAdminClient();
      const { data: settings, error: settingsError } = await admin
        .from("agency_qr_edit_settings")
        .select("enabled")
        .eq("agency_id", agency.id)
        .maybeSingle();
      qrEditsEnabled = !settingsError && (settings?.enabled ?? true);
    } catch {
      qrEditsEnabled = false;
    }
  }

  function catalogHref(changes: Record<string, string>) {
    const params = new URLSearchParams();
    for (const key of ["q", "intent", "type", "min", "max", "beds"] as const) {
      const value = changes[key] ?? query[key] ?? "";
      if (value) params.set(key, value);
    }
    if (changes.page) params.set("page", changes.page);
    return `/${encodeURIComponent(publicSlug)}${params.size ? `?${params.toString()}` : ""}#agency-listings-title`;
  }

  const whatsappDigits = agency?.whatsapp ? agency.whatsapp.replace(/\D/g, "") : "";
  const heroSearchIntent = intent === "sale" || intent === "rent" ? intent : "";

  const jsonLd = agency
    ? wrapJsonLdGraph([
        buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: agency.name, path: agencyCanonicalPath(agency) },
        ]),
        buildAgencySchema(agency),
        buildWebPageSchema({
          path: agencyCanonicalPath(agency),
          name: `${agency.name} | Properties${agency.city ? ` in ${agency.city}` : ""}`,
          description:
            agency.description?.trim() ||
            `Customer-visible properties and direct enquiry storefront for ${agency.name}.`,
        }),
      ])
    : null;

  return (
    <div className="nb-page" style={agencyThemeStyle}>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />}
      <AgencyCatalogHeader
        agencyName={displayName}
        agencySubtitle={agency ? (agency.card_tagline || "VERIFIED AGENCY CATALOG") : "REAL ESTATE MARKETPLACE"}
        agencySlug={publicSlug}
        logoUrl={agency?.logo_url}
        hasAgency={Boolean(agency)}
      />

      {agency ? (
        <main id="main-content" tabIndex={-1} className="nb-shell">
          {/* SECTION 1: ARCHITECTURAL HERO */}
          <section className="nb-hero-wrap" aria-labelledby="hero-title">
            <div className="nb-hero">
              <div className="nb-hero-media">
                <Image
                  src="/images/architecture.jpg"
                  alt={`${agency.name} architectural property showcase`}
                  fill
                  priority
                  sizes="(max-width: 767px) 100vw, (max-width: 1360px) 100vw, 1360px"
                />
                <div className="nb-hero-scrim" />
              </div>

              <div className="nb-hero-watermark" aria-hidden="true">
                <span>{displayName}</span>
                <small>{agency.card_tagline || "LAND · HOMES · ARCHITECTURE"}</small>
              </div>

              <div className="nb-hero-bottom">
                <div className="nb-hero-copy">
                  <p className="nb-hero-eyebrow">
                    {agency.rera_verified ? "RERA VERIFIED AGENCY" : "YOUR LOCAL PROPERTY COLLECTION"}
                  </p>
                  <h1 id="hero-title">
                    {agency.name} — Let&apos;s find the right <em>place.</em>
                  </h1>
                  <p>
                    Browse {agency.name}&apos;s current listings{agency.city ? ` in ${agency.city}` : ""}, compare the details, and contact the agency directly when you find a fit.
                  </p>
                </div>

                <div className="nb-hero-center-action">
                  <a href="#agency-listings-title" className="nb-hero-pill-btn">
                    <span>Explore Properties</span>
                    <span><CategorySvg name="arrow" /></span>
                  </a>
                </div>

                <div className="nb-hero-stats">
                  <div className="nb-hero-stat-card">
                    <strong>{totalPortfolioCount}</strong>
                    <span>Customer-visible {totalPortfolioCount === 1 ? "property" : "properties"}</span>
                  </div>
                  <div className="nb-hero-stat-card">
                    <strong>{saleCount} Sale · {rentCount + leaseCount} Rent</strong>
                    <span>Available across sale, rent &amp; lease</span>
                  </div>
                  <div className="nb-hero-stat-card">
                    <strong>{agency.city || "Direct"}</strong>
                    <span>{agency.rera_agent_number ? `RERA: ${agency.rera_agent_number}` : "Direct agency consultation"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* INTEGRATED SEARCH DOCK */}
            <AgencySearchDock
              key={`${heroSearchIntent}|${searchText}|${propertyType}|${query.min || ""}|${query.max || ""}|${query.beds || ""}`}
              publicSlug={publicSlug}
              initialIntent={heroSearchIntent}
              initialQuery={searchText}
              initialType={propertyType}
              propertyTypes={publicPropertyTypes}
              minPrice={query.min || ""}
              maxPrice={query.max || ""}
              beds={query.beds || ""}
            />

            <div className="nb-trust-strip">
              <span><CategorySvg name="check" /> Direct {agency.name} listings</span>
              <span><CategorySvg name="check" /> Transparent specifications &amp; photos</span>
              <span><CategorySvg name="check" /> {agency.rera_verified ? "RERA verified workspace" : "Direct client enquiry"}</span>
            </div>
          </section>

          {/* SECTION 2: ABOUT AGENCY */}
          <MotionReveal>
            <section id="about-agency" className="nb-section" aria-labelledby="about-agency-heading">
              <div className="nb-about-grid">
                <div className="nb-about-copy">
                  <p className="kicker">ABOUT {displayName.toUpperCase()}</p>
                  <h2 id="about-agency-heading">
                    Built on trust.<br />Curated by <em>{agency.name}.</em>
                  </h2>
                  <p>
                    {agency.description
                      || `${agency.name} connects homebuyers, tenants, and investors with residential and commercial listings, transparent property details, and direct responsive support.`}
                  </p>

                  <div className="nb-about-highlights">
                    <div className="nb-highlight-item">
                      <span className="nb-highlight-icon"><CategorySvg name="shield" /></span>
                      <strong>Customer-Visible Portfolio</strong>
                      <span>{totalPortfolioCount} customer-visible {totalPortfolioCount === 1 ? "property" : "properties"} with published details.</span>
                    </div>
                    <div className="nb-highlight-item">
                      <span className="nb-highlight-icon"><CategorySvg name="home" /></span>
                      <strong>Direct Contact</strong>
                      <span>{agency.phone || agency.whatsapp || "Submit an enquiry directly to the agency team."}</span>
                    </div>
                    <div className="nb-highlight-item">
                      <span className="nb-highlight-icon"><CategorySvg name="pin" /></span>
                      <strong>Local Reach</strong>
                      <span>{agency.service_areas || agency.city || agency.address || "Serving local buyers and tenants."}</span>
                    </div>
                  </div>

                  <div className="property-page-actions">
                    <a href="#enquiry" className="nb-pill-cta">
                      <span>Send Enquiry</span>
                      <span className="nb-pill-cta-circle"><CategorySvg name="arrow" /></span>
                    </a>
                    {whatsappDigits ? (
                      <a
                        href={`https://wa.me/${whatsappDigits}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn workspace-secondary"
                      >
                        WhatsApp Agency
                      </a>
                    ) : (
                      <a href="#agency-listings-title" className="btn workspace-secondary">
                        Browse Catalog
                      </a>
                    )}
                    {localitySlug && (
                      <Link href={`/properties/${localitySlug}`} className="btn workspace-secondary">
                        Explore {agency.city}
                      </Link>
                    )}
                  </div>
                </div>

                <div className="nb-about-media">
                  <Image
                    src="/images/interior.jpg"
                    alt={`${agency.name} architectural interiors`}
                    fill
                    sizes="(max-width: 767px) 100vw, (max-width: 1360px) 50vw, 680px"
                  />
                  <div className="nb-about-float-card">
                    <small>{agency.rera_verified ? "RERA Verified Partner" : "Agency Portfolio"}</small>
                    <strong>{displayName}</strong>
                    <p>{agency.card_tagline || agency.address || "Connecting land, homes, and trusted service under one roof."}</p>
                  </div>
                </div>
              </div>
            </section>
          </MotionReveal>

          {/* SECTION 3: PROPERTY CATEGORIES (temporarily commented for later update)
          <MotionReveal>
            <section id="categories" className="nb-dark-band" aria-labelledby="categories-heading">
              <div className="nb-section-header">
                <div>
                  <p className="kicker">PROPERTY CATEGORIES</p>
                  <h2 id="categories-heading">Explore spaces tailored to <em>your goals.</em></h2>
                </div>
                <p className="nb-section-lead">
                  Filter {agency.name}&apos;s catalog by residential apartments, villas, independent homes, plots, or commercial assets.
                </p>
              </div>

              <div className="nb-category-grid">
                {AGENCY_CATEGORY_CARDS.map((category) => (
                  <Link
                    key={category.type}
                    href={catalogHref({ type: category.type, page: "" })}
                    className="nb-category-card"
                  >
                    <div className="nb-category-card-bg" aria-hidden="true">
                      <Image src={category.image} alt="" fill sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 227px" />
                      <div className="nb-category-card-scrim" />
                    </div>
                    <div className="nb-category-content">
                      <span className="nb-category-icon"><CategorySvg name={category.icon} /></span>
                      <div>
                        <h3>{category.title}</h3>
                        <p>{category.description}</p>
                      </div>
                      <div className="nb-category-foot">
                        <span>Explore</span>
                        <span className="nb-circle-arrow"><CategorySvg name="arrow" /></span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </MotionReveal>
          */}

          {/* SECTION 4: FULL AGENCY LISTINGS CATALOG */}
          <section className="nb-section" aria-labelledby="agency-listings-title">
            <div className="nb-section-header">
              <div>
                <p className="kicker">{agency.name.toUpperCase()} LISTINGS</p>
                <h2 id="agency-listings-title">Discover spaces worth <em>calling home.</em></h2>
              </div>
              <span className="badge">
                {listingCount} customer-visible {listingCount === 1 ? "property" : "properties"}
              </span>
            </div>

            <nav className="agency-catalog-intents" aria-label="Filter listings by intent">
              <Link className={!intent ? "active" : ""} href={catalogHref({ intent: "", page: "" })}>
                All ({totalPortfolioCount})
              </Link>
              <Link className={intent === "sale" ? "active" : ""} href={catalogHref({ intent: "sale", page: "" })}>
                For Sale ({saleCount})
              </Link>
              <Link className={intent === "rent" ? "active" : ""} href={catalogHref({ intent: "rent", page: "" })}>
                For Rent ({rentCount})
              </Link>
              <Link className={intent === "lease" ? "active" : ""} href={catalogHref({ intent: "lease", page: "" })}>
                For Lease ({leaseCount})
              </Link>
            </nav>

            <form
              key={`${searchText}-${intent}-${propertyType}-${query.min || ""}-${query.max || ""}-${minimumBeds}`}
              className="agency-catalog-filters"
              action={`/${encodeURIComponent(publicSlug)}`}
            >
              <label className="agency-catalog-search">
                <span aria-hidden="true"><UiIcon name="search" size={16} /></span>
                <input
                  type="search"
                  name="q"
                  defaultValue={searchText}
                  maxLength={100}
                  placeholder="Search properties by title or location..."
                />
              </label>
              <details className="agency-catalog-filter-menu">
                <summary><UiIcon name="filter" size={15} /> Filters</summary>
                <div className="agency-catalog-filter-fields">
                  <label>
                    Property type
                    <select name="type" defaultValue={propertyType}>
                      <option value="">All types</option>
                      {publicPropertyTypes.map((type) => (
                        <option key={type}>{type}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Minimum price
                    <input type="number" name="min" min="0" defaultValue={query.min || ""} placeholder="No minimum" />
                  </label>
                  <label>
                    Maximum price
                    <input type="number" name="max" min="0" defaultValue={query.max || ""} placeholder="No maximum" />
                  </label>
                  <label>
                    Bedrooms
                    <select name="beds" defaultValue={String(minimumBeds)}>
                      <option value="0">Any</option>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                  <button className="btn small" type="submit">Apply filters</button>
                  <Link href={`/${encodeURIComponent(publicSlug)}#agency-listings-title`}>Clear</Link>
                </div>
              </details>
              <input type="hidden" name="intent" value={intent} />
              <button className="agency-catalog-search-submit" type="submit" aria-label="Search listings">Search</button>
            </form>

            <nav className="agency-catalog-types" aria-label="Filter listings by type">
              {["", "Apartment", "Villa", "Plot", "Office", "Shop"].map((type) => (
                <Link key={type || "all"} className={propertyType === type ? "active" : ""} href={catalogHref({ type, page: "" })}>
                  {type || "All"}
                </Link>
              ))}
            </nav>

            <p className="agency-catalog-results-count">
              Showing {listingCount ? (page - 1) * 12 + 1 : 0}–{Math.min(page * 12, listingCount)} of {listingCount} customer-visible listings
            </p>

            <AgencyCatalogResults
              properties={listings}
              agencySlug={publicSlug}
              theme={{ color: agency.card_color || "#173b30", accent: agency.card_accent || "#b8d9bd", font: agency.card_font || "modern" }}
              emptyMessage={
                catalogLoadFailed
                  ? "The property catalog could not load. Please contact the agency or try again later."
                  : "Try clearing filters, or check back when the agency publishes more customer-visible listings."
              }
            />

            {pageCount > 1 && (
              <nav className="agency-qr-pagination" aria-label="Listing pages">
                {page > 1 && <Link href={catalogHref({ page: String(page - 1) })}>← Previous</Link>}
                <span>Page {page} of {pageCount}</span>
                {page < pageCount && <Link href={catalogHref({ page: String(page + 1) })}>Next →</Link>}
              </nav>
            )}
          </section>

          {/* SECTION 5: FEATURED PROPERTY SHOWCASE */}
          {showcaseProperty && (
            <MotionReveal>
              <section className="nb-section" style={{ paddingTop: 0 }} aria-labelledby="showcase-heading">
                <div className="nb-showcase">
                  <div className="nb-showcase-copy">
                    <p className="kicker">FEATURED LISTING</p>
                    <h2 id="showcase-heading">{showcaseProperty.title}</h2>
                    <p>
                      {showcaseProperty.description
                        || `${showcaseProperty.type} in ${showcaseProperty.locality}, ${showcaseProperty.city}. Open the full property page for specifications, nearby landmarks, and direct contact.`}
                    </p>
                    <div className="nb-showcase-specs">
                      <div>
                        <span>Location</span>
                        <strong>{showcaseProperty.locality}, {showcaseProperty.city}</strong>
                      </div>
                      <div>
                        <span>Property Type</span>
                        <strong>{showcaseProperty.type}</strong>
                      </div>
                      <div>
                        <span>Area</span>
                        <strong>{showcaseProperty.area.toLocaleString("en-IN")} sq ft</strong>
                      </div>
                      <div>
                        <span>Price</span>
                        <strong>
                          {money(showcaseProperty.price)}
                          {showcaseProperty.intent === "rent" || showcaseProperty.intent === "lease" ? " / month" : ""}
                        </strong>
                      </div>
                    </div>
                    <Link
                      href={`/${encodeURIComponent(publicSlug)}/property/${encodeURIComponent(showcaseProperty.id)}`}
                      className="nb-pill-cta"
                    >
                      <span>View Property Details</span>
                      <span className="nb-pill-cta-circle"><CategorySvg name="arrow" /></span>
                    </Link>
                  </div>

                  <div className="nb-showcase-media">
                    <Image
                      src={showcaseImage}
                      alt={`${showcaseProperty.title} — ${showcaseProperty.type} in ${showcaseProperty.locality}, ${showcaseProperty.city}`}
                      fill
                      sizes="(max-width: 767px) 100vw, (max-width: 1360px) 60vw, 816px"
                      unoptimized={Boolean(showcaseImage.startsWith("https://"))}
                    />
                  </div>
                </div>
              </section>
            </MotionReveal>
          )}

          {/* SECTION 6: AGENCY OFFICE PROFILE & MAP */}
          <MotionReveal>
            <section id="agency-office" className="nb-section" style={{ paddingTop: 0 }} aria-labelledby="agency-office-heading">
              <div className="nb-section-header">
                <div>
                  <p className="kicker">AGENCY DETAILS</p>
                  <h2 id="agency-office-heading">{agency.name}</h2>
                </div>
                {agency.lat !== null && agency.lng !== null && (
                  <a
                    className="btn small workspace-secondary agency-qr-map"
                    href={`https://www.openstreetmap.org/?mlat=${agency.lat}&mlon=${agency.lng}#map=15/${agency.lat}/${agency.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View office location <CategorySvg name="arrow" />
                  </a>
                )}
              </div>

              <div className="panel agency-details-card">
                <div className="agency-details-copy">
                  {agency.logo_url && (
                    <Image
                      className="agency-public-logo"
                      src={agency.logo_url}
                      alt={`${agency.name} logo`}
                      width={96}
                      height={96}
                      unoptimized
                    />
                  )}
                  {agency.phone && (
                    <p>
                      <strong>Phone</strong>
                      <a href={`tel:${agency.phone}`}>{agency.phone}</a>
                    </p>
                  )}
                  {agency.whatsapp && (
                    <p>
                      <strong>WhatsApp</strong>
                      <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noreferrer">{agency.whatsapp}</a>
                    </p>
                  )}
                  {agency.address && (
                    <p>
                      <strong>Office</strong>
                      <span>{agency.address}</span>
                    </p>
                  )}
                  {agency.working_hours && (
                    <p>
                      <strong>Working Hours</strong>
                      <span>{agency.working_hours}</span>
                    </p>
                  )}
                  {agency.website && (
                    <p>
                      <strong>Website</strong>
                      <a href={agency.website} target="_blank" rel="noreferrer">{agency.website}</a>
                    </p>
                  )}
                  {agency.rera_agent_number && (
                    <p>
                      <strong>RERA Number</strong>
                      <span>
                        {agency.rera_agent_number}
                        {agency.rera_verified ? " (Verified)" : ""}
                      </span>
                    </p>
                  )}
                </div>

                {agency.lat !== null && agency.lng !== null && (
                  <iframe
                    className="agency-dashboard-map"
                    title={`${agency.name} office location`}
                    loading="lazy"
                    src={`https://www.openstreetmap.org/export/embed.html?bbox=${agency.lng - 0.015},${agency.lat - 0.015},${agency.lng + 0.015},${agency.lat + 0.015}&layer=mapnik&marker=${agency.lat},${agency.lng}`}
                  />
                )}
              </div>
            </section>
          </MotionReveal>

          {/* SECTION 7: CLOSING ENQUIRY BAND */}
          <MotionReveal>
            <section className="nb-cta-band" id="enquiry" aria-labelledby="enquiry-heading">
              <div className="nb-cta-copy">
                <p className="kicker">CUSTOMER ENQUIRY</p>
                <h2 id="enquiry-heading">
                  Tell us what you <em>need.</em>
                </h2>
                <p>
                  Share your preferred locality, budget, or property type and {agency.name} will follow up directly with matching options.
                </p>
                <div className="nb-cta-buttons">
                  {agency.phone && (
                    <a href={`tel:${agency.phone}`} className="nb-cta-btn-light">
                      Call {agency.phone} <CategorySvg name="arrow" />
                    </a>
                  )}
                  {whatsappDigits && (
                    <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noreferrer" className="nb-cta-btn-outline">
                      Chat on WhatsApp
                    </a>
                  )}
                  {!agency.phone && !whatsappDigits && (
                    <a href="#agency-listings-title" className="nb-cta-btn-light">
                      Browse Properties <CategorySvg name="arrow" />
                    </a>
                  )}
                </div>
                {agency.address && (
                  <p className="muted" style={{ fontSize: 12, color: "var(--nb-band-muted)" }}>
                    Office: {agency.address}
                  </p>
                )}
              </div>

              {query.sent === "1" ? (
                <div className="nb-cta-form" style={{ alignContent: "center" }}>
                  <p className="agency-qr-success nb-cta-form-full" role="status">
                    Your enquiry was sent to {agency.name}. The agency can now follow up with you.
                  </p>
                </div>
              ) : (
                <form action={submitAgencyQrEnquiry} className="nb-cta-form">
                  {query.message && (
                    <p className="agency-qr-error nb-cta-form-full" role="alert">
                      {query.message}
                    </p>
                  )}
                  <input type="hidden" name="agency_id" value={agency.id} />
                  <label className="agency-qr-honeypot" aria-hidden="true">
                    Leave this blank
                    <input name="website" tabIndex={-1} autoComplete="off" />
                  </label>
                  <label>
                    Your name
                    <input name="name" autoComplete="name" maxLength={100} placeholder="Full name" required />
                  </label>
                  <label>
                    Mobile number
                    <input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} placeholder="+91 98..." required />
                  </label>
                  <label>
                    Email (optional)
                    <input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@domain.com" />
                  </label>
                  <label>
                    Looking to
                    <select name="intent" defaultValue="buy">
                      <option value="buy">Buy</option>
                      <option value="sell">Sell</option>
                      <option value="rent">Rent</option>
                      <option value="lease">Lease</option>
                    </select>
                  </label>
                  <label className="nb-cta-form-full">
                    Your requirements
                    <textarea
                      name="requirements"
                      minLength={10}
                      maxLength={2000}
                      rows={4}
                      placeholder="Property type, preferred area, budget, or any other details"
                      required
                    />
                  </label>
                  <button className="nb-cta-btn-light" type="submit">
                    Send enquiry <CategorySvg name="arrow" />
                  </button>
                  <small className="nb-cta-form-full" style={{ color: "var(--nb-band-muted)", fontSize: 11 }}>
                    Your details are shared with {agency.name} so they can respond to you.
                  </small>
                </form>
              )}
            </section>
          </MotionReveal>

          {qrEditsEnabled && (
            <section className="nb-section" style={{ paddingTop: 0 }}>
              <AgencyQrUpdateForm agencyId={agency.id} />
            </section>
          )}
        </main>
      ) : (
        <main id="main-content" tabIndex={-1} className="nb-shell">
          <section className="agency-qr-unavailable">
            <p className="kicker">QR LINK UNAVAILABLE</p>
            <h1>This agency page isn&apos;t available.</h1>
            <p>Ask the agency for an up-to-date QR code or return to the property catalogue.</p>
            <Link href="/properties" className="btn">Browse properties</Link>
          </section>
        </main>
      )}

      <SiteFooter agencyName={agency?.name} />
    </div>
  );
}
