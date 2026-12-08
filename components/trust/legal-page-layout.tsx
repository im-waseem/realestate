import Link from "next/link";
import type { ReactNode } from "react";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { LEGAL_COUNSEL_REVIEW_NOTE, LEGAL_UPDATED_LABEL, LEGAL_VERSION } from "@/lib/site-config";
import { LegalTableOfContents, type TocItem } from "./legal-table-contents";
import { PageBreadcrumb } from "./page-breadcrumb";
import { PrintButton } from "./print-button";
import styles from "./trust.module.css";

export function LegalPageLayout({
  eyebrow,
  title,
  accentWord,
  subtitle,
  breadcrumbLabel,
  sections,
  children,
  relatedLinks = [
    { href: "/privacy-policy", label: "Privacy Policy" },
    { href: "/terms-and-conditions", label: "Terms & Conditions" },
    { href: "/disclaimer", label: "Real Estate Disclaimer" },
    { href: "/listing-policy", label: "Listing Policy" },
    { href: "/cookie-policy", label: "Cookie Policy" },
    { href: "/safety", label: "Safety Center" },
    { href: "/contact", label: "Contact Us" },
  ],
}: {
  eyebrow: string;
  title: string;
  accentWord?: string;
  subtitle: string;
  breadcrumbLabel: string;
  sections: TocItem[];
  children: ReactNode;
  relatedLinks?: { href: string; label: string }[];
}) {
  return (
    <div className={styles.pageShell} id="top">
      <PlatformHeader />
      <main className={styles.main} id="main-content" tabIndex={-1}>
        <PageBreadcrumb items={[{ label: "Home", href: "/" }, { label: breadcrumbLabel }]} />

        <header className={styles.heroCard}>
          <p className={styles.heroEyebrow}>{eyebrow}</p>
          <h1 className={styles.heroTitle}>
            {title} {accentWord && <em>{accentWord}</em>}
          </h1>
          <p className={styles.heroLead}>{subtitle}</p>
          <div className={styles.heroMetaRow}>
            <div className={styles.metaPills}>
              <span className={styles.metaPill}>Last updated: {LEGAL_UPDATED_LABEL}</span>
              <span className={styles.metaPill}>Document v{LEGAL_VERSION}</span>
              <span className={styles.metaPill}>{sections.length} sections</span>
            </div>
            <div className={styles.metaActions}>
              <PrintButton />
              <Link href="/contact" className={styles.secondaryLink}>
                Enquire with support
              </Link>
            </div>
          </div>
        </header>

        <aside className={styles.counselBanner} aria-label="Legal review note">
          <strong>Legal review note:</strong> {LEGAL_COUNSEL_REVIEW_NOTE}
        </aside>

        <div className={styles.legalGrid}>
          <LegalTableOfContents items={sections} />
          <div className={styles.legalContent}>{children}</div>
        </div>

        <section className={styles.relatedStrip} aria-label="Related legal and trust documents">
          <div>
            <p className="kicker" style={{ margin: "0 0 4px" }}>
              TRUST &amp; GOVERNANCE
            </p>
            <strong style={{ fontSize: 15 }}>Related platform policies &amp; support</strong>
          </div>
          <nav className={styles.relatedLinks} aria-label="Policy navigation">
            {relatedLinks.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </nav>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
