import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { AgencyNearbyPlaces } from "@/components/agency-nearby-places";
import { PropertyLocationMap } from "@/components/property-location-map";
import { AgencyPropertyGallery } from "@/components/agency-property-gallery";
import { ThemeToggle } from "@/components/theme-toggle";
import styles from "@/components/agency-property-detail.module.css";
import { submitAgencyPropertyEnquiry } from "@/app/agency/enquiry-actions";
import { agencySlug } from "@/lib/agency-slug";
import { propertyImages } from "@/lib/property-images";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PublicAgencyPropertyDetail, PublicProperty } from "@/lib/supabase/database.types";
import { agencyCanonicalPath, propertyCanonicalPath } from "@/lib/seo/canonical";
import { getLocalitySlugForCity } from "@/lib/seo/localities";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildPropertySchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";

export const dynamic = "force-dynamic";

type SearchParams = { sent?: string; message?: string };

function intentLabel(intent: string): string {
  if (intent === "rent") return "Rent";
  if (intent === "lease") return "Lease";
  return "Sale";
}

function intentCategoryPath(intent: string): string {
  if (intent === "rent") return "/properties/rent";
  if (intent === "lease") return "/properties/lease";
  return "/properties/buy";
}

function buildPropertySeoCopy(
  property: PublicAgencyPropertyDetail,
  agencyName: string,
): { title: string; description: string } {
  const bhkPrefix = property.beds > 0 ? `${property.beds} BHK ` : "";
  const place = [property.locality, property.city].filter(Boolean).join(", ");
  const action = intentLabel(property.intent);
  const title = place
    ? `${bhkPrefix}${property.type} for ${action} in ${place}`
    : `${property.title} — ${property.type} for ${action}`;
  const areaNote = property.area > 0 ? ` (${property.area.toLocaleString("en-IN")} sq ft)` : "";
  const description = `Explore this ${bhkPrefix}${property.type.toLowerCase()} for ${action.toLowerCase()}${place ? ` in ${place}` : ""}${areaNote}. View property details and photos, and contact ${agencyName} directly.`;
  return { title, description };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; propertyId: string }>;
}): Promise<Metadata> {
  const { slug, propertyId } = await params;
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency) return { title: "Property listing", robots: { index: false, follow: false } };
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("realty_public_agency_property_details", {
    target_agency_id: agency.id,
    target_property_id: propertyId,
  });
  const property = (data?.[0] || null) as PublicAgencyPropertyDetail | null;
  if (!property) {
    return { title: "Property listing unavailable", robots: { index: false, follow: false } };
  }

  const images = propertyImages(property.images);
  const { title, description } = buildPropertySeoCopy(property, agency.name);
  const canonical = propertyCanonicalPath(agency, property.id);
  const place = [property.locality, property.city].filter(Boolean).join(", ");

  return buildPageMetadata({
    title,
    description,
    path: canonical,
    ogImage: images[0] || agency.logo_url || undefined,
    ogImageAlt: `${property.title}${place ? ` in ${place}` : ""}`,
    index: true,
    follow: true,
  });
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

function formatChoice(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function DetailIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    beds: "M3 18v-7h18v7M5 11V7h6v4M13 11V6h6v5M2 18h20v3H2z",
    area: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8",
    floor: "M4 21V5l8-3 8 3v16M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M10 21v-4h4v4",
    bath: "M3 12h18M5 12l1 7h12l1-7M7 12V7a3 3 0 0 1 6 0M3 20v1M21 20v1",
    balcony: "M4 19h16M6 19V8h12v11M9 8V5h6v3M9 12v3M15 12v3",
    parking: "M5 19V5h8a5 5 0 0 1 0 10H5M5 10h8",
    facing: "M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M21 12l-3-3m3 3-3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3",
    age: "M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
    road: "M6 3 3 21M18 3l3 18M12 4v3m0 4v3m0 4v3",
    pin: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zM12 10h.01",
    transit: "M3 17h18l-2-8H5zM7 17v3m10-3v3M7 12h.01M17 12h.01M8 6h8",
    amenity: "M12 3v18M3 12h18M6 6l12 12M18 6 6 18",
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name] || paths.amenity} />
    </svg>
  );
}

export default async function AgencyPropertyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; propertyId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ slug, propertyId }, query] = await Promise.all([params, searchParams]);
  const agency = await publicAgencyByIdOrSlug(slug);
  if (!agency) notFound();
  const supabase = await createSupabaseServerClient();
  const [detailResult, relatedResult] = await Promise.all([
    supabase.rpc("realty_public_agency_property_details", {
      target_agency_id: agency.id,
      target_property_id: propertyId,
    }),
    supabase.rpc("realty_public_agency_properties", {
      target_agency_id: agency.id,
      page_number: 1,
    }),
  ]);
  if (detailResult.error) {
    throw new Error("Unable to load this property. Apply sql/migrations/20261225_public_agency_property_detail.sql.");
  }
  const property = (detailResult.data?.[0] || null) as PublicAgencyPropertyDetail | null;
  if (!property) notFound();

  const similarListings = ((relatedResult.data || []) as PublicProperty[])
    .filter((item) => item.id !== property.id)
    .slice(0, 3);

  const images = propertyImages(property.images);
  const savedPlaces = Array.isArray(property.nearby_places) ? property.nearby_places : [];
  const nearbyPlaces = savedPlaces.slice(0, 10);
  const publicSlug = agency.public_catalog_slug || agencySlug(agency.name);
  const agencyPath = agencyCanonicalPath(agency);
  const listingPath = propertyCanonicalPath(agency, property.id);
  const localitySlug = getLocalitySlugForCity(property.city);
  const categoryHref = intentCategoryPath(property.intent);

  const amenities = property.amenities.split(/[,\n]/).map((item) => item.trim()).filter(Boolean);
  const detailFont = agency.card_font === "elegant" ? "Georgia,serif" : agency.card_font === "classic" ? "'Trebuchet MS',sans-serif" : "Arial,sans-serif";
  const detailTheme = {
    "--detail-brand": agency.card_color || "#173b30",
    "--detail-accent": agency.card_accent || "#7da889",
    fontFamily: detailFont,
  } as CSSProperties;

  const facts: { label: string; value: string; icon: string }[] = [
    { label: "Configuration", value: property.beds ? `${property.beds} BHK` : property.type, icon: "beds" },
    { label: "Area", value: `${property.area.toLocaleString("en-IN")} sq ft`, icon: "area" },
    ...(property.carpet_area ? [{ label: "Carpet area", value: `${property.carpet_area.toLocaleString("en-IN")} sq ft`, icon: "area" }] : []),
    ...(property.super_built_up_area ? [{ label: "Super built-up", value: `${property.super_built_up_area.toLocaleString("en-IN")} sq ft`, icon: "area" }] : []),
    ...(property.floor_number !== null
      ? [{
          label: "Floor",
          value: `${property.floor_number === 0 ? "Ground" : `${property.floor_number}${property.floor_number === 1 ? "st" : property.floor_number === 2 ? "nd" : property.floor_number === 3 ? "rd" : "th"} Floor`}${property.total_floors ? ` of ${property.total_floors}` : ""}`,
          icon: "floor",
        }]
      : []),
    { label: "Bathrooms", value: String(property.baths), icon: "bath" },
    { label: "Balconies", value: String(property.balconies), icon: "balcony" },
    { label: "Furnishing", value: formatChoice(property.furnishing || "Not specified"), icon: "amenity" },
    { label: "Parking", value: property.car_parking ? `${property.car_parking} car space${property.car_parking === 1 ? "" : "s"}` : "Not specified", icon: "parking" },
    ...(property.facing ? [{ label: "Facing", value: property.facing, icon: "facing" }] : []),
    ...(property.transaction_type ? [{ label: "Transaction", value: formatChoice(property.transaction_type), icon: "transit" }] : []),
    ...(property.possession_status ? [{ label: "Possession", value: formatChoice(property.possession_status), icon: "age" }] : []),
    ...(property.age_years !== null ? [{ label: "Age", value: property.age_years === 0 ? "New" : `${property.age_years} year${property.age_years === 1 ? "" : "s"}`, icon: "age" }] : []),
    ...(property.road_width_ft ? [{ label: "Road width", value: `${property.road_width_ft} ft`, icon: "road" }] : []),
  ];

  const jsonLd = wrapJsonLdGraph([
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: agency.name, path: agencyPath },
      { name: property.title, path: listingPath },
    ]),
    buildPropertySchema({ property, agency, images }),
  ]);

  return (
    <main className={styles.page} style={detailTheme}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <header className={styles.topbar}>
        <Link href={`${agencyPath}#agency-listings-title`} className={styles.back}>
          ← <span>Back to listings</span>
        </Link>
        <div className={styles.topbarRight}>
          <Link className={styles.brand} href={agencyPath}>
            {agency.logo_url ? <Image src={agency.logo_url} alt="" width={28} height={28} unoptimized /> : null}
            {agency.card_title || agency.name}
          </Link>
          <ThemeToggle compact />
        </div>
      </header>
      <div className={styles.layout}>
        <AgencyPropertyGallery
          title={property.title}
          images={images}
          propertyType={property.type}
          locality={property.locality}
          city={property.city}
        />
        <section className={styles.summary}>
          <nav aria-label="Breadcrumb" className={styles.crumb} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href={agencyPath}>{agency.name}</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{property.title}</span>
          </nav>
          <div className={styles.summaryTop}>
            <span className={styles.badge}>
              {property.type} · For {property.intent}
            </span>
            <span className={styles.propertyRef}>Property ID: {property.id}</span>
          </div>
          <h1>{property.title}</h1>
          <p className={styles.placeLine}>
            <DetailIcon name="pin" />
            {property.locality}, {property.city}
            {property.postal_code ? ` · ${property.postal_code}` : ""}
          </p>
          <div className={styles.highlights}>
            {property.beds > 0 && (
              <span className={styles.highlight}>
                <DetailIcon name="beds" />
                {property.beds} BHK
              </span>
            )}
            <span className={styles.highlight}>
              <DetailIcon name="area" />
              {property.area.toLocaleString("en-IN")} sqft
            </span>
            {property.floor_number !== null && (
              <span className={styles.highlight}>
                <DetailIcon name="floor" />
                {property.floor_number === 0
                  ? "Ground"
                  : `${property.floor_number}${property.floor_number === 1 ? "st" : property.floor_number === 2 ? "nd" : property.floor_number === 3 ? "rd" : "th"} Floor`}
                {property.total_floors ? ` of ${property.total_floors}` : ""}
              </span>
            )}
          </div>
          <div className={styles.priceBar}>
            <div className={styles.priceBlock}>
              <span className={styles.priceLabel}>Total price</span>
              <span className={styles.price}>
                {money(property.price)}
                {property.intent === "rent" && <small> / month</small>}
                {property.negotiable && <small className={styles.negotiable}>✓ Negotiable</small>}
              </span>
            </div>
          </div>
        </section>

        <div className={styles.sectionGrid}>
          <div className={styles.contentColumn}>
            <section className={styles.panel}>
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.eyebrow}>THE HOME</p>
                  <h2>About this property</h2>
                </div>
              </div>
              <p className={styles.copy}>{property.description || "Contact the agency for more details about this property."}</p>
            </section>
            <section className={styles.panel}>
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.eyebrow}>AT A GLANCE</p>
                  <h2>Property details</h2>
                </div>
              </div>
              <div className={styles.facts}>
                {facts.map((fact) => (
                  <div className={styles.fact} key={fact.label}>
                    <span className={styles.factIcon}>
                      <DetailIcon name={fact.icon} />
                    </span>
                    <span>
                      <small>{fact.label}</small>
                      <strong>{fact.value}</strong>
                    </span>
                  </div>
                ))}
              </div>
              {property.intent === "rent" && (property.security_deposit > 0 || property.maintenance_fee > 0 || property.available_from) && (
                <div className={styles.facts}>
                  {property.security_deposit > 0 && (
                    <div className={styles.fact}>
                      <span>
                        <small>Security deposit</small>
                        <strong>{money(property.security_deposit)}</strong>
                      </span>
                    </div>
                  )}
                  {property.maintenance_fee > 0 && (
                    <div className={styles.fact}>
                      <span>
                        <small>Monthly maintenance</small>
                        <strong>{money(property.maintenance_fee)}</strong>
                      </span>
                    </div>
                  )}
                  {property.available_from && (
                    <div className={styles.fact}>
                      <span>
                        <small>Available from</small>
                        <strong>{property.available_from}</strong>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
            {amenities.length > 0 && (
              <section className={styles.panel}>
                <div className={styles.sectionHeading}>
                  <div>
                    <p className={styles.eyebrow}>COMFORT &amp; CONVENIENCE</p>
                    <h2>Amenities</h2>
                  </div>
                </div>
                <ul className={styles.amenities}>
                  {amenities.map((amenity, index) => (
                    <li key={`${amenity}-${index}`}>
                      <span className={styles.amenityIcon}>
                        <DetailIcon name="amenity" />
                      </span>
                      {amenity}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className={styles.panel}>
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.eyebrow}>WHERE IT IS</p>
                  <h2>Explore the area</h2>
                </div>
              </div>
              <p className={styles.copy}>
                {[property.locality, property.city, property.postal_code].filter(Boolean).join(", ")} · Map pin marks the approximate neighbourhood.
              </p>
              <PropertyLocationMap lat={property.map_lat} lng={property.map_lng} title={`${property.title} approximate neighbourhood`} />
              <a
                className={styles.mapLink}
                href={`https://www.openstreetmap.org/?mlat=${property.map_lat}&mlon=${property.map_lng}#map=16/${property.map_lat}/${property.map_lng}`}
                target="_blank"
                rel="noreferrer"
              >
                Open this area in OpenStreetMap ↗
              </a>
            </section>
            <AgencyNearbyPlaces
              places={nearbyPlaces}
              locality={property.locality}
              city={property.city}
              postalCode={property.postal_code}
              lat={property.map_lat}
              lng={property.map_lng}
            />

            <section className={styles.panel} aria-label="Explore related listings and guides">
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.eyebrow}>EXPLORE MORE</p>
                  <h2>Related catalogues &amp; guides</h2>
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
                <Link href={agencyPath} className="btn small workspace-secondary">
                  All {agency.name} listings
                </Link>
                <Link href={categoryHref} className="btn small workspace-secondary">
                  Properties for {intentLabel(property.intent)}
                </Link>
                {localitySlug && (
                  <Link href={`/properties/${localitySlug}`} className="btn small workspace-secondary">
                    More in {property.city}
                  </Link>
                )}
                <Link href="/guide" className="btn small workspace-secondary">
                  Karnataka Property Guide
                </Link>
              </div>
              {similarListings.length > 0 && (
                <ul style={{ margin: "16px 0 0", paddingLeft: 18, display: "grid", gap: 8, fontSize: 13.5 }}>
                  {similarListings.map((item) => (
                    <li key={item.id}>
                      <Link href={`/${encodeURIComponent(publicSlug)}/property/${encodeURIComponent(item.id)}`} style={{ textDecoration: "underline" }}>
                        {item.title} — {item.locality}, {item.city} ({money(item.price)})
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <aside className={`${styles.panel} ${styles.enquiry}`} id="enquiry">
            <p className={styles.eyebrow}>CONTACT THE AGENCY</p>
            <h2>Interested in this property?</h2>
            <p className={styles.copy}>Ask {agency.name} a question or arrange a visit. The enquiry will be linked to this listing.</p>
            {query.sent === "1" ? (
              <p className={styles.feedback} role="status">
                Your enquiry has been sent to {agency.name}.
              </p>
            ) : query.message ? (
              <p className={`${styles.feedback} ${styles.feedbackError}`} role="alert">
                {query.message}
              </p>
            ) : null}
            <div className={styles.agencyMeta}>
              {agency.phone && (
                <span>
                  Phone: <a href={`tel:${agency.phone}`}>{agency.phone}</a>
                </span>
              )}
              {agency.whatsapp && (
                <span>
                  WhatsApp: <a href={`https://wa.me/${agency.whatsapp.replace(/\D/g, "")}`}>{agency.whatsapp}</a>
                </span>
              )}
            </div>
            {!query.sent && (
              <form action={submitAgencyPropertyEnquiry} className={styles.enquiryForm}>
                <input type="hidden" name="property_id" value={property.id} />
                <input type="hidden" name="agency_slug" value={publicSlug} />
                <label className={styles.honeypot} aria-hidden="true">
                  Leave blank
                  <input name="website" tabIndex={-1} autoComplete="off" />
                </label>
                <label>
                  Your name
                  <input name="name" autoComplete="name" minLength={2} maxLength={100} required />
                </label>
                <label>
                  Mobile number
                  <input name="phone" type="tel" autoComplete="tel" minLength={7} maxLength={25} required />
                </label>
                <label>
                  Email
                  <input name="email" type="email" autoComplete="email" maxLength={254} required />
                </label>
                <label>
                  Your message
                  <textarea
                    name="message"
                    minLength={10}
                    maxLength={2000}
                    placeholder={`I'm interested in ${property.title}. Please share more details.`}
                    required
                  />
                </label>
                <button type="submit">Send property enquiry →</button>
                <small className={styles.enquiryNote}>
                  Your details are shared with {agency.name} so they can respond to your request.{" "}
                  <Link href="/privacy-policy" style={{ textDecoration: "underline" }}>
                    Privacy Policy
                  </Link>{" "}
                  ·{" "}
                  <Link href={`/safety?listing=${encodeURIComponent(property.id)}&agency=${encodeURIComponent(agency.name)}#report`} style={{ textDecoration: "underline" }}>
                    Report listing
                  </Link>
                </small>
              </form>
            )}
          </aside>
        </div>
      </div>
      <div className={styles.mobileEnquiryCta}>
        <strong>
          {money(property.price)}
          {property.intent === "rent" ? "/mo" : ""}
        </strong>
        <a href="#enquiry" className="btn small">
          Enquire now →
        </a>
      </div>
      <footer className={styles.footer}>
        Powered by <Link href="/">NammaBhoomi</Link> · {agency.name}
      </footer>
    </main>
  );
}
