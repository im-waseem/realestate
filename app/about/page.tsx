import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import { UiIcon } from "@/components/ui-icon";
import { SITE_NAME } from "@/lib/site-config";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import styles from "@/components/trust/trust.module.css";

const ABOUT_TITLE = "About NammaBhoomi | Real Estate Platform & Agency OS";
const ABOUT_DESCRIPTION =
  "Learn about NammaBhoomi (ನಮ್ಮ ಭೂಮಿ): uniting public property discovery across Karnataka with a Real Estate Agency Operating System — Your Agency. Your Properties. Your Digital Workspace.";

export const metadata: Metadata = buildPageMetadata({
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  path: "/about",
});

export default function AboutPage() {
  const jsonLd = wrapJsonLdGraph([
    buildOrganizationSchema(),
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "About Us", path: "/about" },
    ]),
    buildWebPageSchema({
      path: "/about",
      name: `${ABOUT_TITLE} | NammaBhoomi`,
      description: ABOUT_DESCRIPTION,
    }),
  ]);

  return (
    <div className={styles.pageShell} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <main className={styles.main} id="main-content" tabIndex={-1}>
        <PageBreadcrumb items={[{ label: "Home", href: "/" }, { label: "About Us" }]} />

        <header className={styles.heroCard}>
          <p className={styles.heroEyebrow}>ABOUT {SITE_NAME.toUpperCase()}</p>
          <h1 className={styles.heroTitle}>
            Clarity in land, homes, and <em>ownership.</em>
          </h1>
          <p className={styles.heroLead}>
            NammaBhoomi connects property seekers with RERA-registered real estate agencies inside a calm, architectural workspace designed for accuracy rather than noisy portal clutter.
          </p>
        </header>

        {/* Our Story */}
        <section className={styles.splitGrid} aria-labelledby="story-heading">
          <div className={styles.storyImageWrap}>
            <Image
              src="/images/architecture.jpg"
              alt="Contemporary residence architecture on NammaBhoomi"
              fill
              sizes="(max-width: 900px) 100vw, 48vw"
              priority
            />
          </div>
          <div className={styles.editorialBand} style={{ marginBottom: 0 }}>
            <p className="kicker" style={{ margin: "0 0 8px" }}>OUR STORY</p>
            <h2 id="story-heading" style={{ fontFamily: "var(--serif)", fontSize: "clamp(26px, 3vw, 36px)", fontWeight: 500, margin: "0 0 14px" }}>
              Built around how property decisions actually happen
            </h2>
            <p style={{ margin: "0 0 12px", fontSize: 14.5, lineHeight: 1.75, color: "var(--nb-text-secondary)" }}>
              Finding or selling land and homes often breaks down between scattered spreadsheets, unverified forwarded brochures, and confusing documentation. {SITE_NAME} was created to give both families and professional real estate agencies one calm, structured environment across Bengaluru, Karnataka, and beyond.
            </p>
            <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.75, color: "var(--nb-text-secondary)" }}>
              Rather than drowning visitors in pop-ups or reselling leads to dozens of competing brokers, our platform keeps each approved agency&apos;s workspace isolated and connects buyer enquiries directly to the agency representing that listing.
            </p>
          </div>
        </section>

        {/* Mission & Vision */}
        <section className={`${styles.cardGrid} ${styles.sectionSpace}`} aria-label="Mission and vision">
          <article className={styles.infoCard}>
            <span className={styles.infoCardIcon} aria-hidden="true">
              <UiIcon name="home" size={18} />
            </span>
            <p className="kicker" style={{ margin: 0 }}>OUR MISSION</p>
            <h3>Empower informed property discovery</h3>
            <p>
              Present property specifications cleanly, pair every listing with clear neighbourhood context and Karnataka document guides, and keep buyer-to-agency communication direct and accountable.
            </p>
          </article>

          <article className={styles.infoCard}>
            <span className={styles.infoCardIcon} aria-hidden="true">
              <UiIcon name="check" size={18} />
            </span>
            <p className="kicker" style={{ margin: 0 }}>OUR VISION</p>
            <h3>Raise the standard for agency transparency</h3>
            <p>
              Build a marketplace where agency onboarding begins with RERA documentation, project disclosures are structured upfront, and buyers always know what the platform checks versus what requires independent legal verification.
            </p>
          </article>
        </section>

        {/* What We Do & Why NammaBhoomi */}
        <section className={`${styles.darkEditorialBand} ${styles.sectionSpace}`} aria-labelledby="what-we-do-heading">
          <p className="kicker" style={{ margin: "0 0 8px", color: "#DFC7A2" }}>WHAT WE DO</p>
          <h2 id="what-we-do-heading" style={{ fontFamily: "var(--serif)", fontSize: "clamp(26px, 3.2vw, 38px)", fontWeight: 500, margin: "0 0 18px" }}>
            One platform uniting discovery and agency operations
          </h2>
          <div className={styles.cardGrid3}>
            <div style={{ padding: 20, borderRadius: "var(--nb-radius-md)", border: "1px solid var(--nb-band-border)", background: "var(--nb-band-surface)" }}>
              <h3 style={{ fontFamily: "var(--serif)", fontSize: 20, margin: "0 0 8px", color: "#FFFFFF" }}>
                Public Catalog &amp; Discovery
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65 }}>
                Search residential, commercial, and land properties by intent, category, bedrooms, price range, and location, complete with approximate neighbourhood maps and nearby amenities.
              </p>
            </div>
            <div style={{ padding: 20, borderRadius: "var(--nb-radius-md)", border: "1px solid var(--nb-band-border)", background: "var(--nb-band-surface)" }}>
              <h3 style={{ fontFamily: "var(--serif)", fontSize: 20, margin: "0 0 8px", color: "#FFFFFF" }}>
                Dedicated Agency Workspaces
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65 }}>
                Approved agencies manage listings, enquiries, public shareable catalogs, QR intake forms, team roles, deal records, and loan request pipelines inside database-isolated workspaces.
              </p>
            </div>
            <div style={{ padding: 20, borderRadius: "var(--nb-radius-md)", border: "1px solid var(--nb-band-border)", background: "var(--nb-band-surface)" }}>
              <h3 style={{ fontFamily: "var(--serif)", fontSize: 20, margin: "0 0 8px", color: "#FFFFFF" }}>
                Regional Legal &amp; Finance Guides
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65 }}>
                Plain-language Karnataka property guides (Bhoomi, Kaveri EC, Khata, e-Aasthi, K-RERA) and interactive EMI, stamp duty, affordability, and area conversion calculators.
              </p>
            </div>
          </div>
        </section>

        {/* Approach & Transparency */}
        <section className={`${styles.splitGrid} ${styles.sectionSpace}`} aria-label="Approach and transparency">
          <div className={styles.editorialBand} style={{ marginBottom: 0 }}>
            <p className="kicker" style={{ margin: "0 0 8px" }}>OUR APPROACH TO PROPERTY DISCOVERY</p>
            <h2 style={{ fontFamily: "var(--serif)", fontSize: 26, fontWeight: 500, margin: "0 0 12px" }}>
              Calm, readable spaces without distraction
            </h2>
            <p style={{ margin: "0 0 18px", fontSize: 14, lineHeight: 1.7, color: "var(--nb-text-secondary)" }}>
              Property decisions take careful reading. We design every catalog, detail view, and guide around scannable facts — carpet vs super built-up area, road width, facing, deposit requirements, and clear disclaimer cues — so you can compare options cleanly on mobile or desktop.
            </p>

            <p className="kicker" style={{ margin: "0 0 8px" }}>OUR COMMITMENT TO TRANSPARENCY</p>
            <h3 style={{ fontFamily: "var(--serif)", fontSize: 22, fontWeight: 500, margin: "0 0 10px" }}>
              Honest boundaries on verification
            </h3>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "var(--nb-text-secondary)" }}>
              {SITE_NAME} reviews agency onboarding submissions and moderates listing standards, yet never claims to guarantee legal title on behalf of third-party sellers. We actively guide buyers to inspect original deeds, run K-RERA and EC checks, and report any questionable listing through our{" "}
              <Link href="/safety" style={{ color: "var(--nb-accent-strong)", textDecoration: "underline" }}>Safety Center</Link>.
            </p>
          </div>

          <div className={styles.storyImageWrap}>
            <Image
              src="/images/interior.jpg"
              alt="Minimal warm architectural interior space"
              fill
              sizes="(max-width: 900px) 100vw, 48vw"
            />
          </div>
        </section>

        {/* Contact CTA */}
        <section className={`${styles.editorialBand} ${styles.sectionSpace}`} aria-label="Connect with NammaBhoomi">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
            <div>
              <p className="kicker" style={{ margin: "0 0 6px" }}>WORK WITH US</p>
              <h2 style={{ fontFamily: "var(--serif)", fontSize: "clamp(24px, 3vw, 32px)", fontWeight: 500, margin: "0 0 6px" }}>
                Questions, feedback, or agency onboarding?
              </h2>
              <p style={{ margin: 0, fontSize: 14, color: "var(--nb-text-secondary)" }}>
                Reach out to our team or browse live properties across approved workspaces.
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Link href="/contact" className={styles.submitBtn}>
                Contact Us <span aria-hidden="true">→</span>
              </Link>
              <Link href="/properties" className={styles.secondaryLink}>
                Browse Properties
              </Link>
              <Link href="/register" className={styles.secondaryLink}>
                Register Agency
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
