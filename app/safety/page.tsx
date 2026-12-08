import type { Metadata } from "next";
import Link from "next/link";
import { PlatformHeader } from "@/components/platform";
import { SiteFooter } from "@/components/site-footer";
import { PageBreadcrumb } from "@/components/trust/page-breadcrumb";
import { ReportListingForm } from "@/components/trust/report-listing-form";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import styles from "@/components/trust/trust.module.css";

export const metadata: Metadata = {
  title: "Safety & Fraud Prevention Center",
  description:
    "Practical steps to verify property ownership, check RERA records, avoid advance-payment scams, protect OTPs, and report suspicious listings on Namma Boomi.",
  alternates: { canonical: "/safety" },
  openGraph: {
    title: "Safety & Fraud Prevention Center | Namma Boomi",
    description:
      "Protect yourself when buying, selling, or renting property. Learn essential checks and report suspicious listings.",
    url: "/safety",
    type: "website",
  },
};

const SAFETY_PRACTICES: { icon: UiIconName; title: string; body: string }[] = [
  {
    icon: "document",
    title: "Verify property ownership",
    body: "Match the seller's government ID against the registered sale deed, mother deeds, and latest Encumbrance Certificate (EC) or land RTC/Pahani record.",
  },
  {
    icon: "check",
    title: "Check original property documents",
    body: "Do not rely only on WhatsApp photos or cropped PDFs. Inspect originals with a qualified property advocate before paying booking money or signing any sale agreement.",
  },
  {
    icon: "agencies",
    title: "Verify applicable RERA registration",
    body: "For eligible new projects and registered agents, confirm active registration status, completion dates, and approved plans directly on your state RERA portal (such as K-RERA).",
  },
  {
    icon: "home",
    title: "Visit the property before payment",
    body: "Physically inspect the flat, house, or parcel, check occupancy and boundary markers, and speak with building management or neighbours before transferring money.",
  },
  {
    icon: "leads",
    title: "Avoid suspicious advance-payment requests",
    body: "Treat demands for urgent 'gate pass', 'visit booking', or 'token lock' payments via UPI or bank transfer prior to physical inspection as major red flags.",
  },
  {
    icon: "services",
    title: "Verify agent identity",
    body: "Check the agency profile on Namma Boomi, confirm the representative's name, telephone, and RERA agent registration, and cross-check written owner authorization.",
  },
  {
    icon: "settings",
    title: "Never share OTPs or passwords",
    body: "Namma Boomi and legitimate banks will never ask for your account password, banking PIN, or one-time passcodes (OTPs) over phone calls or chat.",
  },
  {
    icon: "filter",
    title: "Report suspicious listings",
    body: "If a listing advertises unrealistic bait pricing, refuses inspection, shows mismatched photos, or appears duplicated without permission, report it immediately below.",
  },
  {
    icon: "team",
    title: "Report fraudulent users or pressure tactics",
    body: "If an agency representative, caller, or enquirer attempts impersonation, document forgery, or payment coercion, record a report with timestamps and evidence.",
  },
];

export default async function SafetyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const query = await searchParams;

  return (
    <div className={styles.pageShell} id="top">
      <PlatformHeader />
      <main className={styles.main} id="main-content" tabIndex={-1}>
        <PageBreadcrumb items={[{ label: "Home", href: "/" }, { label: "Safety Center" }]} />

        <header className={styles.heroCard}>
          <p className={styles.heroEyebrow}>TRUST &amp; FRAUD PREVENTION</p>
          <h1 className={styles.heroTitle}>
            Safety <em>Center.</em>
          </h1>
          <p className={styles.heroLead}>
            Real estate transactions involve high-value commitments. Follow these verification habits when buying, renting, or selling property, and alert our moderation team immediately if something feels off.
          </p>
          <div className={styles.heroMetaRow}>
            <div className={styles.metaPills}>
              <span className={styles.metaPill}>9 core verification steps</span>
              <span className={styles.metaPill}>Direct listing reporting</span>
            </div>
            <div className={styles.metaActions}>
              <a href="#report" className={styles.submitBtn}>
                Report a Listing <span aria-hidden="true">→</span>
              </a>
              <Link href="/guide" className={styles.secondaryLink}>
                Karnataka Document Guide
              </Link>
            </div>
          </div>
        </header>

        <section aria-labelledby="safety-guidelines-heading">
          <div style={{ marginBottom: 20 }}>
            <p className="kicker" style={{ margin: "0 0 6px" }}>ESSENTIAL HABITS</p>
            <h2 id="safety-guidelines-heading" style={{ fontFamily: "var(--serif)", fontSize: "clamp(26px, 3.2vw, 38px)", fontWeight: 500, margin: 0 }}>
              How to protect yourself before committing
            </h2>
          </div>

          <div className={styles.cardGrid3}>
            {SAFETY_PRACTICES.map((item) => (
              <article className={styles.infoCard} key={item.title}>
                <span className={styles.infoCardIcon} aria-hidden="true">
                  <UiIcon name={item.icon} size={18} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={`${styles.darkEditorialBand} ${styles.sectionSpace}`} aria-label="Official verification guidance">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 18 }}>
            <div style={{ maxWidth: "62ch" }}>
              <p className="kicker" style={{ margin: "0 0 6px", color: "#DFC7A2" }}>DOCUMENTATION &amp; RED FLAGS</p>
              <h2 style={{ fontFamily: "var(--serif)", fontSize: "clamp(24px, 3vw, 32px)", fontWeight: 500, margin: "0 0 8px" }}>
                Step-by-step Karnataka verification checklists
              </h2>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7 }}>
                Read our plain-language guides on checking an Encumbrance Certificate (Kaveri), verifying RTC records (Bhoomi), checking A/B-Khata status, and spotting red flags before paying advances.
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Link href="/guide/red-flags" className="nb-cta-btn-light">
                Read Red Flags Guide <span aria-hidden="true">→</span>
              </Link>
              <Link href="/listing-policy" className="nb-cta-btn-outline">
                Listing Policy
              </Link>
            </div>
          </div>
        </section>

        <div className={styles.sectionSpace}>
          <ReportListingForm
            initialListing={query.listing || ""}
            initialAgency={query.agency || ""}
          />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
