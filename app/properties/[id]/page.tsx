import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { PlatformHeader, Money, Notice } from "@/components/platform";
import { PublicDiscoveryView } from "@/components/public-discovery-page";
import { SiteFooter } from "@/components/site-footer";
import { DEMO_MODE } from "@/lib/demo/config";
import { createDemoSeed } from "@/lib/demo/seed";
import { publicProperties, propertyImages } from "@/lib/public-properties";
import { requireAgencyUser } from "@/lib/auth";
import { hasActiveListingFilters, propertyCanonicalPath } from "@/lib/seo/canonical";
import { getLocalityBySlug } from "@/lib/seo/localities";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  getPublicAgenciesForLocality,
  getPublicPropertyRouteInfo,
  searchPublicProperties,
} from "@/lib/seo/public-catalog";
import type { PublicProperty } from "@/lib/supabase/database.types";
import { SubmitButton } from "@/components/dashboard/submit-button";
import { submitPublicEnquiry } from "../enquiry-actions";
import styles from "@/components/property-market.module.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}): Promise<Metadata> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const locality = getLocalityBySlug(id);
  if (locality) {
    return buildPageMetadata({
      title: locality.title,
      description: locality.description,
      path: `/properties/${locality.slug}`,
      index: !hasActiveListingFilters(query),
      follow: true,
    });
  }
  const publicRoute = await getPublicPropertyRouteInfo(id);
  if (publicRoute) {
    return buildPageMetadata({
      title: "Property listing",
      description: `View this property listed by ${publicRoute.agency_name} on NammaBhoomi.`,
      path: propertyCanonicalPath({ name: publicRoute.agency_name, public_catalog_slug: publicRoute.agency_slug }, publicRoute.id),
      index: false,
      follow: true,
    });
  }
  return { title: "Agency property", robots: { index: false, follow: false } };
}

export default async function PropertyOrLocalityDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);

  // 1. Karnataka Locality Discovery pages (/properties/bengaluru, /properties/kolar, etc.)
  const locality = getLocalityBySlug(id);
  if (locality) {
    const num = (value: string | undefined, fallback: number) =>
      value?.trim() && Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : fallback;
    const page = Math.min(1000, Math.max(1, Math.floor(num(query.page, 1))));
    const sort: "newest" | "price-low" | "price-high" =
      query.sort === "price-low" || query.sort === "price-high" ? query.sort : "newest";
    const intent = query.intent === "sale" || query.intent === "rent" || query.intent === "lease" ? query.intent : "";
    const [result, localAgencies] = await Promise.all([
      searchPublicProperties({
        page,
        searchText: query.q?.trim().slice(0, 100) || "",
        intent,
        propertyType: query.type?.trim().slice(0, 60) || "",
        cityTerms: locality.cityQueryTerms,
        minPrice: num(query.min, 0),
        maxPrice: num(query.max, 1e12),
        minBeds: Math.min(50, Math.floor(num(query.beds, 0))),
        sort,
      }),
      getPublicAgenciesForLocality(locality.cityQueryTerms),
    ]);

    return (
      <PublicDiscoveryView
        basePath={`/properties/${locality.slug}`}
        eyebrow={`LOCAL PROPERTY DISCOVERY · ${locality.name.toUpperCase()}, KARNATAKA`}
        heading={`Properties in ${locality.name},`}
        headingAccent="Karnataka."
        intro={locality.intro}
        pageTitleForSchema={`${locality.title} | NammaBhoomi`}
        pageDescriptionForSchema={locality.description}
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Properties", path: "/properties" },
          { name: locality.name, path: `/properties/${locality.slug}` },
        ]}
        locality={locality}
        localAgencies={localAgencies}
        properties={result.items}
        total={result.total}
        page={page}
        sort={sort}
        query={query}
      />
    );
  }

  // 2. Canonical redirect for public customer-visible listings to /<slug>/property/<id>
  const publicRoute = await getPublicPropertyRouteInfo(id);
  if (publicRoute) {
    permanentRedirect(
      propertyCanonicalPath(
        { name: publicRoute.agency_name, public_catalog_slug: publicRoute.agency_slug },
        publicRoute.id,
      ),
    );
  }

  // 3. Authenticated internal agency fallback for private / draft properties
  let property: PublicProperty | undefined;
  if (DEMO_MODE) {
    const demo = createDemoSeed();
    const found = demo.properties.find((item) => item.id === id);
    if (found) {
      property = {
        id: found.id,
        agency_name: demo.agency.name,
        title: found.title,
        description: found.description,
        price: found.price,
        type: found.type,
        intent: found.intent.toLowerCase(),
        beds: found.beds,
        baths: found.baths,
        area: found.sqft,
        locality: found.locality,
        city: found.city,
        amenities: "Lift, security, power backup",
        images: JSON.stringify([found.image]),
        furnishing: "semi_furnished",
        floor_number: 0,
        total_floors: null,
        car_parking: 1,
        two_wheeler_parking: 1,
        age_years: null,
        map_lat: 12.9716,
        map_lng: 77.5946,
        total_count: 1,
      };
    }
  } else {
    await requireAgencyUser(`/properties/${id}`);
    property = (await publicProperties({ target_id: id }))[0];
  }
  if (!property) notFound();
  const images = propertyImages(property.images);

  return (
    <>
      <PlatformHeader />
      <main className={`${styles.market} ${styles.detailWrap}`}>
        <Link className={styles.backLink} href="/properties">← Back to properties</Link>

        <header className={styles.detailHero}>
          <p className="kicker">{property.type} · FOR {property.intent.toUpperCase()}</p>
          <h1>{property.title}</h1>
          <p className={styles.detailHeroSubtitle}>{property.locality}, {property.city} · Listed by {property.agency_name}</p>
          <div className={styles.detailHeroPills}>
            <span className={styles.detailHeroPill}><Money value={property.price} />{property.intent === "rent" ? " / month" : ""}</span>
            {property.beds > 0 && <span className={styles.detailHeroPill}>{property.beds} {property.beds === 1 ? "Bedroom" : "Bedrooms"}</span>}
            {property.baths > 0 && <span className={styles.detailHeroPill}>{property.baths} {property.baths === 1 ? "Bathroom" : "Bathrooms"}</span>}
            <span className={styles.detailHeroPill}>{property.area.toLocaleString("en-IN")} sq ft</span>
          </div>
        </header>

        {images.length > 0 && (
          <div className={`${styles.gallery} ${images.length === 1 ? styles.gallerySingle : ""}`} aria-label="Property photos">
            {images.map((image, index) => (
              <div key={image}>
                <Image
                  src={image}
                  alt={`${property.title} — ${property.type} in ${property.locality}, ${property.city}, photo ${index + 1}`}
                  fill
                  sizes="(max-width:760px) 95vw, 80vw"
                  priority={index === 0}
                  unoptimized={image.startsWith("https://")}
                />
              </div>
            ))}
          </div>
        )}

        <div className={styles.detailGrid}>
          <div className={styles.detailPanel}>
            <p className={styles.price} style={{ fontSize: 28 }}>
              <Money value={property.price} />{property.intent === "rent" ? " / month" : ""}
            </p>
            <h2>Space for your next chapter</h2>
            <dl>
              {[
                ["Bedrooms", property.beds],
                ["Bathrooms", property.baths],
                ["Area", `${property.area.toLocaleString("en-IN")} sq ft`],
                ["Furnishing", property.furnishing.replaceAll("_", " ")],
                ["Car parking", property.car_parking],
                ["Two-wheeler parking", property.two_wheeler_parking],
                ["Floor", property.floor_number === 0 ? "Ground" : property.floor_number],
                ["Property age", property.age_years === null ? "Not specified" : `${property.age_years} years`],
              ].map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>

            <h2>About this property</h2>
            <p>{property.description}</p>

            <h2>Amenities</h2>
            <p>{property.amenities || "Ask the agency for details."}</p>

            <h2>Explore the neighbourhood</h2>
            <p>This map shows an approximate area. Request the exact address and a visit from the agency.</p>
            <iframe
              className={styles.map}
              title="Approximate property neighbourhood"
              loading="lazy"
              referrerPolicy="no-referrer"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${property.map_lng - 0.02},${property.map_lat - 0.02},${property.map_lng + 0.02},${property.map_lat + 0.02}&layer=mapnik&marker=${property.map_lat},${property.map_lng}`}
            />
          </div>

          <aside id="enquire" className={`${styles.panel} ${styles.enquiry}`}>
            <p className="kicker">LET’S MAKE THE NEXT MOVE</p>
            <h2>Arrange a visit</h2>
            <p>Your enquiry goes to {property.agency_name}. Your contact details are shared with their authorised team.</p>
            <Notice message={query.sent === "1" ? "Enquiry sent. The agency can now contact you to discuss this property." : query.message} />
            <form action={submitPublicEnquiry}>
              <input type="hidden" name="property_id" value={property.id} />
              <label>Your name<input name="name" minLength={2} maxLength={100} autoComplete="name" required /></label>
              <label>Phone<input name="phone" type="tel" minLength={7} maxLength={25} autoComplete="tel" required /></label>
              <label>Email<input name="email" type="email" maxLength={254} autoComplete="email" required /></label>
              <label>How can the agency help?<textarea name="message" minLength={10} maxLength={2000} placeholder="Tell us your requirements and preferred time for a visit." required /></label>
              <label className={styles.honeypot} aria-hidden="true">Leave this blank<input name="website" tabIndex={-1} autoComplete="off" /></label>
              <SubmitButton pendingLabel="Sending enquiry…">Send enquiry →</SubmitButton>
            </form>
            <p className="muted" style={{ fontSize: 12, marginTop: 14 }}>
              By enquiring you acknowledge our <Link href="/privacy-policy" style={{ textDecoration: "underline" }}>Privacy Policy</Link>. Spot inaccurate details or advance-payment demands?{" "}
              <Link href={`/safety?listing=${encodeURIComponent(property.id)}#report`} style={{ textDecoration: "underline", fontWeight: 600 }}>Report this listing</Link>.
            </p>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
