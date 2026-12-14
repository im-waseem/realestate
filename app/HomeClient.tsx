"use client";

import Link from "next/link";
import { MotionReveal, MotionStagger } from "@/components/motion";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import {
  AgencyStorefrontPreview,
  EnquiryCrmPreview,
  HeroDashboardPreview,
  PropertyManagementPreview,
  ReportsInsightsPreview,
  TeamManagementPreview,
} from "@/components/landing/ShowcasePreviews";
import { DemoBookingForm } from "@/components/landing/DemoBookingForm";
import { HeroSection } from "@/components/marketing/HeroSection";
import { AgencyCoreCards } from "@/components/marketing/AgencyCoreCards";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/MarketingChrome";
import styles from "./landing.module.css";

type LandingIconName =
  | UiIconName
  | "qr"
  | "whatsapp"
  | "calculator"
  | "shield"
  | "lock"
  | "sparkles"
  | "globe"
  | "eyeOff"
  | "userCheck";

function LandingIcon({ name, size = 18 }: { name: LandingIconName; size?: number }) {
  if (
    name === "qr" ||
    name === "whatsapp" ||
    name === "calculator" ||
    name === "shield" ||
    name === "lock" ||
    name === "sparkles" ||
    name === "globe" ||
    name === "eyeOff" ||
    name === "userCheck"
  ) {
    const paths: Record<
      "qr" | "whatsapp" | "calculator" | "shield" | "lock" | "sparkles" | "globe" | "eyeOff" | "userCheck",
      React.ReactNode
    > = {
      qr: (
        <>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z" />
        </>
      ),
      whatsapp: (
        <>
          <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20l1.2-5.2A8.5 8.5 0 1 1 21 11.5Z" />
          <path d="M9.5 9.2c.2-.4.4-.4.7-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.5c-.1.1-.2.3-.1.5.4.8 1.2 1.6 2 2 .2.1.4 0 .5-.1l.6-.6c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5v.5c0 .3-.1.6-.5.8-.6.4-1.5.5-2.6.1-1.9-.7-4-2.8-4.7-4.7-.4-1.1-.3-2 .1-2.6Z" />
        </>
      ),
      calculator: (
        <>
          <rect x="5" y="3" width="14" height="18" rx="2.5" />
          <path d="M8.5 7.5h7M8.5 12h1.5M12 12h1.5M15.5 12h.5M8.5 15.5h1.5M12 15.5h1.5M15.5 15.5h.5" />
        </>
      ),
      shield: (
        <>
          <path d="M12 3 4.5 6.5v5.8c0 4.9 3.2 8.2 7.5 9.2 4.3-1 7.5-4.3 7.5-9.2V6.5L12 3Z" />
          <path d="m9.2 12.2 2 2 3.8-4" />
        </>
      ),
      lock: (
        <>
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </>
      ),
      sparkles: (
        <>
          <path d="m12 3 1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3Z" />
          <path d="M19 16l.8 1.7L21.5 18.5l-1.7.8L19 21l-.8-1.7-1.7-.8 1.7-.8L19 16Z" />
        </>
      ),
      globe: (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8M3.6 15h16.8" />
          <path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
        </>
      ),
      eyeOff: (
        <>
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.2 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.8 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <path d="m2 2 20 20" />
        </>
      ),
      userCheck: (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="3.5" />
          <path d="m16 11 2 2 4-4" />
        </>
      ),
    };
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        {paths[name]}
      </svg>
    );
  }
  return <UiIcon name={name} size={size} />;
}

const SHOWCASE_SECTIONS = [
  {
    id: "showcase-dashboard",
    eyebrow: "01 · AGENCY DASHBOARD",
    headline: "Your entire agency at a glance.",
    description:
      "Understand your agency's activity, property inventory, enquiries and team performance from one central dashboard.",
    points: [
      "Live KPI cards for total inventory, open enquiries, active deals, and tracked commissions",
      "Interactive property & enquiry trend charts across configurable date ranges",
      "Lead pipeline stage breakdown and recent customer enquiry feed",
      "Workspace activity log keeping owners and admins aligned",
    ],
    href: "/features",
    cta: "Explore Agency OS",
    reversed: false,
    renderVisual: () => <HeroDashboardPreview compact />,
  },
  {
    id: "showcase-properties",
    eyebrow: "02 · PROPERTY MANAGEMENT",
    headline: "Every property, organised.",
    description:
      "Manage your agency's sale, rent and lease inventory with structured property details and publishing controls.",
    points: [
      "Structured specs for residential, commercial, and land properties",
      "Status workflows across draft, active/published, sold, and rented",
      "Photos, floor plans, PIN code coordinates, and Karnataka document readiness fields",
      "Explicit publish/unpublish controls with bulk Excel import and export",
    ],
    href: "/features/property-management",
    cta: "Explore Property Inventory",
    reversed: true,
    renderVisual: () => <PropertyManagementPreview />,
  },
  {
    id: "showcase-crm",
    eyebrow: "03 · ENQUIRY CRM",
    headline: "Never lose track of a customer enquiry.",
    description:
      "Manage enquiries from first contact to site visit, negotiation and final closure.",
    points: [
      "Six structured pipeline stages: New, Contacted, Visit scheduled, Negotiating, Closed, and Lost",
      "Agent assignment and internal follow-up notes per customer enquiry",
      "Capture website, branded storefront, QR, walk-in, phone, and referral enquiries",
      "Leads stay inside your agency workspace and are never shared with competing brokers",
    ],
    href: "/features/real-estate-crm",
    cta: "Explore Enquiry CRM",
    reversed: false,
    renderVisual: () => <EnquiryCrmPreview />,
  },
  {
    id: "showcase-team",
    eyebrow: "04 · TEAM MANAGEMENT",
    headline: "Keep your entire team connected.",
    description:
      "Organise agents, manage assignments and maintain visibility across agency operations.",
    points: [
      "Invite and manage agents under your approved agency workspace",
      "Assign enquiries and monitor follow-up ownership cleanly",
      "Role-scoped access distinguishing agency administrators from field agents",
      "Pause or update staff accounts immediately when team rosters change",
    ],
    href: "/features/real-estate-crm",
    cta: "See Team Workflows",
    reversed: true,
    renderVisual: () => <TeamManagementPreview />,
  },
  {
    id: "showcase-storefront",
    eyebrow: "05 · AGENCY STOREFRONT",
    headline: "Your agency. Your brand. Your online presence.",
    description:
      "Give your agency a branded public catalogue that customers can access and share.",
    points: [
      "Dedicated public URL with your agency logo, tagline, colours, and RERA disclosure",
      "Filterable customer property catalogue with grid and neighbourhood map views",
      "Direct enquiry capture routed straight back into your agency CRM",
      "Built-in scannable QR code synced automatically with live inventory",
    ],
    href: "/features/agency-website",
    cta: "Explore Agency Storefronts",
    reversed: false,
    renderVisual: () => <AgencyStorefrontPreview />,
  },
  {
    id: "showcase-insights",
    eyebrow: "06 · REPORTS & INSIGHTS",
    headline: "Make better decisions with business insights.",
    description:
      "Understand your agency's activity and track deals, enquiries and team performance.",
    points: [
      "Six-month grouped activity view comparing new listings, enquiries, and closed deals",
      "Property and enquiry status breakdowns derived directly from saved workspace records",
      "Deal register tracking agreed values, commission earned, and received payouts",
      "One-click multi-sheet Excel (.xlsx) workbook export for reporting and audits",
    ],
    href: "/features/commission-management",
    cta: "Explore Deals & Insights",
    reversed: true,
    renderVisual: () => <ReportsInsightsPreview />,
  },
] as const;

const FEATURES = [
  {
    title: "Property Inventory",
    description: "Organise properties for sale, rent and lease with structured specs, photos, and status controls.",
    icon: "home" as LandingIconName,
    availability: "Core workspace",
  },
  {
    title: "Enquiry CRM",
    description: "Track customer conversations and enquiry progress from new lead to site visit and closure.",
    icon: "leads" as LandingIconName,
    availability: "Core workspace",
  },
  {
    title: "Team Management",
    description: "Manage agency agents, account status, and customer enquiry assignments in one place.",
    icon: "team" as LandingIconName,
    availability: "Core workspace",
  },
  {
    title: "Deal Tracking",
    description: "Track negotiations, closed sale and rental deals, and agency commission records.",
    icon: "orders" as LandingIconName,
    availability: "Core workspace",
  },
  {
    title: "Branded Agency Storefront",
    description: "Create a professional public agency catalogue with your own branding, map, and enquiry form.",
    icon: "agencies" as LandingIconName,
    availability: "Core workspace",
  },
  {
    title: "QR Property Sharing",
    description: "Share live agency catalogues and property details via scannable QR codes without stale PDFs.",
    icon: "qr" as LandingIconName,
    availability: "Core workspace",
  },
  {
    title: "Reports & Analytics",
    description: "Understand workspace activity across properties, enquiries, and deals with Excel export.",
    icon: "chart" as LandingIconName,
    availability: "Core workspace",
  },
  {
    title: "WhatsApp Integration",
    description: "Connect agency communication through WhatsApp where the integration is enabled and configured.",
    icon: "whatsapp" as LandingIconName,
    availability: "When enabled",
  },
  {
    title: "Property Financial Tools",
    description: "Use built-in EMI, stamp duty, rental yield, area conversion, and property comparison tools.",
    icon: "calculator" as LandingIconName,
    availability: "Workspace toolset",
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    num: "01",
    title: "Register your agency",
    description: "Submit your agency details, RERA credentials, and request workspace access on NammaBhoomi.",
    icon: "document" as LandingIconName,
  },
  {
    num: "02",
    title: "Complete verification",
    description: "Our team verifies your agency submission and activates your workspace upon approval.",
    icon: "shield" as LandingIconName,
  },
  {
    num: "03",
    title: "Manage your business",
    description: "Organise properties, enquiries, agents, deals, and your storefront from one workspace.",
    icon: "overview" as LandingIconName,
  },
] as const;

const AGENCY_ROLES = [
  {
    role: "Leadership",
    title: "Agency Owners",
    description:
      "Get clear visibility into property inventory, customer enquiries, agent activity, closed deals, and overall agency operations.",
    capabilities: [
      "Overview dashboard with period trends",
      "Commission & deal register visibility",
      "Storefront branding & RERA presentation",
    ],
  },
  {
    role: "Operations",
    title: "Agency Administrators",
    description:
      "Manage inventory, storefront publishing, team onboarding, agent assignments, and incoming customer enquiries.",
    capabilities: [
      "Add, activate, or pause agent accounts",
      "Control public vs. private property visibility",
      "Configure QR sharing and optional integrations",
    ],
  },
  {
    role: "Field & Sales",
    title: "Real Estate Agents",
    description:
      "Work with agency properties, follow up on assigned customer enquiries, schedule site visits, and update pipeline progress.",
    capabilities: [
      "Update enquiry stages and internal notes",
      "Log walk-in, phone, and referral leads",
      "Share live property links with clients",
    ],
  },
] as const;

const TRUST_PRINCIPLES: readonly {
  title: string;
  body: string;
  icon: LandingIconName;
}[] = [
  {
    title: "Agency data is isolated",
    body: "Row-level tenant isolation separates your properties, enquiries, deals, and team records from other agencies.",
    icon: "shield",
  },
  {
    title: "Property inventory is private by default",
    body: "Listings added to your workspace remain internal until your team chooses to publish them.",
    icon: "lock",
  },
  {
    title: "Public publishing is agency-controlled",
    body: "You decide which listings appear on your branded storefront and can unpublish or mark them sold anytime.",
    icon: "globe",
  },
  {
    title: "Private owner contacts stay hidden",
    body: "Customer-facing property pages never expose private owner phone numbers, emails, or exact internal addresses.",
    icon: "eyeOff",
  },
  {
    title: "Role-based workspace permissions",
    body: "Distinct agency administrator and agent permissions protect sensitive settings, staff access, and operations.",
    icon: "userCheck",
  },
];

export default function HomeClient({
  year,
  businessEmail,
  isAuthenticated = false,
  workspaceHref = "/dashboard",
  demoMode = false,
}: {
  year: number;
  businessEmail: string;
  isAuthenticated?: boolean;
  workspaceHref?: string;
  demoMode?: boolean;
}) {
  return (
    <div className={styles.nbLanding} id="top">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <MarketingHeader
        isHome
        isAuthenticated={isAuthenticated}
        workspaceHref={workspaceHref}
        demoMode={demoMode}
      />

      <main id="main-content" tabIndex={-1}>
        {/* SECTIONS 4 - 7: CINEMATIC HERO WITH 4-LAYER BACKGROUND & WIDE DASHBOARD PREVIEW */}
        <HeroSection />

        {/* SECTION 8: SMOOTH TRANSITION — EVERYTHING YOUR AGENCY NEEDS TO OPERATE SMARTER */}
        <AgencyCoreCards />

        {/* SECTION 6: PRODUCT SHOWCASE (A - F) */}
        <section id="platform" className={styles.sectionPad} aria-labelledby="platform-heading">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  THE WORKSPACE
                </span>
                <h2 id="platform-heading" className={styles.sectionTitle}>
                  One connected operating system for <span className={styles.sectionTitleEm}>every stage of your agency.</span>
                </h2>
                <p className={styles.sectionLead}>
                  Replace fragmented spreadsheets, chat threads, and disconnected portals with structured tools built specifically for Indian real estate brokerages.
                </p>
              </header>
            </MotionReveal>

            <div className={styles.showcaseStack}>
              {SHOWCASE_SECTIONS.map((item) => (
                <MotionReveal key={item.id}>
                  <article
                    id={item.id}
                    className={`${styles.showcaseItem} ${item.reversed ? styles.showcaseItemReversed : ""}`}
                  >
                    <div className={styles.showcaseCopy}>
                      <span className={styles.eyebrowBadge}>
                        <span className={styles.eyebrowDot} aria-hidden="true" />
                        {item.eyebrow}
                      </span>
                      <h3>{item.headline}</h3>
                      <p>{item.description}</p>
                      <ul className={styles.showcasePoints}>
                        {item.points.map((point) => (
                          <li key={point}>
                            <span className={styles.pointCheck} aria-hidden="true">
                              <LandingIcon name="check" size={13} />
                            </span>
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                      <Link href={item.href} className={styles.showcaseLink}>
                        <span>{item.cta}</span>
                        <LandingIcon name="arrowRight" size={14} />
                      </Link>
                    </div>

                    <div className={styles.showcaseVisual}>{item.renderVisual()}</div>
                  </article>
                </MotionReveal>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 7: FEATURE GRID */}
        <section id="features" className={`${styles.sectionPad} ${styles.bandSurface}`} aria-labelledby="features-heading">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeaderCenter}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  CAPABILITIES
                </span>
                <h2 id="features-heading" className={styles.sectionTitle}>
                  Purpose-built tools for <span className={styles.sectionTitleEm}>daily agency operations.</span>
                </h2>
                <p className={styles.sectionLead}>
                  Every module connects to your agency&apos;s central inventory and lead pipeline so teams stay aligned without double entry.
                </p>
              </header>
            </MotionReveal>

            <MotionStagger className={styles.featureGrid} itemClassName={styles.gridCardSlot}>
              {FEATURES.map((feature) => (
                <article
                  key={feature.title}
                  className={`${styles.glassCard} ${styles.glassCardHover} ${styles.featureCard}`}
                >
                  <div className={styles.featureCardHeader}>
                    <span className={styles.featureIconBox}>
                      <LandingIcon name={feature.icon} size={20} />
                    </span>
                    <span className={styles.featureAvailability}>{feature.availability}</span>
                  </div>
                  <div className={styles.featureCardContent}>
                    <h3>{feature.title}</h3>
                    <p>{feature.description}</p>
                  </div>
                </article>
              ))}
            </MotionStagger>
          </div>
        </section>

        {/* SECTION 8: HOW IT WORKS */}
        <section id="how-it-works" className={styles.sectionPad} aria-labelledby="how-heading">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeaderCenter}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  ONBOARDING FLOW
                </span>
                <h2 id="how-heading" className={styles.sectionTitle}>
                  From registration to an <span className={styles.sectionTitleEm}>active agency workspace.</span>
                </h2>
                <p className={styles.sectionLead}>
                  Agencies are reviewed before workspace activation to keep public catalogues verified and trustworthy.
                </p>
              </header>
            </MotionReveal>

            <div className={styles.stepsWrapper}>
              {HOW_IT_WORKS_STEPS.map((step) => (
                <article key={step.num} className={`${styles.glassCard} ${styles.glassCardHover} ${styles.stepCard}`}>
                  <div className={styles.stepTopRow}>
                    <span className={styles.stepNumBadge}>STEP {step.num}</span>
                    <span className={styles.stepIconCircle}>
                      <LandingIcon name={step.icon} size={17} />
                    </span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </article>
              ))}
            </div>

            <div className={`${styles.glassCard} ${styles.trialCalloutBanner}`}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className={styles.featureIconBox}>
                  <LandingIcon name="sparkles" size={18} />
                </span>
                <div>
                  <strong style={{ display: "block", fontSize: 15 }}>
                    Your 30-day free trial begins only after agency approval
                  </strong>
                  <span style={{ fontSize: 13.5, color: "var(--lp-text-secondary)" }}>
                    Take time during verification without losing trial days — explore the workspace once approved.
                  </span>
                </div>
              </div>
              <Link href="/register" className={styles.glassButton}>
                Request Agency Access <LandingIcon name="arrowRight" size={14} />
              </Link>
            </div>
          </div>
        </section>

        {/* SECTION 9: BUILT FOR REAL ESTATE AGENCIES */}
        <section id="for-agencies" className={`${styles.sectionPad} ${styles.bandSurface}`} aria-labelledby="roles-heading">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  BUILT FOR AGENCIES
                </span>
                <h2 id="roles-heading" className={styles.sectionTitle}>
                  Everything your real estate agency needs to <span className={styles.sectionTitleEm}>stay organised.</span>
                </h2>
                <p className={styles.sectionLead}>
                  Role-aware tools give owners, administrators, and agents the exact visibility they need without clutter.
                </p>
              </header>
            </MotionReveal>

            <MotionStagger className={styles.threeColGrid} itemClassName={styles.gridCardSlot}>
              {AGENCY_ROLES.map((item) => (
                <article key={item.title} className={`${styles.glassCard} ${styles.glassCardHover} ${styles.roleCard}`}>
                  <span className={styles.roleTag}>{item.role}</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <ul className={styles.roleList} style={{ marginTop: "auto" }}>
                    {item.capabilities.map((cap) => (
                      <li key={cap}>
                        <span className={styles.pointCheck} aria-hidden="true">
                          <LandingIcon name="check" size={12} />
                        </span>
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </MotionStagger>
          </div>
        </section>

        {/* SECTION 10: TRUST AND PRIVACY */}
        <section className={styles.sectionPad} aria-labelledby="trust-heading">
          <div className={styles.container}>
            <MotionReveal>
              <div className={`${styles.glassCard} ${styles.trustPanel}`}>
                <div className={styles.trustGlow} aria-hidden="true" />
                <div style={{ position: "relative", zIndex: 1, display: "grid", gap: 16 }}>
                  <span className={styles.eyebrowBadge} style={{ width: "fit-content" }}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    SECURITY &amp; PRIVACY ARCHITECTURE
                  </span>
                  <h2 id="trust-heading" className={styles.sectionTitle} style={{ margin: 0 }}>
                    Your agency data stays <span className={styles.sectionTitleEm}>under your control.</span>
                  </h2>
                  <p className={styles.sectionLead}>
                    NammaBhoomi is engineered around strict multi-tenant boundaries so your inventory, owner records, and client enquiries remain yours.
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 4 }}>
                    <Link href="/privacy-policy" className={styles.glassButton}>
                      Read Privacy Policy
                    </Link>
                    <Link href="/safety" className={styles.glassButton}>
                      Safety Center
                    </Link>
                  </div>
                </div>

                <div className={styles.trustPointsGrid}>
                  {TRUST_PRINCIPLES.map((principle) => (
                    <div key={principle.title} className={styles.trustPointItem}>
                      <div className={styles.trustPointIcon} aria-hidden="true">
                        <LandingIcon name={principle.icon} size={16} />
                      </div>
                      <div className={styles.trustPointCopy}>
                        <strong>{principle.title}</strong>
                        <span>{principle.body}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </MotionReveal>
          </div>
        </section>

        {/* SECTION 11: FREE TRIAL AND PRICING */}
        <section id="trial" className={`${styles.sectionPad} ${styles.bandSurface}`} aria-labelledby="trial-heading">
          <div className={styles.container}>
            <MotionReveal>
              <div className={styles.trialGrid}>
                <div className={`${styles.glassCard} ${styles.trialMainCard}`}>
                  <span className={styles.eyebrowBadge} style={{ width: "fit-content" }}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    AGENCY LAUNCH OFFER
                  </span>
                  <h2 id="trial-heading" className={styles.trialHeadline}>
                    30 days of free access for approved agencies.
                  </h2>
                  <p className={styles.sectionLead}>
                    Evaluate NammaBhoomi with your real team and inventory before making any plan commitment.
                  </p>
                  <ul className={styles.trialChecklist}>
                    {[
                      "No credit card required",
                      "Trial begins after agency approval",
                      "No automatic paid conversion",
                      "Explore the platform before choosing a paid plan",
                    ].map((point) => (
                      <li key={point}>
                        <span className={styles.pointCheck} aria-hidden="true">
                          <LandingIcon name="check" size={13} />
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 12, paddingTop: 6 }}>
                    <Link href="/register" className={styles.limeButton}>
                      Book a Demo <LandingIcon name="arrowRight" size={16} />
                    </Link>
                    <Link href="/register" className={styles.glassButton}>
                      Request Agency Access
                    </Link>
                  </div>
                </div>

                <aside className={`${styles.glassCard} ${styles.pricingSideCard}`} aria-label="Pricing information">
                  <div style={{ display: "grid", gap: 12 }}>
                    <span className={styles.eyebrowBadge} style={{ width: "fit-content" }}>
                      PLANS &amp; PRICING
                    </span>
                    <h3
                      style={{
                        margin: 0,
                        fontFamily: "var(--font-manrope), var(--font-body), sans-serif",
                        fontSize: 26,
                        fontWeight: 600,
                        letterSpacing: "-0.02em",
                      }}
                    >
                      Contact us for pricing.
                    </h3>
                    <p className={styles.sectionLead} style={{ fontSize: 14.5 }}>
                      Speak with our team during your demo walkthrough to discuss workspace requirements for your brokerage size and enabled modules.
                    </p>
                  </div>
                  <div
                    style={{
                      padding: "14px 16px",
                      borderRadius: 14,
                      background: "var(--lp-chip-bg)",
                      border: "1px solid var(--lp-glass-border)",
                      fontSize: 13,
                      color: "var(--lp-text-secondary)",
                    }}
                  >
                    Questions? Write directly to{" "}
                    <a
                      href={`mailto:${businessEmail}`}
                      style={{ color: "var(--lp-text)", fontWeight: 600, textDecoration: "underline" }}
                    >
                      {businessEmail}
                    </a>
                  </div>
                </aside>
              </div>
            </MotionReveal>
          </div>
        </section>

        {/* SECTION 12: BOOK A DEMO — MAIN CONVERSION SECTION */}
        <section id="book-demo" className={styles.sectionPad} aria-labelledby="demo-heading">
          <div className={styles.container}>
            <MotionReveal>
              <div className={styles.demoSectionGrid}>
                <div style={{ display: "grid", gap: 18 }}>
                  <span className={styles.eyebrowBadge} style={{ width: "fit-content" }}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    BOOK A PERSONAL WALKTHROUGH
                  </span>
                  <h2 id="demo-heading" className={styles.sectionTitle} style={{ margin: 0 }}>
                    See how your agency can <span className={styles.sectionTitleEm}>work smarter.</span>
                  </h2>
                  <p className={styles.sectionLead}>
                    Get a personal walkthrough of NammaBhoomi and discover a simpler way to manage your real estate business.
                  </p>

                  <div className={`${styles.glassCard}`} style={{ padding: 20, display: "grid", gap: 10 }}>
                    <strong style={{ fontSize: 14.5 }}>What we cover in the walkthrough:</strong>
                    <ul className={styles.showcasePoints} style={{ margin: 0 }}>
                      {[
                        "Setting up private property inventory & Excel imports",
                        "Routing public & walk-in enquiries into your CRM stages",
                        "Publishing your branded agency storefront and QR catalogue",
                        "Team roles, permissions, and 30-day free trial onboarding",
                      ].map((bullet) => (
                        <li key={bullet}>
                          <span className={styles.pointCheck} aria-hidden="true">
                            <LandingIcon name="check" size={12} />
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <DemoBookingForm />
              </div>
            </MotionReveal>
          </div>
        </section>
      </main>

      <MarketingFooter year={year} businessEmail={businessEmail} isHome />
    </div>
  );
}
