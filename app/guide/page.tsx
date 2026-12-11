import type { Metadata } from "next";
import Link from "next/link";
import { GuideIndex } from "@/components/guide/guide-index";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import styles from "@/components/guide/guide.module.css";
import { getGuideArticles } from "@/lib/real-estate-guide";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";

const GUIDE_TITLE = "Karnataka Real Estate Guide";
const GUIDE_DESCRIPTION =
  "Plain-language guides to Karnataka property records, Khata, Encumbrance Certificates, K-RERA awareness, home loans, stamp duty, and property registration.";

export const metadata: Metadata = buildPageMetadata({
  title: GUIDE_TITLE,
  description: GUIDE_DESCRIPTION,
  path: "/guide",
});

export default function GuidePage() {
  const articles = getGuideArticles();
  const jsonLd = wrapJsonLdGraph([
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Karnataka Property Guide", path: "/guide" },
    ]),
    buildWebPageSchema({
      path: "/guide",
      name: `${GUIDE_TITLE} | NammaBhoomi`,
      description: GUIDE_DESCRIPTION,
    }),
  ]);

  return (
    <main className={styles.page} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <PlatformHeader />
      <section className={styles.hero}>
        <PageBreadcrumb items={[{ label: "Home", href: "/" }, { label: "Karnataka Guide" }]} />
        <p className={styles.eyebrow}>KARNATAKA REAL ESTATE · BUY, SELL, DOCUMENTS</p>
        <h1>
          Understand the process.
          <br />
          <em>Protect your decision.</em>
        </h1>
        <p className={styles.heroCopy}>
          A practical starting point for property records, approvals, documents, and the steps around a real estate transaction in Karnataka.
        </p>
        <div className={styles.heroMeta}>
          <span>{articles.length} plain-language articles</span>
          <span>Karnataka, with Bengaluru notes</span>
          <span>Updated 29 November 2026</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
          <Link href="/properties/buy" className="btn small">
            Browse Properties for Sale
          </Link>
          <Link href="/properties/rent" className="btn small workspace-secondary">
            Properties for Rent
          </Link>
          <Link href="/features/real-estate-tools" className="btn small workspace-secondary">
            Calculators &amp; Tools
          </Link>
        </div>
      </section>
      <section className={styles.guideContent} aria-label="Guide articles">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>THE GUIDE</p>
            <h2>Find the answer you need</h2>
          </div>
          <p>Use the search or browse all topics.</p>
        </div>
        <GuideIndex articles={articles.map(({ number, title, slug, excerpt, searchText }) => ({ number, title, slug, excerpt, searchText }))} />
      </section>
      <aside className={styles.disclaimer}>
        <strong>Before you rely on a detail</strong>
        <p>
          This guide is general information, not legal advice. Rules, fees, and government portals can change. Confirm current information on the official portal and ask a property advocate to review title documents before paying.
        </p>
      </aside>
      <SiteFooter />
    </main>
  );
}
