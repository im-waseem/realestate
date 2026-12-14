import Link from "next/link";
import styles from "@/app/landing.module.css";
import { DashboardHeroPreview } from "./DashboardHeroPreview";
import { HeroBackground } from "./HeroBackground";

export function HeroSection() {
  return (
    <section className={styles.cinematicHero} aria-labelledby="hero-heading">
      <HeroBackground />

      <div className={styles.container}>
        <div className={styles.heroCenterStack}>
          <span className={styles.eyebrowBadge}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            THE MODERN REAL ESTATE AGENCY PLATFORM
          </span>

          <h1 id="hero-heading" className={styles.cinematicTitle}>
            <span className={styles.titleLight}>Your entire</span>
            <br className={styles.heroMobileBreak} />{" "}
            <span className={styles.heroHighlight}>
              real estate
              <br className={styles.heroDesktopBreak} />{" "}
              business,
            </span>
            <br className={styles.heroMobileBreak} />{" "}
            <span className={styles.titleLight}>under one roof.</span>
          </h1>

          <p className={styles.cinematicLead}>
            Manage properties, customer enquiries, agents and deals from one powerful workspace built for modern real estate agencies.
          </p>

          <div className={styles.cinematicActions}>
            <Link href="/register" className={styles.limeButton}>
              Book a Demo
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14m-5-5 5 5-5 5" />
              </svg>
            </Link>
            <a href="#platform" className={styles.glassButton}>
              Explore Platform
            </a>
          </div>

          <p className={styles.cinematicTrust}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3 4.5 6.5v5.8c0 4.9 3.2 8.2 7.5 9.2 4.3-1 7.5-4.3 7.5-9.2V6.5L12 3Z" />
              <path d="m9.2 12.2 2 2 3.8-4" />
            </svg>
            <span>Built for real estate agencies across India.</span>
          </p>
        </div>

        <div className={styles.heroPreviewWrap}>
          <DashboardHeroPreview />
        </div>
      </div>
    </section>
  );
}
