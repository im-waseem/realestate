import Link from "next/link";
import { MotionReveal, MotionStagger } from "@/components/motion";
import styles from "@/app/landing.module.css";

const CORE_PILLARS = [
  {
    title: "Property Management",
    description:
      "Organise sale, rent, and lease inventory across residential, commercial, and plotted properties with publishing controls and private owner records.",
    href: "#showcase-properties",
    tag: "Inventory & Storefront",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 10.5 9-7.5 9 7.5M5 9.5V20h14V9.5M9.5 20v-6h5v6" />
      </svg>
    ),
  },
  {
    title: "Enquiry CRM",
    description:
      "Capture website, storefront QR, walk-in, and phone enquiries inside a 6-stage pipeline from initial contact through site visit and closure.",
    href: "#showcase-crm",
    tag: "6-Stage Pipeline",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
        <circle cx="9.5" cy="7" r="3.5" />
        <path d="M19 8v6M22 11h-6" />
      </svg>
    ),
  },
  {
    title: "Team Management",
    description:
      "Organise agents and agency administrators with role-scoped access, enquiry assignments, and clean visibility across every active deal.",
    href: "#showcase-team",
    tag: "Roles & Assignments",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
] as const;

export function AgencyCoreCards() {
  return (
    <section className={styles.heroTransitionSection} aria-labelledby="operate-smarter-heading">
      <div className={styles.container}>
        <MotionReveal>
          <header className={styles.sectionHeaderCenter}>
            <span className={styles.eyebrowBadge}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              CORE AGENCY MODULES
            </span>
            <h2 id="operate-smarter-heading" className={styles.sectionTitle}>
              Everything your agency needs to <span className={styles.sectionTitleEm}>operate smarter.</span>
            </h2>
            <p className={styles.sectionLead}>
              Built to unify your listings, customer conversations, and team execution in one structured operating system.
            </p>
          </header>
        </MotionReveal>

        <MotionStagger className={styles.threeColGrid} itemClassName={styles.gridCardSlot}>
          {CORE_PILLARS.map((card) => (
            <article key={card.title} className={`${styles.glassCard} ${styles.glassCardHover} ${styles.featureCard}`}>
              <div className={styles.featureCardHeader}>
                <span className={styles.featureIconBox}>{card.icon}</span>
                <span className={styles.featureAvailability}>{card.tag}</span>
              </div>
              <div className={styles.featureCardContent}>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
              </div>
              <div className={styles.featureCardAction}>
                <a href={card.href} className={styles.showcaseLink}>
                  <span>See module</span>
                  <span aria-hidden="true">→</span>
                </a>
              </div>
            </article>
          ))}
        </MotionStagger>

        <div style={{ display: "flex", justifyContent: "center", marginTop: 28 }}>
          <Link href="/features" className={styles.glassButton}>
            View all Agency OS capabilities
          </Link>
        </div>
      </div>
    </section>
  );
}
