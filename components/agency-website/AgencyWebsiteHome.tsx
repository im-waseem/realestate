import Image from "next/image";
import Link from "next/link";
import type { PublicAgencyProfile } from "@/lib/public-agency";
import type { AgencyWebsiteConfig, WebsiteTemplateId } from "@/lib/agency-website/types";
import type {
  PublicAgencyPropertiesResult,
  PublicAgencyServiceCategory,
  PublicAgencyTeamMember,
} from "@/lib/agency-website/data";
import type { PublicProperty } from "@/lib/supabase/database.types";
import { AgencyWebsiteChrome } from "./AgencyWebsiteChrome";
import {
  formatIntentBadge,
  formatPublicPrice,
  formatWhatsAppHref,
  getHeroStats,
  getPrimaryPropertyImage,
  parseServiceAreas,
} from "./helpers";
import styles from "./AgencyWebsite.module.css";

interface AgencyWebsiteHomeProps {
  agency: PublicAgencyProfile;
  config: AgencyWebsiteConfig;
  listings: PublicAgencyPropertiesResult;
  team: PublicAgencyTeamMember[];
  services: PublicAgencyServiceCategory[];
  previewTemplateId?: WebsiteTemplateId | null;
  isStaffViewer?: boolean;
}

function PropertyCard({
  property,
  slug,
  previewTemplateId,
  wideMedia = false,
}: {
  property: PublicProperty;
  slug: string;
  previewTemplateId?: WebsiteTemplateId | null;
  wideMedia?: boolean;
}) {
  const href = `/${encodeURIComponent(slug)}/property/${encodeURIComponent(property.id)}`;
  const imageSrc = getPrimaryPropertyImage(property);
  const place = [property.locality, property.city].filter(Boolean).join(", ");
  const hasBhk = property.beds > 0;

  return (
    <Link href={href} className={styles.propCard}>
      <div className={`${styles.propMedia} ${wideMedia ? styles.propMediaWide : ""}`}>
        <Image
          src={imageSrc}
          alt={`${property.title}${place ? ` in ${place}` : ""}`}
          fill
          sizes="(max-width: 680px) 100vw, (max-width: 1080px) 50vw, 420px"
          unoptimized
        />
        <div className={styles.propBadgeRow}>
          <span className={`${styles.propBadge} ${styles.propBadgeAccent}`}>
            {formatIntentBadge(property.intent)}
          </span>
          {previewTemplateId === "urban-realty" && property.furnishing && (
            <span className={styles.propBadge}>
              {property.furnishing.replaceAll("_", " ")}
            </span>
          )}
        </div>
      </div>

      <div className={styles.propBody}>
        <div className={styles.propMetaTop}>
          <span className={styles.propType}>{property.type}</span>
          <span className={styles.propPrice}>{formatPublicPrice(property.price, property.intent)}</span>
        </div>
        <h3 className={styles.propTitle}>{property.title}</h3>
        {place && <p className={styles.propLoc}>{place}</p>}
        <div className={styles.propSpecs}>
          {hasBhk && <span>{property.beds} Beds</span>}
          {property.baths > 0 && <span>{property.baths} Baths</span>}
          {property.area > 0 && <span>{property.area.toLocaleString("en-IN")} sq ft</span>}
          {property.car_parking > 0 && <span>{property.car_parking} Parking</span>}
        </div>
      </div>
    </Link>
  );
}

function SearchWidget({
  slug,
  categories,
  previewTemplateId,
}: {
  slug: string;
  categories: Array<{ type: string; count: number }>;
  previewTemplateId?: WebsiteTemplateId | null;
}) {
  return (
    <form
      action={`/${encodeURIComponent(slug)}/properties`}
      method="GET"
      className={styles.searchBarCard}
    >
      {previewTemplateId && (
        <input type="hidden" name="previewTemplate" value={previewTemplateId} />
      )}
      <div className={styles.searchGrid}>
        <div className={styles.searchField}>
          <label htmlFor="aw-q">Location or Keyword</label>
          <input
            id="aw-q"
            name="q"
            type="text"
            placeholder="Search locality, BHK, project…"
          />
        </div>

        <div className={styles.searchField}>
          <label htmlFor="aw-intent">Looking To</label>
          <select id="aw-intent" name="intent" defaultValue="">
            <option value="">All (Buy / Rent)</option>
            <option value="sale">Buy</option>
            <option value="rent">Rent</option>
            <option value="lease">Commercial Lease</option>
          </select>
        </div>

        <div className={styles.searchField}>
          <label htmlFor="aw-type">Property Type</label>
          <select id="aw-type" name="type" defaultValue="">
            <option value="">All Types</option>
            {categories.map((cat) => (
              <option key={cat.type} value={cat.type}>
                {cat.type} ({cat.count})
              </option>
            ))}
          </select>
        </div>

        <div className={styles.searchField}>
          <label htmlFor="aw-beds">Bedrooms</label>
          <select id="aw-beds" name="beds" defaultValue="">
            <option value="">Any BHK</option>
            <option value="1">1+ BHK</option>
            <option value="2">2+ BHK</option>
            <option value="3">3+ BHK</option>
            <option value="4">4+ BHK</option>
          </select>
        </div>

        <button type="submit" className={styles.primaryBtn}>
          Search
        </button>
      </div>
    </form>
  );
}

export function AgencyWebsiteHome({
  agency,
  config,
  listings,
  team,
  services,
  previewTemplateId,
  isStaffViewer = false,
}: AgencyWebsiteHomeProps) {
  const activeTemplateId = previewTemplateId || config.templateId;
  const slug = agency.public_catalog_slug;
  const basePath = `/${encodeURIComponent(slug)}`;
  const previewSuffix = previewTemplateId ? `?previewTemplate=${previewTemplateId}` : "";

  const heroImage = config.heroImageUrl || "/images/architecture.jpg";
  const heroHeadline = config.heroHeadline || agency.name;
  const heroDescription =
    config.heroDescription ||
    agency.description ||
    `Explore curated residential and commercial properties with ${agency.name}.`;
  const ctaText = config.ctaText || "Explore Properties";

  const stats = getHeroStats(
    listings.saleCount,
    listings.rentCount,
    listings.leaseCount,
    listings.total,
    agency.city,
  );

  // Respect explicit featuredPropertyIds chosen in Studio if any match published listings
  const selectedFeatured =
    config.featuredPropertyIds.length > 0
      ? listings.allPublished.filter((p) => config.featuredPropertyIds.includes(p.id))
      : listings.featuredItems;

  const featuredList = (selectedFeatured.length > 0 ? selectedFeatured : listings.items).slice(
    0,
    activeTemplateId === "urban-realty" ? 3 : activeTemplateId === "estate-luxe" || activeTemplateId === "signature-estates" ? 4 : 6,
  );

  const latestList = listings.allPublished.slice(
    0,
    activeTemplateId === "property-finder" ? 8 : 6,
  );

  const areas = parseServiceAreas(agency.service_areas);
  const whatsappHref = formatWhatsAppHref(
    config.customWhatsApp || agency.whatsapp || config.customPhone || agency.phone,
    `Hi ${agency.name}, I would like to enquire about your properties on NammaBhoomi.`,
  );

  return (
    <AgencyWebsiteChrome
      agency={agency}
      config={config}
      activePage="home"
      previewTemplateId={previewTemplateId}
      isStaffViewer={isStaffViewer}
    >
      {/* SECTION 1: HERO (8 DISTINCT ARCHITECTURES) */}
      {config.sections.hero && (
        <>
          {(activeTemplateId === "estate-luxe" || activeTemplateId === "signature-estates") && (
            <section className={styles.heroFullBleed}>
              <Image
                src={heroImage}
                alt={`${agency.name} architectural showcase`}
                fill
                priority
                className={styles.heroBgImg}
                unoptimized
              />
              <div className={styles.heroScrimDark} />
              <div className={`${styles.container} ${styles.heroFullBleedGrid}`}>
                <div>
                  <p className={styles.eyebrow}>
                    {agency.rera_verified ? "RERA Verified Brokerage · " : ""}
                    {agency.city ? `${agency.city}${agency.state ? `, ${agency.state}` : ""}` : agency.name}
                  </p>
                  <h1 className={styles.heroTitleLg}>{heroHeadline}</h1>
                  <p className={styles.heroDescLight}>{heroDescription}</p>
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                    <Link href={`${basePath}/properties${previewSuffix}`} className={styles.primaryBtn}>
                      {ctaText}
                    </Link>
                    <Link
                      href={`${basePath}/contact${previewSuffix}`}
                      className={styles.secondaryBtn}
                      style={{ color: "#ffffff", borderColor: "rgba(255,255,255,0.35)" }}
                    >
                      Private Consultation
                    </Link>
                  </div>
                </div>

                <div className={styles.heroStatPanelGlass}>
                  {stats.map((st) => (
                    <div key={st.label} style={{ borderBottom: "1px solid rgba(255,255,255,0.12)", paddingBottom: 10 }}>
                      <strong style={{ display: "block", fontSize: 22, color: "var(--aw-accent)" }}>
                        {st.value}
                      </strong>
                      <span style={{ fontSize: 12.5, opacity: 0.78 }}>{st.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {(activeTemplateId === "modern-living" ||
            activeTemplateId === "green-habitat" ||
            activeTemplateId === "professional-agency") && (
            <section className={styles.heroSplitSection}>
              <div className={`${styles.container} ${styles.heroSplitGrid}`}>
                <div>
                  <p className={styles.eyebrow}>
                    {agency.name}
                    {agency.city ? ` · ${agency.city}` : ""}
                  </p>
                  <h1 className={styles.heroTitleDark}>{heroHeadline}</h1>
                  <p className={styles.heroDescMuted}>{heroDescription}</p>
                  <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                    <Link href={`${basePath}/properties${previewSuffix}`} className={styles.primaryBtn}>
                      {ctaText}
                    </Link>
                    {whatsappHref ? (
                      <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                        WhatsApp Advisor
                      </a>
                    ) : (
                      <Link href={`${basePath}/contact${previewSuffix}`} className={styles.secondaryBtn}>
                        Contact Agency
                      </Link>
                    )}
                  </div>

                  <div className={styles.heroStatsRow}>
                    {stats.map((st) => (
                      <div key={st.label} className={styles.heroStatItem}>
                        <strong>{st.value}</strong>
                        <span>{st.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div
                  className={`${styles.heroSplitMedia} ${
                    activeTemplateId === "green-habitat" ? styles.heroSplitMediaArched : ""
                  }`}
                >
                  <Image
                    src={heroImage}
                    alt={`${agency.name} featured architecture`}
                    fill
                    priority
                    sizes="(max-width: 920px) 100vw, 560px"
                    unoptimized
                  />
                </div>
              </div>
            </section>
          )}

          {activeTemplateId === "urban-realty" && (
            <section className={styles.heroUrbanWrap}>
              <div className={styles.container}>
                <div className={styles.heroUrbanCard}>
                  <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 22 }}>
                    <div>
                      <p className={styles.eyebrow}>
                        {agency.city || "Urban Real Estate"} · Live Inventory ({listings.total})
                      </p>
                      <h1 className={styles.heroTitleDark} style={{ fontSize: "clamp(34px, 4.3vw, 54px)" }}>
                        {heroHeadline}
                      </h1>
                      <p className={styles.heroDescMuted}>{heroDescription}</p>
                    </div>
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                      <Link href={`${basePath}/properties${previewSuffix}`} className={styles.primaryBtn}>
                        {ctaText} →
                      </Link>
                      <Link href={`${basePath}/properties?intent=rent${previewTemplateId ? `&previewTemplate=${previewTemplateId}` : ""}`} className={styles.secondaryBtn}>
                        Explore Rentals
                      </Link>
                    </div>
                  </div>

                  <div className={styles.heroSplitMedia}>
                    <Image
                      src={heroImage}
                      alt={`${agency.name} urban properties`}
                      fill
                      priority
                      sizes="(max-width: 920px) 100vw, 540px"
                      unoptimized
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {activeTemplateId === "minimal-homes" && (
            <section className={styles.heroGalleryWrap}>
              <div className={styles.container}>
                <p className={styles.eyebrow} style={{ justifyContent: "center" }}>
                  {agency.name} {agency.city ? `— ${agency.city}` : ""}
                </p>
                <h1
                  className={styles.heroTitleDark}
                  style={{ maxWidth: "18ch", margin: "0 auto 14px", fontSize: "clamp(34px, 4.4vw, 56px)" }}
                >
                  {heroHeadline}
                </h1>
                <p className={styles.heroDescMuted} style={{ margin: "0 auto 24px", textAlign: "center" }}>
                  {heroDescription}
                </p>
                <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
                  <Link href={`${basePath}/properties${previewSuffix}`} className={styles.primaryBtn}>
                    {ctaText}
                  </Link>
                  <Link href={`${basePath}/about${previewSuffix}`} className={styles.secondaryBtn}>
                    About {agency.name}
                  </Link>
                </div>
                <div className={styles.heroGalleryFrame} style={{ position: "relative" }}>
                  <Image
                    src={heroImage}
                    alt={`${agency.name} gallery highlight`}
                    fill
                    sizes="(max-width: 1060px) 100vw, 1060px"
                    unoptimized
                  />
                </div>
              </div>
            </section>
          )}

          {activeTemplateId === "property-finder" && (
            <section className={styles.heroPortalWrap}>
              <div className={styles.container}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 20, flexWrap: "wrap", marginBottom: 22 }}>
                  <div>
                    <p className={styles.eyebrow} style={{ color: "var(--aw-accent)" }}>
                      {agency.name} Property Portal · {listings.total} Published Listings
                    </p>
                    <h1 className={styles.heroTitleLg} style={{ fontSize: "clamp(28px, 3.4vw, 42px)", marginBottom: 8 }}>
                      {heroHeadline}
                    </h1>
                    <p style={{ margin: 0, color: "rgba(255,255,255,0.82)", maxWidth: "60ch" }}>
                      {heroDescription}
                    </p>
                  </div>
                  <Link href={`${basePath}/contact${previewSuffix}`} className={styles.primaryBtn}>
                    {ctaText}
                  </Link>
                </div>
                {config.sections.search && (
                  <SearchWidget
                    slug={slug}
                    categories={listings.categories}
                    previewTemplateId={previewTemplateId}
                  />
                )}
              </div>
            </section>
          )}
        </>
      )}

      {/* SECTION 2: SEARCH BAR (for all non-portal templates when enabled) */}
      {config.sections.search && activeTemplateId !== "property-finder" && (
        <section className={styles.searchSection} aria-label="Search agency properties">
          <div className={styles.container}>
            <SearchWidget
              slug={slug}
              categories={listings.categories}
              previewTemplateId={previewTemplateId}
            />
          </div>
        </section>
      )}

      {/* SECTION 3: FEATURED PORTFOLIO */}
      {config.sections.featured && featuredList.length > 0 && (
        <section className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>Curated Selection</p>
                <h2 className={styles.sectionTitle}>Featured Properties</h2>
                <p className={styles.sectionLead}>
                  Handpicked opportunities from {agency.name} currently open for viewings and direct enquiries.
                </p>
              </div>
              <Link href={`${basePath}/properties${previewSuffix}`} className={styles.secondaryBtn}>
                View All ({listings.total})
              </Link>
            </div>

            {activeTemplateId === "urban-realty" && featuredList.length >= 3 ? (
              <div className={styles.propBento}>
                <PropertyCard
                  property={featuredList[0]}
                  slug={slug}
                  previewTemplateId={previewTemplateId}
                  wideMedia
                />
                <div className={styles.propBentoSide}>
                  {featuredList.slice(1, 3).map((item) => (
                    <PropertyCard
                      key={item.id}
                      property={item}
                      slug={slug}
                      previewTemplateId={previewTemplateId}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div
                className={
                  activeTemplateId === "estate-luxe" || activeTemplateId === "signature-estates"
                    ? styles.propGrid2
                    : activeTemplateId === "property-finder"
                      ? styles.propGrid4
                      : styles.propGrid3
                }
              >
                {featuredList.map((item) => (
                  <PropertyCard
                    key={item.id}
                    property={item}
                    slug={slug}
                    previewTemplateId={previewTemplateId}
                    wideMedia={activeTemplateId === "signature-estates"}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 4: CATEGORIES */}
      {config.sections.categories && listings.categories.length > 0 && (
        <section className={styles.sectionAlt}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>Browse By Category</p>
                <h2 className={styles.sectionTitle}>Property Categories</h2>
              </div>
            </div>
            <div className={styles.catGrid}>
              {listings.categories.map((cat) => (
                <Link
                  key={cat.type}
                  href={`${basePath}/properties?type=${encodeURIComponent(cat.type)}${previewTemplateId ? `&previewTemplate=${previewTemplateId}` : ""}`}
                  className={styles.catCard}
                >
                  <strong style={{ fontSize: 16 }}>{cat.type}</strong>
                  <span className={styles.catCount}>{cat.count}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 5: LATEST PROPERTIES */}
      {config.sections.latest && (
        <section className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>Live Inventory</p>
                <h2 className={styles.sectionTitle}>Latest Published Listings</h2>
              </div>
              <Link href={`${basePath}/properties${previewSuffix}`} className={styles.primaryBtn}>
                Browse Full Catalogue
              </Link>
            </div>

            {latestList.length === 0 ? (
              <div className={styles.emptyBox}>
                <h3 style={{ marginTop: 0 }}>New Listings Coming Soon</h3>
                <p style={{ color: "var(--aw-muted)", maxWidth: "46ch", margin: "8px auto 18px" }}>
                  {agency.name} does not have active published listings online right now. Reach out directly with your requirements.
                </p>
                <Link href={`${basePath}/contact${previewSuffix}`} className={styles.primaryBtn}>
                  Share Your Requirement
                </Link>
              </div>
            ) : (
              <div className={activeTemplateId === "property-finder" ? styles.propGrid4 : styles.propGrid3}>
                {latestList.map((item) => (
                  <PropertyCard
                    key={item.id}
                    property={item}
                    slug={slug}
                    previewTemplateId={previewTemplateId}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 6: ABOUT AGENCY */}
      {config.sections.about && (
        <section className={styles.sectionAlt}>
          <div className={`${styles.container} ${styles.twoCol}`}>
            <div>
              <p className={styles.eyebrow}>About The Agency</p>
              <h2 className={styles.sectionTitle}>{agency.name}</h2>
              <p style={{ color: "var(--aw-muted)", fontSize: 15.5, lineHeight: 1.72, margin: "16px 0 22px" }}>
                {agency.description ||
                  `${agency.name} assists homebuyers, families, and investors with transparent property advisory${agency.city ? ` across ${agency.city}` : ""}.`}
              </p>
              <Link href={`${basePath}/about${previewSuffix}`} className={styles.secondaryBtn}>
                Read Full Profile →
              </Link>
            </div>

            <div className={styles.serviceCard}>
              <h3 style={{ marginTop: 0, fontSize: 18 }}>Office &amp; Market Coverage</h3>
              {areas.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, color: "var(--aw-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    Service Areas
                  </div>
                  <div className={styles.areaPills}>
                    {areas.map((area) => (
                      <span key={area} className={styles.areaPill}>
                        {area}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {agency.working_hours && (
                <p style={{ margin: "18px 0 0", fontSize: 14, color: "var(--aw-muted)" }}>
                  <strong style={{ color: "var(--aw-text)" }}>Hours:</strong> {agency.working_hours}
                </p>
              )}
              {agency.rera_verified && (
                <p style={{ margin: "10px 0 0", fontSize: 13.5, color: "var(--aw-accent)", fontWeight: 700 }}>
                  RERA Verified Agency{agency.rera_agent_number ? ` · ${agency.rera_agent_number}` : ""}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 7: SERVICES (only if agency has active services configured) */}
      {config.sections.services && services.length > 0 && (
        <section className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>Advisory &amp; Support</p>
                <h2 className={styles.sectionTitle}>Agency Services &amp; Network</h2>
              </div>
            </div>
            <div className={styles.serviceGrid}>
              {services.map((svc) => (
                <div key={svc.trade} className={styles.serviceCard}>
                  <strong style={{ display: "block", fontSize: 17 }}>{svc.trade}</strong>
                  <span style={{ fontSize: 13, color: "var(--aw-muted)" }}>
                    {svc.count} vetted {svc.count === 1 ? "partner" : "partners"}
                    {svc.areas.length > 0 ? ` · ${svc.areas.join(", ")}` : ""}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 8: TEAM MEMBERS (only if agency has active public team) */}
      {config.sections.team && team.length > 0 && (
        <section className={styles.sectionAlt}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>Our Advisors</p>
                <h2 className={styles.sectionTitle}>Meet The Team</h2>
              </div>
              <Link href={`${basePath}/about${previewSuffix}#team`} className={styles.secondaryBtn}>
                Team Directory
              </Link>
            </div>
            <div className={styles.teamGrid}>
              {team.slice(0, 6).map((member) => {
                const init = member.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0] || "")
                  .join("")
                  .toUpperCase();
                return (
                  <div key={member.id} className={styles.teamCard}>
                    <div className={styles.teamAvatar}>{init || "AG"}</div>
                    <div>
                      <strong style={{ display: "block", fontSize: 15.5 }}>{member.name}</strong>
                      <span style={{ fontSize: 13, color: "var(--aw-muted)" }}>{member.roleLabel}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 9: CONTACT CTA */}
      {config.sections.contact && (
        <section className={styles.section}>
          <div className={styles.container}>
            <div className={styles.ctaBand}>
              <div>
                <p className={styles.eyebrow}>Direct Consultation</p>
                <h2 className={styles.sectionTitle}>Planning a Property Visit?</h2>
                <p className={styles.sectionLead}>
                  Speak directly with {agency.name} to schedule a site tour, shortlist options, or request pricing sheets.
                </p>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <Link href={`${basePath}/contact${previewSuffix}`} className={styles.primaryBtn}>
                  Send Enquiry
                </Link>
                {whatsappHref && (
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                    Chat on WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </AgencyWebsiteChrome>
  );
}
