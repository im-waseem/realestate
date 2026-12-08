import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import Image from "next/image";
import { submitAgencyQrEnquiry } from "@/app/actions";
import { AgencyQrUpdateForm } from "@/components/agency-qr-update-form";
import { AgencyCatalogResults } from "@/components/agency-catalog-results";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandMark } from "@/components/brand-mark";
import { UiIcon } from "@/components/ui-icon";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PublicProperty } from "@/lib/supabase/database.types";
import { agencySlug } from "@/lib/agency-slug";
import { publicAgencyByIdOrSlug } from "@/lib/public-agency";

export const dynamic = "force-dynamic";
const publicPropertyTypes = ["Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Plot", "Farm house", "Office", "Shop", "Showroom", "Warehouse"];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const agency = await publicAgencyByIdOrSlug(id);
  const title = agency ? `${agency.name} | Property listings` : "Agency property listings";
  const description = agency ? `Browse current properties from ${agency.name}, view listing details, and contact the agency directly.` : "Browse local properties and contact a Namma Boomi agency.";
  return {
    title,
    description,
    ...(agency
      ? {
          alternates: { canonical: `/${agency.public_catalog_slug || agencySlug(agency.name)}` },
          robots: { index: true, follow: true },
          openGraph: { title, description, url: `/${agency.public_catalog_slug || agencySlug(agency.name)}`, type: "website", ...(agency.logo_url ? { images: [{ url: agency.logo_url, alt: `${agency.name} logo`, width: 512, height: 512 }] } : {}) },
          twitter: { card: agency.logo_url ? "summary" : "summary", title, description, ...(agency.logo_url ? { images: [agency.logo_url] } : {}) },
        }
      : { robots: { index: false, follow: false } }),
  };
}

export default async function AgencyQrPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sent?: string; message?: string; page?: string; q?: string; intent?: string; type?: string; min?: string; max?: string; beds?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const page = Math.max(1, Math.min(1000, Number.parseInt(query.page || "1", 10) || 1));
  const searchText = (query.q || "").trim().slice(0, 100);
  const intent = query.intent === "sale" || query.intent === "rent" || query.intent === "lease" ? query.intent : "";
  const propertyType = publicPropertyTypes.includes(query.type || "") ? query.type! : "";
  const numberFilter = (value: string | undefined, fallback: number) => value && Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;
  const minimumPrice = numberFilter(query.min, 0);
  const maximumPrice = Math.max(minimumPrice, numberFilter(query.max, 1_000_000_000_000));
  const minimumBeds = Math.min(50, Math.floor(numberFilter(query.beds, 0)));
  const supabase = await createSupabaseServerClient();
  const agency = await publicAgencyByIdOrSlug(id);
  const publicSlug = agency ? agency.public_catalog_slug || agencySlug(agency.name) : id;
  const fontFamily = agency?.card_font === "elegant" ? "Georgia,serif" : agency?.card_font === "classic" ? "'Trebuchet MS',sans-serif" : "Arial,sans-serif";
  const agencyThemeStyle = { "--agency-brand": agency?.card_color || "#173b30", "--agency-accent": agency?.card_accent || "#b8d9bd", "--agency-font": fontFamily, fontFamily } as CSSProperties;
  let listings: PublicProperty[] = [];
  let listingCount = 0;
  let saleCount = 0;
  let rentCount = 0;
  let leaseCount = 0;
  let catalogLoadFailed = false;
  if (agency) {
    const baseArgs = { target_agency_id: agency.id, page_number: 1, search_text: searchText, property_type: propertyType, minimum_price: minimumPrice, maximum_price: maximumPrice, minimum_beds: minimumBeds };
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
  let qrEditsEnabled = false;
  if (agency) {
    try {
      const admin = createSupabaseAdminClient();
      const { data: settings, error: settingsError } = await admin.from("agency_qr_edit_settings").select("enabled").eq("agency_id", agency.id).maybeSingle();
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

  return (
    <main className="agency-qr-page">
      <header className="agency-qr-header"><Link href="/" className="agency-qr-brand"><BrandMark size={30} /><span>NAMMA BOOMI</span></Link><div style={{ display: "flex", alignItems: "center", gap: 12 }}><span>Agency portfolio</span><ThemeToggle compact /></div></header>
      {agency ? (
        <div className="agency-qr-content" style={agencyThemeStyle}>
          <section className="agency-qr-intro">
            <p className="kicker">YOUR LOCAL PROPERTY COLLECTION</p>
            <h1>Let’s find the right <em>place.</em></h1>
            <p>Browse {agency.name}&apos;s current listings, compare the details, and contact the agency directly when you find a fit.</p>
          </section>
          <section className="agency-qr-listings" aria-labelledby="agency-listings-title">
            <div className="agency-qr-listings-heading"><div><p className="kicker">{agency.name.toUpperCase()} LISTINGS</p><h2 id="agency-listings-title">Properties</h2></div><span>{listingCount} customer-visible {listingCount === 1 ? "property" : "properties"}</span></div>
            <nav className="agency-catalog-intents" aria-label="Filter listings by intent">
              <Link className={!intent ? "active" : ""} href={catalogHref({ intent: "", page: "" })}>All ({saleCount + rentCount + leaseCount})</Link>
              <Link className={intent === "sale" ? "active" : ""} href={catalogHref({ intent: "sale", page: "" })}>For Sale ({saleCount})</Link>
              <Link className={intent === "rent" ? "active" : ""} href={catalogHref({ intent: "rent", page: "" })}>For Rent ({rentCount})</Link>
              <Link className={intent === "lease" ? "active" : ""} href={catalogHref({ intent: "lease", page: "" })}>For Lease ({leaseCount})</Link>
            </nav>
            <form className="agency-catalog-filters" action={`/${encodeURIComponent(publicSlug)}`}>
              <label className="agency-catalog-search"><span aria-hidden="true"><UiIcon name="search" size={16} /></span><input type="search" name="q" defaultValue={searchText} maxLength={100} placeholder="Search properties by title or location..." /></label>
              <details className="agency-catalog-filter-menu"><summary><UiIcon name="filter" size={15} /> Filters</summary><div className="agency-catalog-filter-fields">
                <label>Property type<select name="type" defaultValue={propertyType}><option value="">All types</option>{publicPropertyTypes.map(type => <option key={type}>{type}</option>)}</select></label>
                <label>Minimum price<input type="number" name="min" min="0" defaultValue={query.min || ""} placeholder="No minimum" /></label>
                <label>Maximum price<input type="number" name="max" min="0" defaultValue={query.max || ""} placeholder="No maximum" /></label>
                <label>Bedrooms<select name="beds" defaultValue={String(minimumBeds)}><option value="0">Any</option>{[1,2,3,4,5].map(value => <option key={value}>{value}</option>)}</select></label>
                <button className="btn small" type="submit">Apply filters</button>
                <Link href={`/${encodeURIComponent(publicSlug)}#agency-listings-title`}>Clear</Link>
              </div></details>
              <input type="hidden" name="intent" value={intent} />
              <button className="agency-catalog-search-submit" type="submit" aria-label="Search listings">Search</button>
            </form>
            <nav className="agency-catalog-types" aria-label="Filter listings by type">
              {["", "Apartment", "Villa", "Plot", "Office", "Shop"].map(type => <Link key={type || "all"} className={propertyType === type ? "active" : ""} href={catalogHref({ type, page: "" })}>{type || "All"}</Link>)}
            </nav>
            <p className="agency-catalog-results-count">Showing {listingCount ? (page - 1) * 12 + 1 : 0}–{Math.min(page * 12, listingCount)} of {listingCount} customer-visible listings</p>
            <AgencyCatalogResults properties={listings} agencySlug={publicSlug} theme={{ color: agency.card_color || "#173b30", accent: agency.card_accent || "#b8d9bd", font: agency.card_font || "modern" }} emptyMessage={catalogLoadFailed ? "The property catalog could not load. Please contact the agency or try again later." : "Try clearing filters, or check back when the agency publishes more customer-visible listings."} />
            {pageCount > 1 && <nav className="agency-qr-pagination" aria-label="Listing pages">{page > 1 && <Link href={catalogHref({ page: String(page - 1) })}>← Previous</Link>}<span>Page {page} of {pageCount}</span>{page < pageCount && <Link href={catalogHref({ page: String(page + 1) })}>Next →</Link>}</nav>}
          </section>          <section className="panel agency-qr-details">
            <p className="kicker">AGENCY DETAILS</p>
            {agency.logo_url && <Image className="agency-public-logo" src={agency.logo_url} alt={`${agency.name} logo`} width={96} height={96} unoptimized />}
            <h2>{agency.name}</h2>
            {agency.phone && <p><strong>Phone</strong><a href={`tel:${agency.phone}`}>{agency.phone}</a></p>}
            {agency.whatsapp && <p><strong>WhatsApp</strong><a href={`https://wa.me/${agency.whatsapp.replace(/\D/g, "")}`}>{agency.whatsapp}</a></p>}
            {agency.address && <p><strong>Office</strong><span>{agency.address}</span></p>}
            {agency.lat !== null && agency.lng !== null && <a className="agency-qr-map" href={`https://www.openstreetmap.org/?mlat=${agency.lat}&mlon=${agency.lng}#map=15/${agency.lat}/${agency.lng}`} target="_blank" rel="noreferrer">View office location</a>}
          </section>
          <section className="panel agency-qr-form-card" id="enquiry">
            <p className="kicker">CUSTOMER ENQUIRY</p>
            <h2>Tell us what you need</h2>
            {query.sent === "1" ? <p className="agency-qr-success" role="status">Your enquiry was sent to {agency.name}. The agency can now follow up with you.</p> : (
              <>
                {query.message && <p className="agency-qr-error" role="alert">{query.message}</p>}
                <form action={submitAgencyQrEnquiry} className="agency-qr-form">
                  <input type="hidden" name="agency_id" value={agency.id} />
                  <label className="agency-qr-honeypot" aria-hidden="true">Leave this blank<input name="website" tabIndex={-1} autoComplete="off" /></label>
                  <label>Your name<input name="name" autoComplete="name" maxLength={100} required /></label>
                  <label>Mobile number<input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} required /></label>
                  <label>Email (optional)<input name="email" type="email" autoComplete="email" maxLength={254} /></label>
                  <label>Looking to<select name="intent" defaultValue="buy"><option value="buy">Buy</option><option value="sell">Sell</option><option value="rent">Rent</option><option value="lease">Lease</option></select></label>
                  <label className="agency-qr-requirements">Your requirements<textarea name="requirements" minLength={10} maxLength={2000} rows={4} placeholder="Property type, preferred area, budget, or any other details" required /></label>
                  <button className="btn" type="submit">Send enquiry</button>
                  <small>Your details are shared with this agency so they can respond to you.</small>
                </form>
              </>
            )}
          </section>
          {qrEditsEnabled && <AgencyQrUpdateForm agencyId={agency.id} />}
        </div>
      ) : (
        <section className="agency-qr-unavailable"><p className="kicker">QR LINK UNAVAILABLE</p><h1>This agency page isn’t available.</h1><p>Ask the agency for an up-to-date QR code or return to the property catalogue.</p><Link href="/properties">Browse properties</Link></section>
      )}
      <SiteFooter agencyName={agency?.name} />
    </main>
  );
}
