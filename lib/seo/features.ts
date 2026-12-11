export type FeaturePageDefinition = {
  slug: string;
  navLabel: string;
  eyebrow: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  heroTitle: string;
  heroLead: string;
  highlights: readonly { title: string; body: string }[];
  workflowSteps: readonly string[];
  faqs: readonly { question: string; answer: string }[];
  relatedPaths: readonly { label: string; href: string }[];
};

export const FEATURE_PAGES: readonly FeaturePageDefinition[] = [
  {
    slug: "property-management",
    navLabel: "Property Management",
    eyebrow: "AGENCY OPERATING SYSTEM · INVENTORY",
    title: "Real Estate Property Inventory Management",
    metaTitle: "Property Management Software for Real Estate Agents",
    metaDescription:
      "Organize sale, rent, and lease listings with structured area specs, Karnataka compliance fields, photos, and map coordinates in one isolated agency workspace.",
    heroTitle: "Structured property inventory built for Indian real estate agencies.",
    heroLead:
      "Manage residential, commercial, and land listings in a single tenant-isolated workspace—with carpet and super built-up areas, RERA and Khata status fields, PIN code geocoding, and Excel import/export.",
    highlights: [
      {
        title: "Sale, rent, and lease inventory in one place",
        body: "Track beds, baths, carpet area, facing, floor number, parking, furnishing, deposit, and maintenance details cleanly across residential, commercial, and plotted properties.",
      },
      {
        title: "Built-in Karnataka document readiness fields",
        body: "Record Khata status, title document status, encumbrance check notes, RERA project numbers, DC conversion, and survey numbers inside your workspace.",
      },
      {
        title: "Bulk Excel import & export",
        body: "Import existing agency spreadsheets using structured templates and export workspace inventory cleanly whenever needed.",
      },
    ],
    workflowSteps: [
      "Add or import listings into your private agency dashboard with owner contact records kept strictly internal.",
      "Attach verified property photos, PIN code coordinates, and nearby essentials such as metro, schools, and hospitals.",
      "Publish approved listings to your customer-visible storefront and mark closed deals as sold or rented so they leave public search automatically.",
    ],
    faqs: [
      {
        question: "Are private owner phone numbers visible on public property pages?",
        answer:
          "No. Owner names, phone numbers, emails, and exact street addresses stay inside your authenticated agency workspace and are never returned by public catalogue RPCs.",
      },
      {
        question: "Can other agencies see our draft or internal property records?",
        answer:
          "No. Row-level security isolates every agency's workspace inventory, photos, and owner details from other tenants.",
      },
    ],
    relatedPaths: [
      { label: "Real Estate CRM", href: "/features/real-estate-crm" },
      { label: "Branded Agency Website", href: "/features/agency-website" },
      { label: "Browse Public Properties", href: "/properties" },
    ],
  },
  {
    slug: "real-estate-crm",
    navLabel: "Real Estate CRM",
    eyebrow: "AGENCY OPERATING SYSTEM · ENQUIRIES & PIPELINE",
    title: "Real Estate CRM & Enquiry Management",
    metaTitle: "Real Estate CRM & Lead Management Software India",
    metaDescription:
      "Capture website, QR catalogue, walk-in, and phone enquiries in one agency CRM pipeline with agent assignment, stage tracking, and privacy controls.",
    heroTitle: "Turn every property enquiry into an accountable pipeline.",
    heroLead:
      "Keep buyer, tenant, and seller enquiries out of scattered chat threads. Route public listing enquiries and walk-in leads straight into your agency CRM board with stage tracking and team assignment.",
    highlights: [
      {
        title: "Direct enquiry routing without lead reselling",
        body: "Enquiries submitted on your public property pages or agency storefront go exclusively to your agency's CRM—never shared with competing brokers.",
      },
      {
        title: "Pipeline stages from new enquiry to closing",
        body: "Track enquiries across New, Contacted, Visit Scheduled, Negotiating, Closed, and Lost with assigned agent ownership and notes.",
      },
      {
        title: "Walk-in, phone, referral, and QR lead sources",
        body: "Record offline walk-ins alongside online property enquiries and track open follow-ups from your agency overview dashboard.",
      },
    ],
    workflowSteps: [
      "Visitors submit enquiries from your public property pages, agency storefront, or QR intake form.",
      "Your agency admin or agents assign ownership, schedule property visits, and update stage progress.",
      "Completed transactions move cleanly into deal and commission tracking.",
    ],
    faqs: [
      {
        question: "Does NammaBhoomi sell agency leads to competing brokers?",
        answer:
          "No. Public enquiries submitted for your property or agency storefront are stored strictly under your agency's isolated lead workspace.",
      },
      {
        question: "Can agents record walk-in or phone enquiries manually?",
        answer:
          "Yes. Approved agency members can log walk-in, phone, referral, or other leads directly from the dashboard.",
      },
    ],
    relatedPaths: [
      { label: "Property Inventory Management", href: "/features/property-management" },
      { label: "Commission & Deal Tracking", href: "/features/commission-management" },
      { label: "Request Agency Access", href: "/register" },
    ],
  },
  {
    slug: "agency-website",
    navLabel: "Branded Agency Website",
    eyebrow: "AGENCY OPERATING SYSTEM · STOREFRONT",
    title: "Branded Real Estate Agency Website & Catalogue",
    metaTitle: "Real Estate Agency Website Builder & Public Catalogue",
    metaDescription:
      "Launch a clean, mobile-friendly branded property catalogue at your own NammaBhoomi slug with search filters, map view, and direct WhatsApp and form enquiries.",
    heroTitle: "Your own branded digital storefront, connected to live inventory.",
    heroLead:
      "Every approved agency receives a shareable public storefront URL with custom brand colours, logo, tagline, RERA disclosure, searchable property grid and map views, and direct enquiry capture.",
    highlights: [
      {
        title: "Custom brand colours, typography, and tagline",
        body: "Present your agency's identity with your own logo, accent palette, service areas, office hours, and office location map.",
      },
      {
        title: "Searchable grid and interactive map catalogue",
        body: "Clients can filter your published inventory by sale, rent, or lease, property type, budget, and bedrooms without signing in.",
      },
      {
        title: "Search-engine-ready property and agency pages",
        body: "Published agency storefronts and eligible listings generate clean canonical URLs, Open Graph previews, and structured schema.",
      },
    ],
    workflowSteps: [
      "Configure your agency profile, logo, contact numbers, and storefront theme in Dashboard Settings.",
      "Publish customer-visible properties to populate your public /<slug> storefront automatically.",
      "Share your branded URL on business cards, WhatsApp messages, and social profiles.",
    ],
    faqs: [
      {
        question: "Do buyers need an account to browse an agency's public catalogue?",
        answer:
          "No. Public visitors can browse approved agency storefronts and submit enquiries without creating an account.",
      },
      {
        question: "What happens if an agency is disabled or pending approval?",
        answer:
          "Unapproved or suspended agency storefronts are hidden from public access and excluded from search engine sitemaps.",
      },
    ],
    relatedPaths: [
      { label: "QR Property Sharing", href: "/features/qr-property-sharing" },
      { label: "Property Management", href: "/features/property-management" },
      { label: "Register Your Agency", href: "/register" },
    ],
  },
  {
    slug: "qr-property-sharing",
    navLabel: "QR Property Sharing",
    eyebrow: "AGENCY OPERATING SYSTEM · QR CATALOGUES",
    title: "QR Code Property & Agency Catalogue Sharing",
    metaTitle: "QR Property Catalogue Sharing for Real Estate Agencies",
    metaDescription:
      "Generate scannable QR codes for your agency storefront and share live property specs via WhatsApp or print signage without stale PDF brochures.",
    heroTitle: "Replace outdated PDF brochures with live scannable QR catalogues.",
    heroLead:
      "Print your agency QR code on office boards, site banners, and visiting cards—or share formatted property summaries over WhatsApp—so clients always see current availability and pricing.",
    highlights: [
      {
        title: "Built-in QR code generation for your storefront",
        body: "Download or display your agency's QR code linked directly to your public catalogue and client enquiry form.",
      },
      {
        title: "Live inventory sync",
        body: "When a listing's price changes or a property is marked sold or rented, scanned QR links reflect the latest status automatically.",
      },
      {
        title: "WhatsApp-ready rental and sale sharing",
        body: "Copy clean, structured property summaries from your workspace to share directly with prospective clients.",
      },
    ],
    workflowSteps: [
      "Open your agency dashboard to access your branded storefront link and QR code.",
      "Place the QR code on site hoardings, flyers, or client handouts.",
      "Receive client enquiries directly inside your agency CRM when visitors scan and submit.",
    ],
    faqs: [
      {
        question: "Do I need to reprint QR codes when I add new properties?",
        answer:
          "No. The QR code points to your live agency storefront URL, so new published listings appear automatically.",
      },
    ],
    relatedPaths: [
      { label: "Branded Agency Website", href: "/features/agency-website" },
      { label: "Real Estate CRM", href: "/features/real-estate-crm" },
      { label: "Request Agency Access", href: "/register" },
    ],
  },
  {
    slug: "commission-management",
    navLabel: "Deals & Commissions",
    eyebrow: "AGENCY OPERATING SYSTEM · DEALS & LOANS",
    title: "Real Estate Deals, Commission & Home-Loan Tracking",
    metaTitle: "Real Estate Deal & Commission Management Software",
    metaDescription:
      "Track property deals, earned and pending agency commissions, team performance, and optional home-loan referral workflows inside NammaBhoomi.",
    heroTitle: "Clear deal records and commission visibility for your brokerage.",
    heroLead:
      "Monitor active negotiations, closed sale and rental deals, commission earned versus pending collection, and—where enabled for your agency—home-loan referral pipelines.",
    highlights: [
      {
        title: "Deal stage & commission tracking",
        body: "Connect closed listings with deal values, expected commissions, and received payouts inside your agency overview metrics.",
      },
      {
        title: "Team and service-provider coordination",
        body: "Manage agent team access and maintain your agency's service-provider directory alongside active client workflows.",
      },
      {
        title: "Optional home-loan request workflows",
        body: "Agencies with loan access enabled can record consent-backed home-loan requests and track sanction and disbursement milestones.",
      },
    ],
    workflowSteps: [
      "Convert qualified leads into active deals tied to specific agency properties.",
      "Record agreed deal values and commission milestones as transactions progress.",
      "Review period-over-period enquiry, deal, and commission summaries on the overview dashboard.",
    ],
    faqs: [
      {
        question: "Are financial deals and commission figures public?",
        answer:
          "Never. Deal records, commission amounts, and loan leads are strictly private to authorised members of your agency workspace.",
      },
    ],
    relatedPaths: [
      { label: "Real Estate CRM", href: "/features/real-estate-crm" },
      { label: "Financial Calculators", href: "/features/real-estate-tools" },
      { label: "Register Agency", href: "/register" },
    ],
  },
  {
    slug: "real-estate-tools",
    navLabel: "Calculators & Guides",
    eyebrow: "AGENCY OPERATING SYSTEM · TOOLS & EDUCATION",
    title: "Real Estate Calculators & Karnataka Property Guides",
    metaTitle: "Real Estate EMI, Stamp Duty & Area Calculators India",
    metaDescription:
      "Access EMI, home-loan affordability, Karnataka stamp duty estimates, rental yield, property comparison, and area conversion tools alongside plain-language Karnataka guides.",
    heroTitle: "Practical calculators and Karnataka property literacy built in.",
    heroLead:
      "Help buyers, tenants, and agents estimate EMIs, Karnataka stamp duty and registration fees, rental yield, loan prepayment impact, and Indian land area conversions—paired with plain-language guides.",
    highlights: [
      {
        title: "EMI, affordability, eligibility, and prepayment calculators",
        body: "Compare monthly instalments, borrowing capacity, and interest savings from extra prepayments in seconds.",
      },
      {
        title: "Stamp duty & registration estimator + area converter",
        body: "Estimate stamp duty and registration costs across Indian states and convert between sq ft, sq yards, gunta, cents, and acres.",
      },
      {
        title: "Karnataka real estate guide",
        body: "Read plain-language explanations of Khata, EC, Bhoomi RTC, DC conversion, K-RERA, and buyer due diligence.",
      },
    ],
    workflowSteps: [
      "Open the Karnataka Real Estate Guide publicly at /guide for document and process checklists.",
      "Use the agency toolkit inside the workspace during client consultations and site visits.",
      "Always verify final statutory charges on official portals such as Kaveri Online before payment.",
    ],
    faqs: [
      {
        question: "Are the Karnataka property guides and calculators legal advice?",
        answer:
          "No. Guides and calculators are provided for general educational estimation only. Always verify official records and consult a qualified property advocate.",
      },
    ],
    relatedPaths: [
      { label: "Karnataka Property Guide", href: "/guide" },
      { label: "Browse Properties", href: "/properties" },
      { label: "Register Agency", href: "/register" },
    ],
  },
] as const;

export function getFeatureBySlug(slug: string): FeaturePageDefinition | undefined {
  return FEATURE_PAGES.find((item) => item.slug === slug);
}
