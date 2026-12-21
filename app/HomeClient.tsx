"use client";

import Link from "next/link";
import { MotionReveal, MotionStagger } from "@/components/motion";
import { DemoBookingForm } from "@/components/landing/DemoBookingForm";
import {
  AiAssistantShowcaseSection,
  ShowcaseGallerySection,
} from "@/components/landing/ProductShowcaseBlocks";
import { HeroSection } from "@/components/marketing/HeroSection";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/MarketingChrome";
import styles from "./landing.module.css";

const WORKSPACE_JUMP_LINKS = [
  { href: "#platform", label: "Overview" },
  { href: "#showcase-properties", label: "Properties" },
  { href: "#showcase-crm", label: "Enquiry CRM" },
  { href: "#ai-assistant", label: "AI Assistant" },
  { href: "#whatsapp", label: "WhatsApp Inbox" },
  { href: "#deals", label: "Deals & Commissions" },
  { href: "#showcase-team", label: "Team & Services" },
  { href: "#storefront", label: "Website Studio" },
  { href: "#qr-marketing", label: "QR Poster Studio" },
  { href: "#ai-setup", label: "AI Business Setup" },
] as const;

const CAPABILITY_PILLARS = [
  {
    eyebrow: "Inventory & Storefront",
    title: "Structured Property Catalogue",
    description:
      "Manage residential, commercial, plotted, and rental listings with draft approvals, location coordinates, and public catalogue controls.",
    href: "/features/property-management",
    cta: "Inventory workflow",
  },
  {
    eyebrow: "Customer Operations",
    title: "Tenant-Isolated Enquiry CRM",
    description:
      "Capture enquiries from your public storefront, QR scans, WhatsApp handoffs, and walk-ins inside a 6-stage sales pipeline.",
    href: "/features/real-estate-crm",
    cta: "Enquiry CRM workflow",
  },
  {
    eyebrow: "Team Execution",
    title: "Agent Roles & Closures",
    description:
      "Assign leads cleanly across agents, log property deals, track earned versus received commissions, and keep admin controls restricted.",
    href: "/features",
    cta: "All Agency OS modules",
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Set Up Your Agency Workspace",
    description:
      "Onboard your agency profile in minutes—enter details manually or import from a brochure PDF, spreadsheet, or public website before approving.",
  },
  {
    step: "02",
    title: "Add Inventory & Invite Agents",
    description:
      "Publish verified sale, rent, and lease listings to your storefront while keeping owner details inside your isolated tenant workspace.",
  },
  {
    step: "03",
    title: "Capture Leads, Assist with AI & Close",
    description:
      "Route enquiries across your 6-stage CRM, enable AI enquiry replies and follow-up suggestions, connect WhatsApp, and track commissions cleanly.",
  },
] as const;

const AGENCY_ROLES = [
  {
    tag: "Agency Admin",
    title: "Full Operational Control",
    description:
      "Agency administrators configure the brand storefront, invite agents, manage AI Assistant settings, and connect WhatsApp providers.",
    points: [
      "Invite & deactivate agency team members",
      "Configure AI Assistant identity, knowledge & approvals",
      "Connect supported WhatsApp Business providers",
      "Approve properties, deals & commission records",
    ],
  },
  {
    tag: "Real Estate Agents",
    title: "Focused Sales Execution",
    description:
      "Agents work inside an uncluttered view focused on assigned enquiries, scheduled site visits, matching listings, and active deal closures.",
    points: [
      "Manage assigned enquiries & follow-up dates",
      "Share public property pages & QR links quickly",
      "Accept handed-off WhatsApp conversations",
      "Log bookings, closures & commission status",
    ],
  },
  {
    tag: "Security & Isolation",
    title: "Strict Tenant Boundaries",
    description:
      "Every property, lead note, AI conversation, and deal belongs strictly to your agency with role-based permissions and masked phone safeguards.",
    points: [
      "Row-level tenant data isolation across workspaces",
      "Privacy-aware WhatsApp inbox storage & opt-out flags",
      "Human-in-the-loop review before saving AI imports",
      "Role-restricted administrative settings & logs",
    ],
  },
] as const;

export function HomeClient({
  year,
  businessEmail,
  isAuthenticated,
  workspaceHref,
  demoMode,
}: {
  year: number;
  businessEmail: string;
  isAuthenticated: boolean;
  workspaceHref: string;
  demoMode: boolean;
}) {
  return (
    <div className={styles.nbLanding} id="top">
      <div className={styles.ambientBackdrop} aria-hidden="true">
        <div className={styles.ambientOrbTop} />
        <div className={styles.ambientOrbLeft} />
        <div className={styles.ambientGrid} />
      </div>

      <MarketingHeader
        isHome
        isAuthenticated={isAuthenticated}
        workspaceHref={workspaceHref}
        demoMode={demoMode}
      />

      <main id="main-content" tabIndex={-1}>
        {/* SECTION 1 — HERO */}
        <HeroSection isAuthenticated={isAuthenticated} workspaceHref={workspaceHref} />

        {/* VALUE PROPOSITION ANCHOR STRIP */}
        <div className={styles.platformAnchorStrip}>
          <div className={styles.container}>
            <div className={`${styles.glassCard} ${styles.platformAnchorBox}`}>
              <p className={styles.platformAnchorLead}>
                NammaBhoomi — Everything Your Real Estate Agency Needs, in One Place.
              </p>
              <nav className={styles.platformAnchorPills} aria-label="Product showcase sections">
                {WORKSPACE_JUMP_LINKS.map((item) => (
                  <a key={item.href} href={item.href} className={styles.platformAnchorPill}>
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>
          </div>
        </div>

        {/* SECTION 2 — ONE DASHBOARD. YOUR ENTIRE AGENCY */}
        <ShowcaseGallerySection
          id="platform"
          eyebrow="WORKSPACE OVERVIEW"
          title="One Dashboard."
          titleAccent="Your Entire Agency."
          description="Monitor live agency activity across listings, customer enquiries, team capacity, and commissions from a single executive screen."
          points={[
            "Monitor agency activity and pipeline breakdown at a glance",
            "Track published vs draft properties alongside active enquiries",
            "Spot important follow-ups and deals awaiting human attention",
            "Jump straight into properties, enquiries, team, and AI Studio",
          ]}
          views={[
            {
              id: "dashboard-overview",
              label: "Executive Overview",
              src: "/images/product-showcase/agency-dashboard.png",
              alt: "NammaBhoomi executive dashboard showing property inventory, pipeline summary, and commission totals for UrbanNest Realty",
              width: 1440,
              height: 900,
              url: "nammabhoomi.in/dashboard",
              badge: "UrbanNest Demo",
              caption: "Real-time snapshot of properties (18), published listings (16), active enquiries (20), team size (5), and closed commissions.",
            },
            {
              id: "ai-pulse",
              label: "AI Studio Pulse",
              src: "/images/product-showcase/ai-overview.png",
              alt: "NammaBhoomi AI Studio summary showing active threads, human handoff queue, and pending approvals",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard/ai",
              badge: "AI Overview",
              caption: "Track AI conversation threads, human handoff requests, and actions waiting for team approval.",
            },
          ]}
        />

        {/* SECTION 3 — PROPERTY MANAGEMENT */}
        <ShowcaseGallerySection
          id="showcase-properties"
          eyebrow="PROPERTY MANAGEMENT"
          title="Structured inventory built for"
          titleAccent="fast client sharing."
          description="Keep sale, rent, and lease properties organized with accurate pricing, configurations, availability statuses, map locations, and publishing controls."
          points={[
            "Manage residential apartments, villas, plots, rentals, and commercial inventory",
            "Organize property specs, photos, location pins, and private notes cleanly",
            "Track live availability across Published, Pending Review, and Sold listings",
            "Share individual property pages or publish straight to your agency catalogue",
          ]}
          linkHref="/features/property-management"
          linkLabel="Explore property management"
          reversed
          banded
          views={[
            {
              id: "inventory-table",
              label: "Inventory Table",
              src: "/images/product-showcase/property-management.png",
              alt: "NammaBhoomi Property Inventory listing apartments, villas, plots, and commercial spaces with status pills",
              width: 1440,
              height: 900,
              url: "nammabhoomi.in/dashboard/properties",
              badge: "18 Sample Listings",
              caption: "Filter inventory by transaction type, category, locality, and publish status from one clean table.",
            },
            {
              id: "property-detail",
              label: "Property Detail & Map",
              src: "/images/product-showcase/property-detail.png",
              alt: "NammaBhoomi property detail view displaying 3 BHK Whitefield specifications and location pin",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard/properties/urbannest-prop-01",
              badge: "Detail Workspace",
              caption: "Inspect full specifications, pricing, map coordinates, and quick sharing tools for every property.",
            },
          ]}
        />

        {/* SECTION 4 — CUSTOMER & LEAD MANAGEMENT */}
        <ShowcaseGallerySection
          id="showcase-crm"
          eyebrow="CUSTOMER & LEAD CRM"
          title="Capture every enquiry and keep"
          titleAccent="every agent aligned."
          description="Never lose track of buyer budgets, preferred localities, or scheduled site visits across phone, portal, QR, and WhatsApp channels."
          points={[
            "Capture customer enquiries with masked phone safeguards and role visibility",
            "Track lead progress cleanly across New, Contacted, Visit Scheduled, Negotiating, Closed, and Lost",
            "Record customer budget, BHK requirements, locality notes, and next follow-up dates",
            "Assign leads to individual agents and review full conversation context in one modal",
          ]}
          linkHref="/features/real-estate-crm"
          linkLabel="Explore Enquiry CRM"
          views={[
            {
              id: "crm-list",
              label: "Lead Pipeline",
              src: "/images/product-showcase/lead-management.png",
              alt: "NammaBhoomi CRM enquiry list showing lead stages, assigned team members, and masked contact numbers",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard#leads",
              badge: "26 Demo Enquiries",
              caption: "Filter enquiries by stage, assignee, or search term with stage badges and scheduled follow-ups.",
            },
            {
              id: "crm-detail",
              label: "Enquiry Detail",
              src: "/images/product-showcase/lead-detail.png",
              alt: "NammaBhoomi customer enquiry modal displaying buyer requirements, status controls, and follow-up timeline",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard#leads",
              badge: "Customer Record",
              caption: "Open any customer record to review requirements, update pipeline stage, reassign teammates, or log notes.",
            },
          ]}
        />

        {/* SECTION 5 — AI-POWERED REAL ESTATE ASSISTANT (MAJOR SECTION) */}
        <AiAssistantShowcaseSection />

        {/* SECTION 6 — WHATSAPP INTEGRATION */}
        <ShowcaseGallerySection
          id="whatsapp"
          eyebrow="WHATSAPP INTEGRATION & INBOX"
          title="Turn WhatsApp enquiries into"
          titleAccent="structured CRM conversations."
          description="Connect your agency's WhatsApp Business provider, review customer threads in a privacy-aware inbox, let AI draft or reply where enabled, and hand conversations straight to agents."
          points={[
            "Connect supported providers: Meta Cloud API, Interakt, WATI, AiSensy, Gupshup, MSG91, and Gallabox",
            "Manage incoming customer conversations and track consent & opt-out signals",
            "Handle initial property enquiries with AI-assisted replies when enabled",
            "Transfer nuanced negotiations or scheduling directly to an assigned human agent",
          ]}
          note="WhatsApp provider settings are managed by agency administrators. Live messaging and webhook sync activate once an agency connects and verifies one of the supported WhatsApp providers above."
          reversed
          views={[
            {
              id: "wa-inbox",
              label: "Privacy-Aware Inbox",
              src: "/images/product-showcase/whatsapp-inbox.png",
              alt: "NammaBhoomi privacy-aware WhatsApp inbox displaying handoff statuses, linked CRM enquiries, and teammate assignment",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard/marketing/whatsapp/inbox",
              badge: "Handoff & CRM Link",
              caption: "Monitor handoff state (Assigned, Needs Human, Resolved), inspect linked CRM enquiries, and assign teammates.",
            },
            {
              id: "wa-providers",
              label: "Supported Providers",
              src: "/images/product-showcase/whatsapp-integrations.png",
              alt: "NammaBhoomi WhatsApp provider configuration showing Meta Cloud API, Interakt, WATI, AiSensy, Gupshup, MSG91, and Gallabox",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard/settings/integrations/whatsapp",
              badge: "Multi-Provider Setup",
              caption: "Bring your own WhatsApp Business setup via Meta Cloud API or supported Indian BSP partners.",
            },
          ]}
        />

        {/* SECTION 7 — DEALS & FINANCIAL MANAGEMENT */}
        <ShowcaseGallerySection
          id="deals"
          eyebrow="DEALS & FINANCIAL TOOLS"
          title="Track closures, commissions and"
          titleAccent="real estate math cleanly."
          description="Keep booking values, commission rates, earned versus received payouts, and client affordability estimates structured alongside every deal."
          points={[
            "Log property deals linked directly to your listings, customers, and closing agents",
            "Monitor active negotiations, closed deals, and cancelled bookings clearly",
            "Track commission earned versus commission received and source breakdown",
            "Run quick EMI and affordability calculations during client consultations",
          ]}
          banded
          views={[
            {
              id: "deal-register",
              label: "Deals & Commissions",
              src: "/images/product-showcase/deal-management.png",
              alt: "NammaBhoomi deal register showing closed deals, ₹8,21,000 commission earned, ₹6,92,500 received, and payout breakdown",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard#orders",
              badge: "Deal Register",
              caption: "Clear visibility into closed bookings, commission totals earned vs received, and lead source contribution.",
            },
            {
              id: "finance-calculators",
              label: "Finance Tools",
              src: "/images/product-showcase/finance-tools.png",
              alt: "NammaBhoomi real estate finance calculator displaying EMI breakdown chart and repayment schedule",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard/tools",
              badge: "EMI & Calculators",
              caption: "Built-in EMI and payment breakdown tools to answer buyer budgeting questions on the spot.",
            },
          ]}
        />

        {/* SECTION 8 — TEAM & PERFORMANCE */}
        <ShowcaseGallerySection
          id="showcase-team"
          eyebrow="TEAM & SERVICE ECOSYSTEM"
          title="Coordinate your agents and"
          titleAccent="trusted local partners."
          description="Give every team member the right permissions, balance lead assignments, and keep vetted legal, inspection, and interior contacts handy."
          points={[
            "Manage agency admins and sales agents with clear role boundaries",
            "Assign customer enquiries evenly and monitor active workload per teammate",
            "Maintain a searchable directory of local surveyors, advocates, and contractors",
            "Admin-only controls protect team invites, AI policies, and provider integrations",
          ]}
          reversed
          views={[
            {
              id: "team-roster",
              label: "Team Management",
              src: "/images/product-showcase/team-management.png",
              alt: "NammaBhoomi Team Management screen displaying agency admin, 4 agents, roles, and team invite panel",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard#team",
              badge: "Role-Scoped Access",
              caption: "Invite agents, review role permissions, and keep workspace access limited to active team members.",
            },
            {
              id: "service-directory",
              label: "Service Providers",
              src: "/images/product-showcase/service-providers.png",
              alt: "NammaBhoomi Service Provider Directory listing local Bengaluru property verification, legal, and interior contacts",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard#services",
              badge: "Partner Directory",
              caption: "Organize trusted local photographers, legal advisors, structural engineers, and handover vendors in one directory.",
            },
          ]}
        />

        {/* SECTION 9A — AGENCY WEBSITE TEMPLATES & CUSTOMIZATION STUDIO */}
        <ShowcaseGallerySection
          id="storefront"
          eyebrow="AGENCY WEBSITE & CUSTOMIZATION STUDIO"
          title="Launch a custom real estate website"
          titleAccent="with zero code."
          description="Choose from eight distinct architectural templates, customize your agency logo, brand colours, typography, and hero sections with live Desktop, Tablet, and Mobile preview, and publish your live property inventory automatically."
          points={[
            "8 bespoke multi-page templates spanning Home, Properties, Detail, About & Contact",
            "Live brand studio for colours, typography, logo upload, featured listings & sections",
            "Auto-syncs every published listing cleanly without exposing private owner contacts",
            "One-click publish controls plus filtered buy, rent & lease public property search",
          ]}
          linkHref="/features/agency-website"
          linkLabel="Explore Agency Websites"
          banded
          views={[
            {
              id: "website-studio",
              label: "Website Customizer",
              src: "/images/product-showcase/website-studio.png",
              alt: "NammaBhoomi Agency Website Customization Studio displaying live brand colours, typography, hero editor, and desktop preview for UrbanNest Realty",
              width: 1440,
              height: 900,
              darkWidth: 1440,
              darkHeight: 900,
              url: "nammabhoomi.in/dashboard/marketing/website",
              badge: "Live Studio Preview",
              caption: "Customize logo, colours, typography, hero copy, and homepage visibility toggles with instant Desktop, Tablet, and Mobile preview.",
            },
            {
              id: "website-templates",
              label: "8 Website Templates",
              src: "/images/product-showcase/website-marketplace.png",
              alt: "NammaBhoomi Website Template Marketplace showing Estate Luxe, Modern Living, Urban Realty, and other real estate website templates",
              width: 1440,
              height: 900,
              darkWidth: 1440,
              darkHeight: 900,
              url: "nammabhoomi.in/dashboard/marketing/website",
              badge: "8 Distinct Layouts",
              caption: "Switch cleanly across Estate Luxe, Modern Living, Urban Realty, Green Habitat, Minimal Homes, Signature Estates, Property Finder & Professional Agency.",
            },
            {
              id: "website-live",
              label: "Live Storefront",
              src: "/images/product-showcase/website-live.png",
              alt: "Live UrbanNest Realty agency website rendered from NammaBhoomi with active property inventory and search",
              width: 1440,
              height: 900,
              darkWidth: 1440,
              darkHeight: 900,
              url: "nammabhoomi.in/urbannest-realty-demo",
              badge: "Published Agency Site",
              caption: "Your agency's dedicated public site displays verified listings, service areas, team advisors, and direct WhatsApp & CRM enquiry capture.",
            },
            {
              id: "public-catalogue",
              label: "Public Catalogue",
              src: "/images/product-showcase/public-catalogue.png",
              alt: "NammaBhoomi public property catalogue showing searchable Bengaluru residential and commercial listings",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/properties",
              badge: "Public Discovery",
              caption: "Prospects filter customer-visible sale, rent, and lease properties across localities, property types, bedrooms, and budgets.",
            },
          ]}
        />

        {/* SECTION 9B — QR POSTER DESIGNER & QR CODE GENERATOR */}
        <ShowcaseGallerySection
          id="qr-marketing"
          eyebrow="MARKETING STUDIO & QR GENERATOR"
          title="Generate branded QR posters and"
          titleAccent="scannable flyers in clicks."
          description="Turn every listing or your full agency catalogue into print-ready posters, social graphics, and scannable office QR standees populated directly from your verified CRM data."
          points={[
            "Auto-populates property titles, specs, price, agency logo & phone from CRM",
            "Instant QR contrast & decode verification so every exported poster scans reliably",
            "Export high-resolution PNG flyers or print-ready A4 / A5 / Instagram PDF & images",
            "Generate architectural marketing backgrounds using integrated OpenRouter AI studio",
          ]}
          reversed
          views={[
            {
              id: "qr-poster-studio",
              label: "QR Poster Designer",
              src: "/images/product-showcase/qr-poster-studio.png",
              alt: "NammaBhoomi QR Poster Designer studio showing Luxury Property template, scannable QR verification badge, PNG/PDF export, and AI background controls",
              width: 1440,
              height: 900,
              darkWidth: 1440,
              darkHeight: 900,
              url: "nammabhoomi.in/dashboard/marketing/qr-poster",
              badge: "Verified Scannable QR",
              caption: "Design Luxury, Modern, or Creative real estate posters with verified high-contrast QR codes ready for PNG & print PDF export.",
            },
            {
              id: "qr-profile",
              label: "Agency Profile QR",
              src: "/images/product-showcase/qr-sharing.png",
              alt: "NammaBhoomi agency profile and QR code generator for UrbanNest Realty with one-click catalog sharing",
              width: 1440,
              height: 900,
              darkWidth: 1440,
              darkHeight: 900,
              url: "nammabhoomi.in/dashboard#agency-details",
              badge: "1024px PNG QR",
              caption: "Copy your agency storefront link or download a high-resolution QR code straight from your business profile.",
            },
          ]}
        />

        {/* SECTION 10 — AI-POWERED BUSINESS SETUP */}
        <ShowcaseGallerySection
          id="ai-setup"
          eyebrow="AI-POWERED BUSINESS SETUP"
          title="Onboard your existing listings and"
          titleAccent="agency details faster."
          description="Import your agency profile or existing inventory from a PDF brochure, Excel/CSV spreadsheet, or public website—and review every extracted field before anything is saved."
          points={[
            "Upload multi-page PDF brochures (up to 8 MB) or structured Excel / CSV sheets",
            "Scan an existing public website URL to extract company and service information",
            "Inspect AI-extracted details side-by-side in review mode",
            "Nothing is saved or published until an agency administrator approves",
          ]}
          views={[
            {
              id: "ai-import-modal",
              label: "AI Profile Import",
              src: "/images/product-showcase/ai-profile-import.png",
              alt: "NammaBhoomi Fill Agency Details with AI modal supporting PDF upload, Excel/CSV import, and website scanning",
              width: 1920,
              height: 907,
              url: "nammabhoomi.in/dashboard#agency-details",
              badge: "Review Before Save",
              caption: "Choose PDF, Excel / CSV, or Website scan to pre-fill agency profile fields with human approval required.",
            },
          ]}
        />

        {/* CAPABILITY & WORKFLOW SUMMARY */}
        <section id="features" className={`${styles.sectionPad} ${styles.bandSurface}`} aria-labelledby="capabilities-heading">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeaderCenter}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  WORKFLOW PILLARS
                </span>
                <h2 id="capabilities-heading" className={styles.sectionTitle}>
                  Built for how Indian real estate <span className={styles.sectionTitleEm}>agencies actually work.</span>
                </h2>
                <p className={styles.sectionLead}>
                  Start with clean inventory and lead tracking, then add AI enquiry handling and WhatsApp provider connections on your schedule.
                </p>
              </header>
            </MotionReveal>

            <MotionStagger className={styles.threeColGrid} itemClassName={styles.gridCardSlot}>
              {CAPABILITY_PILLARS.map((card) => (
                <article key={card.title} className={`${styles.glassCard} ${styles.glassCardHover} ${styles.featureCard}`}>
                  <div className={styles.featureCardHeader}>
                    <span className={styles.featureAvailability}>{card.eyebrow}</span>
                  </div>
                  <div className={styles.featureCardContent}>
                    <h3>{card.title}</h3>
                    <p>{card.description}</p>
                  </div>
                  <div className={styles.featureCardAction}>
                    <Link href={card.href} className={styles.showcaseLink}>
                      <span>{card.cta}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </article>
              ))}
            </MotionStagger>

            <div id="how-it-works" style={{ marginTop: 48 }}>
              <MotionStagger className={styles.threeColGrid} itemClassName={styles.gridCardSlot}>
                {HOW_IT_WORKS_STEPS.map((item) => (
                  <article key={item.step} className={`${styles.glassCard} ${styles.stepCard}`}>
                    <span className={styles.stepNum}>{item.step}</span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </article>
                ))}
              </MotionStagger>
            </div>
          </div>
        </section>

        {/* ROLES & ISOLATION */}
        <section id="for-agencies" className={styles.sectionPad} aria-labelledby="roles-heading">
          <div className={styles.container}>
            <MotionReveal>
              <header className={styles.sectionHeaderCenter}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  ROLE-SCOPED WORKSPACE
                </span>
                <h2 id="roles-heading" className={styles.sectionTitle}>
                  Designed for <span className={styles.sectionTitleEm}>admins, agents &amp; data safety.</span>
                </h2>
              </header>
            </MotionReveal>

            <MotionStagger className={styles.threeColGrid} itemClassName={styles.gridCardSlot}>
              {AGENCY_ROLES.map((role) => (
                <article key={role.tag} className={`${styles.glassCard} ${styles.roleCard}`}>
                  <span className={styles.roleTag}>{role.tag}</span>
                  <h3>{role.title}</h3>
                  <p>{role.description}</p>
                  <ul className={styles.roleList}>
                    {role.points.map((pt) => (
                      <li key={pt}>
                        <span className={styles.pointCheck} aria-hidden="true">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        </span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </MotionStagger>
          </div>
        </section>

        {/* SECTION 11 — FINAL CTA + DEMO BOOKING FORM */}
        <section id="book-demo" className={`${styles.sectionPad} ${styles.bandSurface}`} aria-labelledby="final-cta-heading">
          <div className={styles.container}>
            <MotionReveal>
              <div className={`${styles.glassCard} ${styles.finalCtaCard}`}>
                <span className={styles.eyebrowBadge}>
                  <span className={styles.eyebrowDot} aria-hidden="true" />
                  START WITH NAMMABHOOMI
                </span>
                <h2 id="final-cta-heading" className={styles.sectionTitle}>
                  Ready to Run Your Agency <span className={styles.sectionTitleEm}>Smarter?</span>
                </h2>
                <p className={styles.sectionLead}>
                  Bring your properties, team and customer enquiries into one connected workspace.
                </p>
                <div className={styles.cinematicActions}>
                  <a href="#book-demo-form" className={styles.limeButton}>
                    Book Your Demo <span aria-hidden="true">→</span>
                  </a>
                  {isAuthenticated ? (
                    <Link href={workspaceHref} className={styles.glassButton}>
                      Open Workspace
                    </Link>
                  ) : (
                    <Link href="/register" className={styles.glassButton}>
                      Register Agency
                    </Link>
                  )}
                </div>
              </div>
            </MotionReveal>

            <div id="book-demo-form" className={styles.demoSectionGrid}>
              <MotionReveal>
                <div className={styles.showcaseCopy}>
                  <span className={styles.eyebrowBadge}>
                    <span className={styles.eyebrowDot} aria-hidden="true" />
                    PERSONALIZED WALKTHROUGH
                  </span>
                  <h3 className={styles.showcaseHeading}>
                    See NammaBhoomi running with{" "}
                    <span className={styles.sectionTitleEm}>your workflow.</span>
                  </h3>
                  <p>
                    Walk through property inventory setup, 6-stage enquiry management, AI Assistant rules, WhatsApp provider connection, and commission tracking with our onboarding team.
                  </p>
                  <ul className={styles.showcasePoints}>
                    {[
                      "Explore the live UrbanNest Realty demo structure step by step",
                      "Discuss migrating spreadsheets or PDF brochures with AI Setup",
                      "Review Meta Cloud API and Indian BSP options for WhatsApp",
                      "Start your isolated agency workspace cleanly",
                    ].map((pt) => (
                      <li key={pt}>
                        <span className={styles.pointCheck} aria-hidden="true">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        </span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </MotionReveal>

              <MotionReveal delayMs={80}>
                <DemoBookingForm />
              </MotionReveal>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter isHome year={year} businessEmail={businessEmail} />
    </div>
  );
}

export default HomeClient;
