import Link from "next/link";
import { HeroBackground } from "./HeroBackground";
import { DashboardHeroPreview } from "./DashboardHeroPreview";
import styles from "@/app/landing.module.css";

export function HeroSection({
  isAuthenticated = false,
  workspaceHref = "/dashboard",
}: {
  isAuthenticated?: boolean;
  workspaceHref?: string;
}) {
  return (
    <section className={styles.cinematicHero} aria-labelledby="hero-heading">
      <HeroBackground />

      <div className={styles.container}>
        <div className={styles.heroCenterStack}>
          <span className={styles.eyebrowBadge}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            NAMMABHOOMI — REAL ESTATE AGENCY OPERATING SYSTEM
          </span>

          <h1 id="hero-heading" className={styles.cinematicTitle}>
            <span className={styles.titleLight}>Run Your Real Estate</span>
            <br />
            <span className={styles.titleStrong}>
              <span className={styles.heroHighlight}>Business Smarter.</span>
            </span>
          </h1>

          <p className={styles.cinematicLead}>
            Manage properties, customers, agents, deals and WhatsApp enquiries from one powerful workspace, with AI helping your agency work faster.
          </p>

          <div className={styles.cinematicActions}>
            {isAuthenticated ? (
              <Link href={workspaceHref} className={styles.limeButton}>
                Open Workspace <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <Link href="/register" className={styles.limeButton}>
                Book a Demo <span aria-hidden="true">→</span>
              </Link>
            )}
            <a href="#platform" className={styles.glassButton}>
              Explore Features
            </a>
          </div>

          <p className={styles.cinematicTrust}>
            Everything your real estate agency needs, in one place · Built on real workspace screens shown below
          </p>
        </div>

        <div className={styles.heroPreviewWrap}>
          <DashboardHeroPreview />
        </div>
      </div>
    </section>
  );
}
