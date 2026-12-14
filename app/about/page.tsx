import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HeroBackground } from "@/components/marketing/HeroBackground";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/MarketingChrome";
import { MotionReveal, MotionStagger } from "@/components/motion";
import { UiIcon } from "@/components/ui-icon";
import { currentUser } from "@/lib/auth";
import { DEMO_MODE } from "@/lib/demo/config";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  buildWebPageSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";
import { BUSINESS_EMAIL, SITE_NAME } from "@/lib/site-config";
import styles from "@/app/landing.module.css";

const ABOUT_TITLE = "About NammaBhoomi | Real Estate Platform & Agency OS";
const ABOUT_DESCRIPTION =
  "Learn about NammaBhoomi (ನಮ್ಮ ಭೂಮಿ): uniting public property discovery across Karnataka with a Real Estate Agency Operating System — Your Agency. Your Properties. Your Digital Workspace.";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  path: "/about",
});

const PILLARS = [
  {
    tag: "Agency OS",
    title: "Dedicated Agency Workspaces",
    body: "Approved agencies manage listings, customer enquiries, public shareable catalogues, QR intake forms, team roles, deal records, and loan request pipelines inside tenant-isolated workspaces.",
    icon: "agencies" as const,
  },
  {
    tag: "Storefronts",
    title: "Branded Catalog & Discovery",
    body: "Agencies publish customer-visible residential, commercial, and land properties to branded storefronts searchable by intent, category, bedrooms, price range, and neighbourhood map.",
    icon: "home" as const,
  },
  {
    tag: "Education & Tools",
    title: "Regional Legal & Finance Guides",
    body: "Plain-language Karnataka property guides (Bhoomi, Kaveri EC, Khata, e-Aasthi, K-RERA) paired with interactive EMI, stamp duty, affordability, and area conversion calculators.",
    icon: "document" as const,
  },
] as const;

export default async function AboutPage() {
  let isAuthenticated = false;
  if (!DEMO_MODE) {
    try {
      const user = await currentUser();
      isAuthenticated = Boolean(user);
    } catch {
      isAuthenticated = false;
    }
  }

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
    <div className={styles.nbLanding} id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <MarketingHeader
        activeRoute="/about"
        isAuthenticated={isAuthenticated}
        workspaceHref="/dashboard"
        demoMode={DEMO_MODE}
      />

      <main id="main-content" tabIndex={-1}>
        {/* Hero */}
        <section className={styles.aboutHeroSection} aria-labelledby="about-hero-heading">
          <HeroBackground />
          <div className={styles.container}>
            <div className={styles.heroCenterStack}>
              <nav className={styles.aboutBreadcrumb} aria-label="Breadcrumb">
                <Link href="/">Home</Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page">About Us</span>
              </nav>

              <span className={styles.eyebrowBadge}>
                <span className={styles.eyebrowDot} aria-hidden="true" />
                ABOUT {SITE_NAME.toUpperCase()} · ನಮ್ಮ ಭೂಮಿ
              </span>

              <h1 id="about-hero-heading" className={styles.cinematicTitle}>
                <span className={styles.titleLight}>Clarity in real estate </span>
                <span className={styles.heroHighlight}>operations &amp; discovery.</span>
              </h1>

              <p className={styles.cinematicLead}>
                {SITE_NAME} equips real estate agencies across Karnataka and India with a modern agency management workspace while keeping public property discovery structured, transparent, and direct.
              </p>

              <div className={styles.cinematicActions}>
                <Link href="/#book-demo" className={styles.limeButton}>
                  Book a Demo
                  <UiIcon name="arrowRight" size={16} />
                </Link>
                <Link href="/features" className={styles.glassButton}>
                  Explore Agency OS
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Our Story */}
        <section className={styles.sectionPad} style={{ paddingTop: 28 }} aria-labelledby="story-heading">
          <div className={styles.container}>
            <MotionReveal>
              <div className={styles.aboutSplit}>
                <div className={styles.aboutImageFrame}>
                  <Image
                    src="/images/architecture.jpg"
                    alt="Contemporary residence architecture on NammaBhoomi"
                    fill
                    sizes="(max-width: 900px) 100vw, 48vw"
                    priority
                  />
                  <div className={styles.aboutImageOverlay}>
                    <strong>Built for Indian Real Estate Teams</strong>
                    <span>Bengaluru, Mysuru, Karnataka &amp; regional brokerages</span>
                  </div>
                </div>

                <div className={`${styles.glassCard} ${styles.aboutCopyPanel}`}>
                  <span className={styles.eyebrowBadge} style={{ width: "fit-content" }}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    OUR STORY
                  </span>
                  <h2 id="story-heading">
                    Built around how property decisions <span className={styles.sectionTitleEm}>actually happen.</span>
                  </h2>
                  <p>
                    Managing or discovering land and homes often breaks down between scattered spreadsheets, unverified forwarded brochures, and confusing paperwork. {SITE_NAME} was created to give both professional real estate agencies and property seekers one calm, structured environment.
                  </p>
                  <p>
                    Instead of reselling enquiries to dozens of competing brokers, our platform keeps every approved agency&apos;s workspace isolated and routes customer enquiries directly to the agency representing that listing.
                  </p>
                </div>
              </div>
            </MotionReveal>
          </div>
        </section>

        {/* Mission & Vision */}
        <section className={`${styles.sectionPad} ${styles.bandSurface}`} aria-label="Mission and vision">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeaderCenter}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  PURPOSE
                </span>
                <h2 className={styles.sectionTitle}>
                  Designed for trust, <span className={styles.sectionTitleEm}>accountability, and clarity.</span>
                </h2>
              </header>
            </MotionReveal>

            <MotionStagger className={styles.twoColGrid} itemClassName={styles.gridCardSlot}>
              <article className={`${styles.glassCard} ${styles.glassCardHover} ${styles.featureCard}`}>
                <div className={styles.featureCardHeader}>
                  <span className={styles.featureIconBox}>
                    <UiIcon name="home" size={20} />
                  </span>
                  <span className={styles.featureAvailability}>Mission</span>
                </div>
                <div className={styles.featureCardContent}>
                  <h3>Empower organised agency operations</h3>
                  <p>
                    Equip real estate teams with clean inventory controls, structured CRM pipelines, role-scoped collaboration, and direct customer storefronts paired with plain-language Karnataka property guides.
                  </p>
                </div>
              </article>

              <article className={`${styles.glassCard} ${styles.glassCardHover} ${styles.featureCard}`}>
                <div className={styles.featureCardHeader}>
                  <span className={styles.featureIconBox}>
                    <UiIcon name="check" size={20} />
                  </span>
                  <span className={styles.featureAvailability}>Vision</span>
                </div>
                <div className={styles.featureCardContent}>
                  <h3>Raise the standard for agency transparency</h3>
                  <p>
                    Build a software ecosystem where agency onboarding starts with RERA documentation, listing specifications are structured upfront, and buyers always know what requires independent legal verification.
                  </p>
                </div>
              </article>
            </MotionStagger>
          </div>
        </section>

        {/* What We Do */}
        <section className={styles.sectionPad} aria-labelledby="what-we-do-heading">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  WHAT WE DO
                </span>
                <h2 id="what-we-do-heading" className={styles.sectionTitle}>
                  One platform uniting <span className={styles.sectionTitleEm}>operations and storefronts.</span>
                </h2>
              </header>
            </MotionReveal>

            <MotionStagger className={styles.threeColGrid} itemClassName={styles.gridCardSlot}>
              {PILLARS.map((item) => (
                <article key={item.title} className={`${styles.glassCard} ${styles.glassCardHover} ${styles.featureCard}`}>
                  <div className={styles.featureCardHeader}>
                    <span className={styles.featureIconBox}>
                      <UiIcon name={item.icon} size={20} />
                    </span>
                    <span className={styles.featureAvailability}>{item.tag}</span>
                  </div>
                  <div className={styles.featureCardContent}>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </div>
                </article>
              ))}
            </MotionStagger>
          </div>
        </section>

        {/* Approach & Transparency */}
        <section className={`${styles.sectionPad} ${styles.bandSurface}`} aria-label="Approach and transparency">
          <div className={styles.container}>
            <MotionReveal>
              <div className={styles.aboutSplit}>
                <div className={`${styles.glassCard} ${styles.aboutCopyPanel}`}>
                  <span className={styles.eyebrowBadge} style={{ width: "fit-content" }}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    APPROACH &amp; TRANSPARENCY
                  </span>
                  <h2>
                    Honest boundaries on <span className={styles.sectionTitleEm}>verification.</span>
                  </h2>
                  <p>
                    Property decisions demand scannable facts—carpet versus super built-up area, road width, facing, deposit terms, and clear disclosure cues—without distracting portal clutter.
                  </p>
                  <p>
                    {SITE_NAME} reviews agency onboarding submissions and moderates listing standards, while never claiming to guarantee legal title on behalf of third-party sellers. We encourage buyers to verify original deeds, K-RERA, and EC records independently and report concerns through our{" "}
                    <Link href="/safety" style={{ color: "var(--lp-text)", fontWeight: 600, textDecoration: "underline" }}>
                      Safety Center
                    </Link>
                    .
                  </p>
                </div>

                <div className={styles.aboutImageFrame}>
                  <Image
                    src="/images/interior.jpg"
                    alt="Minimal warm architectural interior space"
                    fill
                    sizes="(max-width: 900px) 100vw, 48vw"
                  />
                  <div className={styles.aboutImageOverlay}>
                    <strong>Tenant-Isolated Data Boundaries</strong>
                    <span>Owner contacts &amp; internal CRM notes stay strictly private</span>
                  </div>
                </div>
              </div>
            </MotionReveal>
          </div>
        </section>

        {/* Closing CTA Band */}
        <section className={styles.sectionPad} aria-label="Connect with NammaBhoomi">
          <div className={styles.container}>
            <MotionReveal>
              <div className={`${styles.glassCard} ${styles.aboutCtaBand}`}>
                <div style={{ maxWidth: "58ch", display: "grid", gap: 8 }}>
                  <span className={styles.eyebrowBadge} style={{ width: "fit-content" }}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    WORK WITH US
                  </span>
                  <h2 className={styles.sectionTitle} style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
                    Questions, feedback, or <span className={styles.sectionTitleEm}>agency onboarding?</span>
                  </h2>
                  <p className={styles.sectionLead} style={{ fontSize: 14.5 }}>
                    Book a personal walkthrough of NammaBhoomi, apply for an agency workspace, or reach out to our team directly.
                  </p>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  <Link href="/#book-demo" className={styles.limeButton}>
                    Book a Demo <UiIcon name="arrowRight" size={16} />
                  </Link>
                  <Link href="/register" className={styles.glassButton}>
                    Register Agency
                  </Link>
                  <Link href="/contact" className={styles.glassButton}>
                    Contact Us
                  </Link>
                </div>
              </div>
            </MotionReveal>
          </div>
        </section>
      </main>

      <MarketingFooter year={new Date().getFullYear()} businessEmail={BUSINESS_EMAIL} />
    </div>
  );
}
