import Image from "next/image";
import Link from "next/link";
import { submitAgencyQrEnquiry } from "@/app/actions";
import { PropertyLocationMap } from "@/components/property-location-map";
import type { PublicAgencyProfile } from "@/lib/public-agency";
import type { AgencyWebsiteConfig, WebsiteTemplateId } from "@/lib/agency-website/types";
import type {
  PublicAgencyPropertiesResult,
  PublicAgencyServiceCategory,
  PublicAgencyTeamMember,
} from "@/lib/agency-website/data";
import { AgencyWebsiteChrome } from "./AgencyWebsiteChrome";
import {
  formatIntentBadge,
  formatPublicPrice,
  formatWhatsAppHref,
  getPrimaryPropertyImage,
  parseServiceAreas,
  sanitizeExternalUrl,
} from "./helpers";
import styles from "./AgencyWebsite.module.css";

interface PropertiesPageViewProps {
  agency: PublicAgencyProfile;
  config: AgencyWebsiteConfig;
  result: PublicAgencyPropertiesResult;
  filters: {
    q?: string;
    intent?: string;
    type?: string;
    minPrice?: string;
    maxPrice?: string;
    beds?: string;
    sort?: string;
  };
  previewTemplateId?: WebsiteTemplateId | null;
  isStaffViewer?: boolean;
}

export function AgencyPropertiesView({
  agency,
  config,
  result,
  filters,
  previewTemplateId,
  isStaffViewer = false,
}: PropertiesPageViewProps) {
  const slug = agency.public_catalog_slug;
  const basePath = `/${encodeURIComponent(slug)}`;
  const activeTemplateId = previewTemplateId || config.templateId;
  const previewSuffix = previewTemplateId ? `?previewTemplate=${previewTemplateId}` : "";

  const hasFilters = Boolean(
    filters.q ||
      filters.intent ||
      filters.type ||
      filters.minPrice ||
      filters.maxPrice ||
      filters.beds,
  );

  return (
    <AgencyWebsiteChrome
      agency={agency}
      config={config}
      activePage="properties"
      previewTemplateId={previewTemplateId}
      isStaffViewer={isStaffViewer}
    >
      <section className={styles.section} style={{ paddingBottom: 24 }}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.eyebrow}>{agency.name} Catalogue</p>
              <h1 className={styles.sectionTitle}>Published Properties ({result.total})</h1>
              <p className={styles.sectionLead}>
                Filter active sale, rental, and lease properties published directly by {agency.name}.
              </p>
            </div>
            {hasFilters && (
              <Link href={`${basePath}/properties${previewSuffix}`} className={styles.secondaryBtn}>
                Reset Filters
              </Link>
            )}
          </div>

          <form action={`${basePath}/properties`} method="GET" className={styles.searchBarCard}>
            {previewTemplateId && (
              <input type="hidden" name="previewTemplate" value={previewTemplateId} />
            )}
            <div className={styles.searchGrid}>
              <div className={styles.searchField}>
                <label htmlFor="prop-q">Locality or Title</label>
                <input
                  id="prop-q"
                  name="q"
                  type="text"
                  defaultValue={filters.q || ""}
                  placeholder="Whitefield, villa, 3 BHK…"
                />
              </div>

              <div className={styles.searchField}>
                <label htmlFor="prop-intent">Category</label>
                <select id="prop-intent" name="intent" defaultValue={filters.intent || ""}>
                  <option value="">All ({result.allPublished.length})</option>
                  <option value="sale">Buy ({result.saleCount})</option>
                  <option value="rent">Rent ({result.rentCount})</option>
                  <option value="lease">Lease ({result.leaseCount})</option>
                </select>
              </div>

              <div className={styles.searchField}>
                <label htmlFor="prop-type">Property Type</label>
                <select id="prop-type" name="type" defaultValue={filters.type || ""}>
                  <option value="">All Types</option>
                  {result.categories.map((c) => (
                    <option key={c.type} value={c.type}>
                      {c.type} ({c.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.searchField}>
                <label htmlFor="prop-beds">Bedrooms</label>
                <select id="prop-beds" name="beds" defaultValue={filters.beds || ""}>
                  <option value="">Any BHK</option>
                  <option value="1">1+ BHK</option>
                  <option value="2">2+ BHK</option>
                  <option value="3">3+ BHK</option>
                  <option value="4">4+ BHK</option>
                </select>
              </div>

              <button type="submit" className={styles.primaryBtn}>
                Apply
              </button>
            </div>

            <div className={styles.searchGrid} style={{ marginTop: 12 }}>
              <div className={styles.searchField}>
                <label htmlFor="prop-min">Min Budget (₹)</label>
                <input
                  id="prop-min"
                  name="minPrice"
                  type="number"
                  min={0}
                  step={50000}
                  defaultValue={filters.minPrice || ""}
                  placeholder="e.g. 5000000"
                />
              </div>
              <div className={styles.searchField}>
                <label htmlFor="prop-max">Max Budget (₹)</label>
                <input
                  id="prop-max"
                  name="maxPrice"
                  type="number"
                  min={0}
                  step={50000}
                  defaultValue={filters.maxPrice || ""}
                  placeholder="e.g. 20000000"
                />
              </div>
              <div className={styles.searchField}>
                <label htmlFor="prop-sort">Sort Order</label>
                <select id="prop-sort" name="sort" defaultValue={filters.sort || "newest"}>
                  <option value="newest">Newest First</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                </select>
              </div>
            </div>
          </form>
        </div>
      </section>

      <section className={styles.section} style={{ paddingTop: 12 }}>
        <div className={styles.container}>
          {result.items.length === 0 ? (
            <div className={styles.emptyBox}>
              <h2 style={{ marginTop: 0 }}>No Matching Properties Found</h2>
              <p style={{ color: "var(--aw-muted)", maxWidth: "46ch", margin: "8px auto 18px" }}>
                Try clearing one of your filters or send your requirement directly to {agency.name}.
              </p>
              <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
                <Link href={`${basePath}/properties${previewSuffix}`} className={styles.secondaryBtn}>
                  Show All Published Listings
                </Link>
                <Link href={`${basePath}/contact${previewSuffix}`} className={styles.primaryBtn}>
                  Ask {agency.name}
                </Link>
              </div>
            </div>
          ) : (
            <div className={activeTemplateId === "property-finder" ? styles.propGrid4 : styles.propGrid3}>
              {result.items.map((property) => {
                const place = [property.locality, property.city].filter(Boolean).join(", ");
                return (
                  <Link
                    key={property.id}
                    href={`${basePath}/property/${encodeURIComponent(property.id)}`}
                    className={styles.propCard}
                  >
                    <div className={styles.propMedia}>
                      <Image
                        src={getPrimaryPropertyImage(property)}
                        alt={`${property.title}${place ? ` in ${place}` : ""}`}
                        fill
                        sizes="(max-width: 680px) 100vw, (max-width: 1080px) 50vw, 390px"
                        unoptimized
                      />
                      <div className={styles.propBadgeRow}>
                        <span className={`${styles.propBadge} ${styles.propBadgeAccent}`}>
                          {formatIntentBadge(property.intent)}
                        </span>
                      </div>
                    </div>
                    <div className={styles.propBody}>
                      <div className={styles.propMetaTop}>
                        <span className={styles.propType}>{property.type}</span>
                        <span className={styles.propPrice}>{formatPublicPrice(property.price, property.intent)}</span>
                      </div>
                      <h2 className={styles.propTitle}>{property.title}</h2>
                      {place && <p className={styles.propLoc}>{place}</p>}
                      <div className={styles.propSpecs}>
                        {property.beds > 0 && <span>{property.beds} Beds</span>}
                        {property.baths > 0 && <span>{property.baths} Baths</span>}
                        {property.area > 0 && <span>{property.area.toLocaleString("en-IN")} sq ft</span>}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </AgencyWebsiteChrome>
  );
}

interface AboutPageViewProps {
  agency: PublicAgencyProfile;
  config: AgencyWebsiteConfig;
  team: PublicAgencyTeamMember[];
  services: PublicAgencyServiceCategory[];
  publishedCount: number;
  previewTemplateId?: WebsiteTemplateId | null;
  isStaffViewer?: boolean;
}

export function AgencyAboutView({
  agency,
  config,
  team,
  services,
  publishedCount,
  previewTemplateId,
  isStaffViewer = false,
}: AboutPageViewProps) {
  const slug = agency.public_catalog_slug;
  const basePath = `/${encodeURIComponent(slug)}`;
  const previewSuffix = previewTemplateId ? `?previewTemplate=${previewTemplateId}` : "";
  const areas = parseServiceAreas(agency.service_areas);
  const websiteHref = sanitizeExternalUrl(agency.website);

  return (
    <AgencyWebsiteChrome
      agency={agency}
      config={config}
      activePage="about"
      previewTemplateId={previewTemplateId}
      isStaffViewer={isStaffViewer}
    >
      <section className={styles.section}>
        <div className={`${styles.container} ${styles.twoCol}`}>
          <div>
            <p className={styles.eyebrow}>Agency Profile</p>
            <h1 className={styles.sectionTitle} style={{ fontSize: "clamp(30px, 3.6vw, 46px)" }}>
              About {agency.name}
            </h1>
            <p style={{ color: "var(--aw-muted)", fontSize: 16, lineHeight: 1.75, margin: "18px 0 24px" }}>
              {agency.description ||
                `${agency.name} helps clients buy, rent, and invest with verified inventory guidance${agency.city ? ` in ${agency.city}` : ""}.`}
            </p>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Link href={`${basePath}/properties${previewSuffix}`} className={styles.primaryBtn}>
                Explore {publishedCount} Properties
              </Link>
              <Link href={`${basePath}/contact${previewSuffix}`} className={styles.secondaryBtn}>
                Contact Our Office
              </Link>
            </div>
          </div>

          <div className={styles.serviceCard} style={{ display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>Agency Credentials</h2>
            <div>
              <strong style={{ display: "block", fontSize: 13, color: "var(--aw-muted)" }}>Location</strong>
              <span>{[agency.address, agency.city, agency.state, agency.postal_code].filter(Boolean).join(", ") || "Available upon enquiry"}</span>
            </div>
            {agency.working_hours && (
              <div>
                <strong style={{ display: "block", fontSize: 13, color: "var(--aw-muted)" }}>Working Hours</strong>
                <span>{agency.working_hours}</span>
              </div>
            )}
            {websiteHref && (
              <div>
                <strong style={{ display: "block", fontSize: 13, color: "var(--aw-muted)" }}>Website</strong>
                <a href={websiteHref} target="_blank" rel="noopener noreferrer" style={{ color: "var(--aw-accent)" }}>
                  {agency.website} ↗
                </a>
              </div>
            )}
            {agency.rera_verified && (
              <div>
                <strong style={{ display: "block", fontSize: 13, color: "var(--aw-muted)" }}>Verification</strong>
                <span style={{ color: "var(--aw-accent)", fontWeight: 700 }}>
                  RERA Verified{agency.rera_agent_number ? ` · ${agency.rera_agent_number}` : ""}
                </span>
              </div>
            )}
            {areas.length > 0 && (
              <div>
                <strong style={{ display: "block", fontSize: 13, color: "var(--aw-muted)" }}>Primary Service Areas</strong>
                <div className={styles.areaPills}>
                  {areas.map((area) => (
                    <span key={area} className={styles.areaPill}>
                      {area}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {team.length > 0 && (
        <section id="team" className={styles.sectionAlt}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>Team Directory</p>
                <h2 className={styles.sectionTitle}>Our Real Estate Specialists</h2>
              </div>
            </div>
            <div className={styles.teamGrid}>
              {team.map((member) => {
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
                      <strong style={{ display: "block", fontSize: 16 }}>{member.name}</strong>
                      <span style={{ fontSize: 13, color: "var(--aw-muted)" }}>{member.roleLabel}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {services.length > 0 && (
        <section className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHead}>
              <div>
                <p className={styles.eyebrow}>Support Ecosystem</p>
                <h2 className={styles.sectionTitle}>Connected Property Services</h2>
              </div>
            </div>
            <div className={styles.serviceGrid}>
              {services.map((svc) => (
                <div key={svc.trade} className={styles.serviceCard}>
                  <strong style={{ fontSize: 17 }}>{svc.trade}</strong>
                  <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "var(--aw-muted)" }}>
                    {svc.count} vetted {svc.count === 1 ? "provider" : "providers"}
                    {svc.areas.length > 0 ? ` covering ${svc.areas.join(", ")}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </AgencyWebsiteChrome>
  );
}

interface ContactPageViewProps {
  agency: PublicAgencyProfile;
  config: AgencyWebsiteConfig;
  query: { sent?: string; message?: string };
  previewTemplateId?: WebsiteTemplateId | null;
  isStaffViewer?: boolean;
}

export function AgencyContactView({
  agency,
  config,
  query,
  previewTemplateId,
  isStaffViewer = false,
}: ContactPageViewProps) {
  const slug = agency.public_catalog_slug;
  const phone = config.customPhone || agency.phone;
  const whatsapp = config.customWhatsApp || agency.whatsapp || phone;
  const email = config.customEmail || agency.contact_email;
  const whatsappHref = formatWhatsAppHref(
    whatsapp,
    `Hi ${agency.name}, I would like to discuss a property requirement.`,
  );

  const hasCoords =
    typeof agency.lat === "number" &&
    typeof agency.lng === "number" &&
    Number.isFinite(agency.lat) &&
    Number.isFinite(agency.lng);

  return (
    <AgencyWebsiteChrome
      agency={agency}
      config={config}
      activePage="contact"
      previewTemplateId={previewTemplateId}
      isStaffViewer={isStaffViewer}
    >
      <section className={styles.section}>
        <div className={`${styles.container} ${styles.twoCol}`}>
          <div>
            <p className={styles.eyebrow}>Get In Touch</p>
            <h1 className={styles.sectionTitle} style={{ fontSize: "clamp(30px, 3.6vw, 44px)" }}>
              Contact {agency.name}
            </h1>
            <p className={styles.sectionLead} style={{ marginBottom: 26 }}>
              Share your property budget, preferred locality, or viewing schedule and our desk will respond shortly.
            </p>

            <div className={styles.serviceCard} style={{ display: "grid", gap: 14, marginBottom: 20 }}>
              {agency.address && (
                <div>
                  <strong style={{ display: "block", fontSize: 12, textTransform: "uppercase", color: "var(--aw-muted)" }}>
                    Office Address
                  </strong>
                  <span>
                    {agency.address}
                    {agency.city ? `, ${agency.city}` : ""}
                    {agency.state ? `, ${agency.state}` : ""}
                    {agency.postal_code ? ` - ${agency.postal_code}` : ""}
                  </span>
                </div>
              )}

              {phone && (
                <div>
                  <strong style={{ display: "block", fontSize: 12, textTransform: "uppercase", color: "var(--aw-muted)" }}>
                    Phone
                  </strong>
                  <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} style={{ color: "inherit", textDecoration: "none", fontWeight: 600 }}>
                    {phone}
                  </a>
                </div>
              )}

              {email && (
                <div>
                  <strong style={{ display: "block", fontSize: 12, textTransform: "uppercase", color: "var(--aw-muted)" }}>
                    Email
                  </strong>
                  <a href={`mailto:${email}`} style={{ color: "inherit", textDecoration: "none" }}>
                    {email}
                  </a>
                </div>
              )}

              {agency.working_hours && (
                <div>
                  <strong style={{ display: "block", fontSize: 12, textTransform: "uppercase", color: "var(--aw-muted)" }}>
                    Office Hours
                  </strong>
                  <span>{agency.working_hours}</span>
                </div>
              )}

              {whatsappHref && (
                <div style={{ marginTop: 4 }}>
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={styles.primaryBtn}>
                    Message on WhatsApp ↗
                  </a>
                </div>
              )}
            </div>

            {hasCoords && (
              <div className={styles.serviceCard} style={{ padding: 12 }}>
                <PropertyLocationMap
                  lat={agency.lat}
                  lng={agency.lng}
                  title={`${agency.name} Office`}
                />
              </div>
            )}
          </div>

          <div id="enquiry" className={styles.serviceCard} style={{ padding: 28 }}>
            <h2 style={{ marginTop: 0, fontSize: 22 }}>Send an Enquiry</h2>
            <p style={{ color: "var(--aw-muted)", fontSize: 14, marginBottom: 18 }}>
              Your message goes straight into {agency.name}&apos;s enquiry workspace.
            </p>

            {query.sent === "1" && (
              <div className={styles.statusSuccess}>
                Thank you! Your enquiry has been shared with {agency.name}.
              </div>
            )}
            {query.message && (
              <div className={styles.statusError}>{query.message}</div>
            )}

            <form action={submitAgencyQrEnquiry} className={styles.formGrid}>
              <input type="hidden" name="agency_id" value={agency.id} />
              <input type="hidden" name="return_to" value={`/${slug}/contact`} />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ display: "none" }} />

              <div>
                <label htmlFor="c-name" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Your Name *
                </label>
                <input id="c-name" name="name" required maxLength={100} placeholder="Full name" />
              </div>

              <div>
                <label htmlFor="c-phone" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Mobile Number *
                </label>
                <input id="c-phone" name="phone" required maxLength={25} placeholder="+91 98XXX XXXXX" />
              </div>

              <div>
                <label htmlFor="c-email" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Email (Optional)
                </label>
                <input id="c-email" name="email" type="email" maxLength={254} placeholder="you@example.com" />
              </div>

              <div>
                <label htmlFor="c-intent" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Enquiry Type *
                </label>
                <select id="c-intent" name="intent" defaultValue="buy">
                  <option value="buy">Buy a Property</option>
                  <option value="rent">Rent a Property</option>
                  <option value="lease">Commercial Lease</option>
                  <option value="sell">Sell / List Property</option>
                </select>
              </div>

              <div>
                <label htmlFor="c-req" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Requirement / Message *
                </label>
                <textarea
                  id="c-req"
                  name="requirements"
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  placeholder="Preferred locality, configuration (e.g. 3 BHK), approximate budget, or viewing dates…"
                />
              </div>

              <button type="submit" className={styles.primaryBtn}>
                Submit Enquiry
              </button>
            </form>
          </div>
        </div>
      </section>
    </AgencyWebsiteChrome>
  );
}
