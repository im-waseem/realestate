import type { Metadata } from "next";
import Link from "next/link";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { ContactForm } from "@/components/trust/contact-form";
import { ContactInformationCard } from "@/components/trust/contact-information-card";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import {
  BUSINESS_EMAIL,
  OFFICE_ADDRESS,
  SITE_NAME,
  SOCIAL_LINKS,
  SUPPORT_HOURS,
  SUPPORT_PHONE,
} from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import styles from "@/components/trust/trust.module.css";

const CONTACT_TITLE = "Contact Us";
const CONTACT_DESCRIPTION =
  "Contact NammaBhoomi for property enquiries, real estate agency software onboarding, technical support, or safety assistance across Karnataka and India.";

export const metadata: Metadata = buildPageMetadata({
  title: CONTACT_TITLE,
  description: CONTACT_DESCRIPTION,
  path: "/contact",
});

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const query = await searchParams;
  const officeMapUrl = OFFICE_ADDRESS
    ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(OFFICE_ADDRESS)}`
    : "";

  const jsonLd = wrapJsonLdGraph([
    buildOrganizationSchema(),
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Contact Us", path: "/contact" },
    ]),
    buildWebPageSchema({
      path: "/contact",
      name: `${CONTACT_TITLE} | NammaBhoomi`,
      description: CONTACT_DESCRIPTION,
    }),
  ]);

  return (
    <div className={styles.pageShell} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <main className={styles.main} id="main-content" tabIndex={-1}>
        <PageBreadcrumb items={[{ label: "Home", href: "/" }, { label: "Contact Us" }]} />

        <header className={styles.heroCard}>
          <p className={styles.heroEyebrow}>CUSTOMER SUPPORT &amp; PARTNERSHIPS</p>
          <h1 className={styles.heroTitle}>
            Let&apos;s find the <em>right way</em> forward.
          </h1>
          <p className={styles.heroLead}>
            Have a question about a property, listing, partnership, or our platform? We&apos;re here to help.
          </p>
        </header>

        <section className={styles.splitGrid} aria-label="Contact information and enquiry form">
          <div style={{ display: "grid", gap: 18 }}>
            <div className={styles.editorialBand} style={{ marginBottom: 0 }}>
              <p className="kicker" style={{ margin: "0 0 8px" }}>DIRECT CHANNELS</p>
              <h2 style={{ fontFamily: "var(--serif)", fontSize: 28, fontWeight: 500, margin: "0 0 10px" }}>
                Reach the {SITE_NAME} team
              </h2>
              <p style={{ margin: "0 0 18px", fontSize: 14, lineHeight: 1.7, color: "var(--nb-text-secondary)" }}>
                Use the enquiry form to generate a tracked support reference, or write directly to our configured support inbox. For questions about a specific property, you can also send an enquiry directly on that property&apos;s listing page.
              </p>

              <dl style={{ margin: 0, display: "grid", gap: 14 }}>
                <div>
                  <dt style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--nb-text-tertiary)" }}>
                    Configured support email
                  </dt>
                  <dd style={{ margin: "4px 0 0", fontSize: 15, fontWeight: 600 }}>
                    <a href={`mailto:${BUSINESS_EMAIL}`} style={{ color: "var(--nb-accent-strong)", textDecoration: "underline" }}>
                      {BUSINESS_EMAIL}
                    </a>
                  </dd>
                </div>

                {SUPPORT_PHONE && (
                  <div>
                    <dt style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--nb-text-tertiary)" }}>
                      Support telephone
                    </dt>
                    <dd style={{ margin: "4px 0 0", fontSize: 15, fontWeight: 600 }}>
                      <a href={`tel:${SUPPORT_PHONE}`}>{SUPPORT_PHONE}</a>
                    </dd>
                  </div>
                )}

                {SUPPORT_HOURS && (
                  <div>
                    <dt style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--nb-text-tertiary)" }}>
                      Support hours
                    </dt>
                    <dd style={{ margin: "4px 0 0", fontSize: 14, color: "var(--nb-text-secondary)" }}>
                      {SUPPORT_HOURS}
                    </dd>
                  </div>
                )}

                {OFFICE_ADDRESS && (
                  <div>
                    <dt style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--nb-text-tertiary)" }}>
                      Office location
                    </dt>
                    <dd style={{ margin: "4px 0 0", fontSize: 14, color: "var(--nb-text-secondary)" }}>
                      {OFFICE_ADDRESS}
                    </dd>
                  </div>
                )}

                <div>
                  <dt style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--nb-text-tertiary)" }}>
                    Region served
                  </dt>
                  <dd style={{ margin: "4px 0 0", fontSize: 14, color: "var(--nb-text-secondary)" }}>
                    Bengaluru &amp; Karnataka, India
                  </dd>
                </div>

                {SOCIAL_LINKS.length > 0 && (
                  <div>
                    <dt style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--nb-text-tertiary)" }}>
                      Official social channels
                    </dt>
                    <dd style={{ margin: "6px 0 0", display: "flex", flexWrap: "wrap", gap: 10 }}>
                      {SOCIAL_LINKS.map((item) => (
                        <a
                          key={item.label}
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.secondaryLink}
                        >
                          {item.label} ↗
                        </a>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <ContactForm
            initialCategory={query.category}
            initialSubject={query.subject || ""}
          />
        </section>

        <section className={styles.sectionSpace} aria-label="Support departments">
          <div className={styles.cardGrid4}>
            <ContactInformationCard
              icon="leads"
              title="Email Support"
              description="General platform assistance, account questions, and written follow-ups."
              value={BUSINESS_EMAIL}
              href={`mailto:${BUSINESS_EMAIL}`}
              actionLabel="Email support"
            />
            <ContactInformationCard
              icon="services"
              title="Phone Support"
              description={
                SUPPORT_PHONE
                  ? "Direct support line for urgent platform assistance."
                  : "No dedicated public hotline is published yet. Verified agency phone numbers appear directly on individual property listings."
              }
              value={SUPPORT_PHONE || "Available via agency listings"}
              href={SUPPORT_PHONE ? `tel:${SUPPORT_PHONE}` : "/properties"}
              actionLabel={SUPPORT_PHONE ? "Call support" : "Browse listings"}
            />
            <ContactInformationCard
              icon="agencies"
              title="Business Enquiries"
              description="Brokerage partnerships, RERA-registered agency onboarding, and enterprise workspace queries."
              href="/register"
              actionLabel="Apply for agency access"
            />
            <ContactInformationCard
              icon="home"
              title="Property Listing Support"
              description="Questions about listing rules, moderation status, or flagging suspicious property ads."
              href="/listing-policy"
              actionLabel="View listing policy"
            />
          </div>
        </section>

        {OFFICE_ADDRESS && (
          <section className={`${styles.editorialBand} ${styles.sectionSpace}`} aria-label="Office map link">
            <p className="kicker" style={{ margin: "0 0 6px" }}>REGISTERED OFFICE</p>
            <h2 style={{ fontFamily: "var(--serif)", fontSize: 26, fontWeight: 500, margin: "0 0 8px" }}>
              Visit or locate our office
            </h2>
            <p style={{ margin: "0 0 14px", color: "var(--nb-text-secondary)", fontSize: 14 }}>
              {OFFICE_ADDRESS}
            </p>
            <a href={officeMapUrl} target="_blank" rel="noopener noreferrer" className={styles.secondaryLink}>
              View office location on OpenStreetMap ↗
            </a>
          </section>
        )}

        <section className={`${styles.darkEditorialBand} ${styles.sectionSpace}`} aria-label="Frequently asked questions link">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
            <div style={{ maxWidth: "60ch" }}>
              <p className="kicker" style={{ margin: "0 0 6px", color: "#DFC7A2" }}>SELF-SERVICE ANSWERS</p>
              <h2 style={{ fontFamily: "var(--serif)", fontSize: "clamp(24px, 3vw, 34px)", fontWeight: 500, margin: "0 0 8px" }}>
                Looking for a quick answer first?
              </h2>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7 }}>
                Explore answers on searching listings, contacting agencies, verifying property records, account privacy requests, and reporting suspicious ads.
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Link href="/faq" className="nb-cta-btn-light">
                Explore FAQ <span aria-hidden="true">→</span>
              </Link>
              <Link href="/safety#report" className="nb-cta-btn-outline">
                Report a Listing
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
