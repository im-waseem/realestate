import type { Metadata } from "next";
import Link from "next/link";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import { FEATURE_PAGES } from "@/lib/seo/features";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import styles from "@/components/trust/trust.module.css";

const TITLE = "Real Estate Agency Software & Operating System";
const DESCRIPTION =
  "Explore NammaBhoomi's Real Estate Agency Operating System: property inventory management, real estate CRM, branded agency websites, QR catalogues, deals, and calculators.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/features",
});

export default function FeaturesOverviewPage() {
  const jsonLd = wrapJsonLdGraph([
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Agency Software", path: "/features" },
    ]),
    buildWebPageSchema({
      path: "/features",
      name: `${TITLE} | NammaBhoomi`,
      description: DESCRIPTION,
    }),
  ]);

  return (
    <div className={styles.pageShell} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <main className={styles.main} id="main-content" tabIndex={-1}>
        <PageBreadcrumb items={[{ label: "Home", href: "/" }, { label: "Agency Software" }]} />

        <header className={styles.heroCard}>
          <p className={styles.heroEyebrow}>REAL ESTATE AGENCY OPERATING SYSTEM</p>
          <h1 className={styles.heroTitle}>
            Your Agency. Your Properties. <em>Your Digital Workspace.</em>
          </h1>
          <p className={styles.heroLead}>
            NammaBhoomi equips real estate agencies across Karnataka and India with isolated inventory management, direct enquiry CRM, branded public storefronts, QR catalogue sharing, deal tracking, and real estate calculators.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
            <Link href="/register" className={styles.submitBtn}>
              Request Agency Workspace →
            </Link>
            <Link href="/properties" className={styles.secondaryLink}>
              Browse Public Properties
            </Link>
          </div>
        </header>

        <section className={`${styles.cardGrid} ${styles.sectionSpace}`} aria-label="Agency operating system modules">
          {FEATURE_PAGES.map((feature) => (
            <article key={feature.slug} className={styles.infoCard}>
              <p className="kicker" style={{ margin: 0 }}>{feature.eyebrow}</p>
              <h3>{feature.title}</h3>
              <p>{feature.metaDescription}</p>
              <Link href={`/features/${feature.slug}`} className={styles.secondaryLink} style={{ marginTop: 8, width: "fit-content" }}>
                Explore {feature.navLabel} →
              </Link>
            </article>
          ))}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
