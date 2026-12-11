"use client";

import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { logout, submitSupportContact } from "@/app/actions";
import { BrandMark } from "@/components/brand-mark";
import { PagesDropdown, PLATFORM_PAGE_LINKS } from "@/components/nav-menus";
import { MotionReveal, MotionStagger } from "@/components/motion";
import type { PropertyDetails } from "@/components/property-details-dialog";
import { PropertyTypeDropdown } from "@/components/property-type-dropdown";

const PropertyDetailsDialog = dynamic(
  () => import("@/components/property-details-dialog").then((mod) => mod.PropertyDetailsDialog),
  { ssr: false },
);
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { PrivacyConsent } from "@/components/trust/privacy-consent";
import { clearDemoSession } from "@/lib/data/browser-repository";
import { DEMO_MODE } from "@/lib/demo/config";

export type Home = {
  id: string; name: string; location: string; price: number;
  beds: number; baths: number; area: number; image: string | null; images?: string; type: string;
  intent?: string; status?: string; workspaceHref?: string; publicHref?: string; agencyName?: string;
  floorNumber: number; totalFloors: number | null; carParking: number; twoWheelerParking: number;
  description?: string; amenities?: string; furnishing?: string; ageYears?: number | null; postalCode?: string;
  securityDeposit?: number | null; maintenanceFee?: number | null; availableFrom?: string | null;
  lat?: number | null; lng?: number | null; address?: string; ownerName?: string; ownerPhone?: string; ownerEmail?: string;
};

type IconName = "arrow" | "search" | "pin" | "heart" | "menu" | "close" | "home" | "check" | "bed" | "bath" | "area" | "shield" | "building" | "land";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
    pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.4" /></>,
    heart: <path d="M20 9c0 4.5-8 10-8 10S4 13.5 4 9a4.5 4.5 0 0 1 8-2.7A4.5 4.5 0 0 1 20 9Z" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    home: <path d="m3 10.5 9-7.5 9 7.5M5.5 9.5V20h13V9.5M9.5 20v-6.5h5V20" />,
    check: <path d="m5 12 4 4L19 6" />,
    bed: <path d="M3 18v-7h18v7M3 15h18M5 11V6h14v5M8 8h3m2 0h3" />,
    bath: <path d="M3 12h18M5 12v4a5 5 0 0 0 5 5h4a5 5 0 0 0 5-5v-4M7 12V7a3 3 0 0 1 6 0v1M3 19v2m18-2v2" />,
    area: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 4l6 6m10 10-6-6" />,
    shield: <><path d="M12 3 4.5 6.5v5.8c0 4.9 3.2 8.2 7.5 9.2 4.3-1 7.5-4.3 7.5-9.2V6.5L12 3Z" /><path d="m9.2 12.2 2 2 3.8-4" /></>,
    building: <><path d="M4 21V5l8-3 8 3v16M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4" /></>,
    land: <><path d="M3 19h18M5 19l5-8 4 5 3-4 2 7" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      {paths[name]}
    </svg>
  );
}

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

const SAVED_STORAGE_KEY = "nammabhoomi-saved-ids";

const PROPERTY_CATEGORIES = [
  { key: "Residential", title: "Residential", description: "Thoughtfully planned family residences across quiet neighbourhoods.", icon: "home" as IconName, image: "/images/architecture.jpg", filterTypes: ["Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Duplex"] },
  { key: "Apartment", title: "Apartments", description: "Contemporary urban flats with light-filled layouts and shared amenities.", icon: "building" as IconName, image: "/images/interior.jpg", filterTypes: ["Apartment", "Penthouse", "Studio", "Builder floor"] },
  { key: "Independent house", title: "Independent Houses", description: "Private villas and standalone homes built for generational living.", icon: "home" as IconName, image: "/images/architecture.jpg", filterTypes: ["Independent house", "Villa", "Duplex"] },
  { key: "Plot", title: "Plots & Land", description: "Clear-title residential plots and development-ready land parcels.", icon: "land" as IconName, image: "/images/architecture.jpg", filterTypes: ["Plot"] },
  { key: "Commercial", title: "Commercial", description: "Strategic office suites, retail showrooms, and business spaces.", icon: "building" as IconName, image: "/images/interior.jpg", filterTypes: ["Office", "Shop", "Showroom", "Warehouse"] },
  { key: "Farm house", title: "Agricultural Land", description: "Expansive farm houses, estates, and green acreage outside the city.", icon: "land" as IconName, image: "/images/architecture.jpg", filterTypes: ["Farm house"] },
];

function toPropertyDetails(home: Home, agencyWorkspace: boolean): PropertyDetails {
  return {
    id: home.id,
    title: home.name,
    intent: home.intent || "sale",
    type: home.type,
    price: home.price,
    beds: home.beds,
    baths: home.baths,
    area: home.area,
    locality: home.location.split(",")[0] || home.location,
    city: home.location.split(",").slice(1).join(",").trim(),
    postal_code: home.postalCode,
    description: home.description,
    amenities: home.amenities,
    furnishing: home.furnishing,
    floor_number: home.floorNumber,
    total_floors: home.totalFloors,
    car_parking: home.carParking,
    two_wheeler_parking: home.twoWheelerParking,
    age_years: home.ageYears,
    security_deposit: home.securityDeposit,
    maintenance_fee: home.maintenanceFee,
    available_from: home.availableFrom,
    images: home.images || (home.image ? JSON.stringify([home.image]) : "[]"),
    status: home.status,
    lat: home.lat,
    lng: home.lng,
    address: home.address,
    owner_name: home.ownerName,
    owner_phone: home.ownerPhone,
    owner_email: home.ownerEmail,
    publicView: !agencyWorkspace,
  };
}

function PropertyCard({
  home,
  agencyWorkspace = false,
  isSaved,
  onToggleSave,
  onOpenDetails,
}: {
  home: Home;
  agencyWorkspace?: boolean;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onOpenDetails: (home: Home) => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <article className="nb-property-card">
      <div className="nb-property-media">
        {home.publicHref ? (
          <Link href={home.publicHref} className="nb-property-media-btn" aria-label={`View ${home.name}`}>
            {home.image && !imageFailed ? (
              <Image
                src={home.image}
                alt={`${home.name} — ${home.type} in ${home.location}`}
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
                unoptimized={home.image.startsWith("https://")}
                onError={() => setImageFailed(true)}
              />
            ) : (
              <span className="photo-unavailable">
                <Icon name="home" size={32} />
                <span>Photos coming soon</span>
              </span>
            )}
          </Link>
        ) : (
          <button type="button" className="nb-property-media-btn" onClick={() => onOpenDetails(home)} aria-label={`View ${home.name}`}>
            {home.image && !imageFailed ? (
              <Image
                src={home.image}
                alt={`${home.name} — ${home.type} in ${home.location}`}
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
                unoptimized={home.image.startsWith("https://")}
                onError={() => setImageFailed(true)}
              />
            ) : (
              <span className="photo-unavailable">
                <Icon name="home" size={32} />
                <span>Photos coming soon</span>
              </span>
            )}
          </button>
        )}
        <div className="nb-property-badges">
          <span className="nb-property-tag is-accent">For {home.intent || "sale"}</span>
          {home.status && <span className="nb-property-tag">{home.status}</span>}
        </div>
        <button
          type="button"
          className={`nb-save-btn ${isSaved ? "is-saved" : ""}`}
          onClick={() => onToggleSave(home.id)}
          aria-label={isSaved ? `Remove ${home.name} from saved` : `Save ${home.name}`}
          aria-pressed={isSaved}
        >
          <Icon name="heart" size={17} />
        </button>
      </div>

      <div className="nb-property-body">
        <div className="nb-property-meta-top">
          <p className="nb-property-price">
            {money(home.price)}
            {home.intent === "rent" && <small> / mo</small>}
          </p>
          <span className="nb-property-type">{home.type}</span>
        </div>
        <h3 className="nb-property-title">
          {home.publicHref ? (
            <Link href={home.publicHref}>{home.name}</Link>
          ) : (
            <button type="button" onClick={() => onOpenDetails(home)}>{home.name}</button>
          )}
        </h3>
        <p className="nb-property-loc">
          <Icon name="pin" size={14} />
          <span>{home.location}{home.agencyName ? ` · ${home.agencyName}` : ""}</span>
        </p>
        <div className="nb-property-specs">
          {home.beds > 0 && <span><Icon name="bed" size={15} /> {home.beds} Beds</span>}
          {home.baths > 0 && <span><Icon name="bath" size={15} /> {home.baths} Baths</span>}
          <span><Icon name="area" size={14} /> {home.area.toLocaleString("en-IN")} sq ft</span>
        </div>
        <div className="nb-property-actions">
          {home.publicHref ? (
            <Link href={home.publicHref}>
              View property <Icon name="arrow" size={14} />
            </Link>
          ) : (
            <button type="button" onClick={() => onOpenDetails(home)}>
              View property <Icon name="arrow" size={14} />
            </button>
          )}
          {agencyWorkspace && home.workspaceHref && (
            <Link href={home.workspaceHref}>Edit listing</Link>
          )}
        </div>
      </div>
    </article>
  );
}

export default function HomeClient({
  homes,
  publicHomes = [],
  year,
  agencyName,
  agencyPhone,
  agencyAddress,
  agencyLat,
  agencyLng,
  canEditAgency = false,
  realEstateGuideEnabled = false,
}: {
  homes: Home[];
  publicHomes?: Home[];
  year: number;
  agencyName?: string;
  agencyPhone?: string;
  agencyAddress?: string;
  agencyLat?: number | null;
  agencyLng?: number | null;
  canEditAgency?: boolean;
  realEstateGuideEnabled?: boolean;
}) {
  const router = useRouter();
  const businessEmail = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || "hello@nammabhoomi.in";
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIntent, setSearchIntent] = useState("");
  const [searchType, setSearchType] = useState("");
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [activeProperty, setActiveProperty] = useState<Home | null>(null);
  const [contactPending, setContactPending] = useState(false);
  const [contactError, setContactError] = useState("");
  const [contactSuccess, setContactSuccess] = useState<{ reference?: string; message: string } | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  function toggleSave(id: string) {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  const displayHomes = homes.length > 0 ? homes : publicHomes;

  const filteredHomes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayHomes.filter((home) => {
      const matchesQuery = !q || `${home.name} ${home.location} ${home.type} ${home.description || ""}`.toLowerCase().includes(q);
      const matchesIntent = !searchIntent || (home.intent || "sale").toLowerCase() === searchIntent;
      const matchesType = !searchType || home.type.toLowerCase() === searchType.toLowerCase() || (
        searchType === "Residential" && PROPERTY_CATEGORIES[0].filterTypes.includes(home.type)
      ) || (
        searchType === "Commercial" && PROPERTY_CATEGORIES[4].filterTypes.includes(home.type)
      );
      return matchesQuery && matchesIntent && matchesType;
    });
  }, [displayHomes, searchQuery, searchIntent, searchType]);

  const visibleHomes = filteredHomes.slice(0, 6);
  const showcaseHome = displayHomes[0];

  function handleHeroSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (homes.length > 0) {
      document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (searchIntent) params.set("intent", searchIntent);
    if (searchType) params.set("type", searchType);
    const qs = params.toString();
    router.push(qs ? `/properties?${qs}` : "/properties");
  }

  function handleCategoryClick(categoryKey: string) {
    if (homes.length > 0) {
      setSearchType(categoryKey);
      document.getElementById("discover")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    router.push(`/properties?type=${encodeURIComponent(categoryKey)}`);
  }

  async function submitContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (contactPending) return;
    setContactError("");
    const formElement = event.currentTarget;
    const raw = new FormData(formElement);
    const consentChecked = raw.get("consent") === "yes";
    if (!consentChecked) {
      setContactError("Please agree to the Terms & Conditions and acknowledge the Privacy Policy.");
      return;
    }
    const payload = new FormData();
    payload.set("name", String(raw.get("name") || "").trim());
    payload.set("email", String(raw.get("email") || "").trim());
    payload.set("phone", String(raw.get("phone") || "").trim());
    payload.set("subject", String(raw.get("agency") || "Homepage enquiry").trim());
    payload.set("category", "General Enquiry");
    payload.set("message", String(raw.get("message") || "").trim());
    payload.set("consent", "yes");
    payload.set("website", String(raw.get("website") || ""));
    setContactPending(true);
    try {
      const result = await submitSupportContact(payload);
      if (!result.ok) {
        setContactError(result.message);
        return;
      }
      setContactSuccess({ reference: result.reference, message: result.message });
      formElement.reset();
    } catch {
      setContactError("Unable to send your message right now. Please try the Contact page or email us directly.");
    } finally {
      setContactPending(false);
    }
  }

  return (
    <div className="nb-home" id="top">
      <a href="#main-content" className="skip-link">Skip to content</a>

      {/* SECTION 1: PREMIUM FLOATING NAVIGATION */}
      <header className="nb-header">
        <div className="nb-header-bar">
          <Link href="/" className="nb-brand" aria-label={`${agencyName || "NammaBhoomi"} home`}>
            <BrandMark size={34} />
            <span className="nb-brand-text">
              <strong>{agencyName || "NAMMABHOOMI"}</strong>
              <small>{agencyName ? "AGENCY WORKSPACE" : "REAL ESTATE MARKETPLACE"}</small>
            </span>
          </Link>

          <nav className="nb-nav" aria-label="Main navigation">
            {agencyName ? (
              <>
                <Link href="/dashboard">Workspace</Link>
                <Link href={DEMO_MODE ? "/dashboard#properties" : "/dashboard/properties"}>My properties</Link>
                <a href="#discover">Portfolio</a>
                <Link href="/properties">Catalog</Link>
                {(DEMO_MODE || realEstateGuideEnabled) && (
                  <Link href="/dashboard#guide">Guide</Link>
                )}
                <PagesDropdown />
              </>
            ) : (
              <>
                <Link href="/properties">Properties</Link>
                <Link href="/features">Agency Software</Link>
                <Link href="/guide">Karnataka Guide</Link>
                <Link href="/about">About</Link>
                <Link href="/contact">Contact</Link>
                <PagesDropdown />
                {DEMO_MODE && <Link href="/demo">Demo</Link>}
              </>
            )}
          </nav>

          <div className="nb-header-actions">
            <a href="#property-search" className="nb-icon-btn" aria-label="Jump to property search" title="Search properties">
              <Icon name="search" size={16} />
            </a>
            <ThemeToggle compact />
            {agencyName ? (
              <>
                {!DEMO_MODE && (
                  <form action={logout} onSubmit={() => { if (DEMO_MODE) clearDemoSession(); }}>
                    <button className="nb-signout-pill" type="submit">Sign out</button>
                  </form>
                )}
                {DEMO_MODE && (
                  <Link href="/login" className="nb-header-text-link">Demo login</Link>
                )}
                <Link href={DEMO_MODE ? "/dashboard#properties" : "/dashboard/properties/new"} className="nb-pill-cta">
                  <span>Add Property</span>
                  <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="nb-header-text-link">Sign in</Link>
                <Link href="/register" className="nb-pill-cta">
                  <span>List Your Property</span>
                  <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                </Link>
              </>
            )}
            <button
              ref={menuButton}
              type="button"
              className="nb-menu-btn"
              aria-label={menuOpen ? "Close pages and navigation menu" : "Open pages and navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="nb-mobile-nav"
              onClick={() => setMenuOpen((value) => !value)}
            >
              <Icon name={menuOpen ? "close" : "menu"} size={16} />
              <span className="nb-menu-label">Pages</span>
              <span className="nb-menu-caret" aria-hidden="true">{menuOpen ? "▴" : "▾"}</span>
            </button>
          </div>
        </div>

        <nav id="nb-mobile-nav" className={`nb-mobile-drawer ${menuOpen ? "is-open" : ""}`} aria-label="Mobile navigation">
          <div className="nb-mobile-drawer-section">
            <p className="nb-mobile-section-label">Explore</p>
            <div className="nb-mobile-links-grid">
              {agencyName ? (
                <>
                  <Link href="/dashboard" onClick={() => setMenuOpen(false)}><span>Workspace</span><small>App</small></Link>
                  <Link href={DEMO_MODE ? "/dashboard#properties" : "/dashboard/properties"} onClick={() => setMenuOpen(false)}><span>My properties</span><small>Listings</small></Link>
                  <a href="#discover" onClick={() => setMenuOpen(false)}><span>Portfolio</span><small>View</small></a>
                  <Link href="/properties" onClick={() => setMenuOpen(false)}><span>Catalog</span><small>Public</small></Link>
                  {(DEMO_MODE || realEstateGuideEnabled) && (
                    <Link href="/dashboard#guide" onClick={() => setMenuOpen(false)}><span>Guide</span><small>Karnataka</small></Link>
                  )}
                </>
              ) : (
                <>
                  <Link href="/properties" onClick={() => setMenuOpen(false)}><span>Properties</span><small>Catalog</small></Link>
                  <Link href="/features" onClick={() => setMenuOpen(false)}><span>Agency OS</span><small>Software</small></Link>
                  <Link href="/guide" onClick={() => setMenuOpen(false)}><span>Guide</span><small>Karnataka</small></Link>
                  <Link href="/about" onClick={() => setMenuOpen(false)}><span>About</span><small>Brand</small></Link>
                  <Link href="/contact" onClick={() => setMenuOpen(false)}><span>Contact</span><small>Support</small></Link>
                  {DEMO_MODE && <Link href="/demo" onClick={() => setMenuOpen(false)}><span>Demo</span><small>Try</small></Link>}
                </>
              )}
            </div>
          </div>

          <details className="nb-mobile-pages-details" open>
            <summary>
              <span>Discover &amp; Trust Center</span>
              <span aria-hidden="true">▾</span>
            </summary>
            <div className="nb-mobile-links-grid">
              {PLATFORM_PAGE_LINKS.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>
                  <span>{item.label}</span>
                  <small>{item.tag}</small>
                </Link>
              ))}
            </div>
          </details>

          <div className="nb-mobile-actions-row">
            {agencyName ? (
              <>
                {!DEMO_MODE && (
                  <form action={logout} onSubmit={() => { if (DEMO_MODE) clearDemoSession(); setMenuOpen(false); }}>
                    <button className="nb-mobile-secondary-btn" type="submit">Sign out</button>
                  </form>
                )}
                {DEMO_MODE && (
                  <Link href="/login" className="nb-mobile-secondary-btn" onClick={() => setMenuOpen(false)}>Demo login</Link>
                )}
                <Link href={DEMO_MODE ? "/dashboard#properties" : "/dashboard/properties/new"} className="btn small" onClick={() => setMenuOpen(false)}>Add Property →</Link>
              </>
            ) : (
              <>
                <Link href="/login" className="nb-mobile-secondary-btn" onClick={() => setMenuOpen(false)}>Sign in</Link>
                <Link href="/register" className="btn small" onClick={() => setMenuOpen(false)}>List Your Property →</Link>
              </>
            )}
          </div>
          <div className="nb-mobile-drawer-footer">
            <span className="muted" style={{ fontSize: 12 }}>Appearance</span>
            <ThemeToggle />
          </div>
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="nb-shell">
        {/* SECTION 2: DRAMATIC ARCHITECTURAL HERO */}
        <section className="nb-hero-wrap" aria-labelledby="hero-title">
          <div className="nb-hero">
            <div className="nb-hero-media">
              <Image
                src="/images/architecture.jpg"
                alt="Contemporary architectural residence opening onto a serene courtyard"
                fill
                priority
                sizes="(max-width: 767px) 100vw, (max-width: 1360px) 100vw, 1360px"
              />
              <div className="nb-hero-scrim" />
            </div>

            <div className="nb-hero-watermark" aria-hidden="true">
              <span>{agencyName ? agencyName : "NAMMABHOOMI"}</span>
              <small>LAND · HOMES · ARCHITECTURE</small>
            </div>

            <div className="nb-hero-bottom">
              <div className="nb-hero-copy">
                <p className="nb-hero-eyebrow">
                  {agencyName ? "APPROVED AGENCY WORKSPACE" : "YOUR AGENCY. YOUR PROPERTIES. YOUR DIGITAL WORKSPACE."}
                </p>
                <h1 id="hero-title">
                  {agencyName ? (
                    <>Your agency.<br />Your <em>properties.</em></>
                  ) : (
                    <>FIND YOUR PLACE.<br /><em>OWN YOUR FUTURE.</em></>
                  )}
                </h1>
                {!agencyName && (
                  <h2 className="nb-hero-subheadline">
                    Discover Properties and Manage Your Real Estate Agency in One Platform
                  </h2>
                )}
                <p>
                  {agencyName
                    ? `Welcome to ${agencyName}. Explore your agency portfolio, track enquiries, and manage listings with editorial clarity.`
                    : "Discover customer-visible properties across Karnataka, explore branded agency catalogues, and run your real estate agency operating system in one workspace."}
                </p>
              </div>

              <div className="nb-hero-center-action">
                <a href={agencyName ? "#discover" : "#discover"} className="nb-hero-pill-btn">
                  <span>{agencyName ? "View Portfolio" : "Explore Properties"}</span>
                  <span><Icon name="arrow" size={16} /></span>
                </a>
              </div>

              <div className="nb-hero-stats">
                <div className="nb-hero-stat-card">
                  <strong>{homes.length > 0 ? `${homes.length}` : "RERA"}</strong>
                  <span>{homes.length > 0 ? "Active properties in this portfolio" : "Verified agency credentials & records"}</span>
                </div>
                <div className="nb-hero-stat-card">
                  <strong>Direct</strong>
                  <span>Transparent owner &amp; agency connections</span>
                </div>
                <div className="nb-hero-stat-card">
                  <strong>Karnataka</strong>
                  <span>Built for Bengaluru &amp; regional markets</span>
                </div>
              </div>
            </div>
          </div>

          {/* INTEGRATED SEARCH DOCK */}
          <div className="nb-search-dock" id="property-search">
            <form className="nb-search-form" onSubmit={handleHeroSearch} role="search" aria-label="Search properties">
              <div className="nb-intent-pills" role="radiogroup" aria-label="Property intent">
                {[
                  { value: "", label: "All" },
                  { value: "sale", label: "Buy" },
                  { value: "rent", label: "Rent" },
                ].map((opt) => (
                  <label key={opt.label}>
                    <input
                      type="radio"
                      name="intent"
                      value={opt.value}
                      checked={searchIntent === opt.value}
                      onChange={() => setSearchIntent(opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              <label className="nb-search-field">
                <span>Location or Keyword</span>
                <input
                  type="search"
                  name="q"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Indiranagar, Whitefield, Villa..."
                  maxLength={100}
                />
              </label>

              <PropertyTypeDropdown
                value={searchType}
                onChange={setSearchType}
                options={["Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Plot", "Farm house", "Office", "Shop", "Showroom", "Warehouse"]}
              />

              <button type="submit" className="btn">
                <Icon name="search" size={16} />
                <span>Search</span>
              </button>
            </form>
          </div>

          <div className="nb-trust-strip">
            <span><Icon name="check" size={15} /> Verified agency workspaces</span>
            <span><Icon name="check" size={15} /> Direct property enquiries</span>
            <span><Icon name="check" size={15} /> Built-in Karnataka property guide</span>
          </div>
        </section>

        {/* SECTION 3: INTRODUCTION / ABOUT NAMMABHOOMI */}
        <MotionReveal>
          <section id="our-approach" className="nb-section" aria-labelledby="about-heading">
          <div className="nb-about-grid">
            <div className="nb-about-copy">
              <p className="kicker">ABOUT NAMMABHOOMI</p>
              <h2 id="about-heading">
                Built on trust.<br />Designed for <em>modern living.</em>
              </h2>
              <p>
                NammaBhoomi unites public property discovery across Karnataka with a dedicated Real Estate Agency Operating System — Your Agency. Your Properties. Your Digital Workspace. Agencies manage inventory, CRM leads, deals, and QR catalogues while buyers explore transparent listings and connect directly.
              </p>

              <div className="nb-about-highlights">
                <div className="nb-highlight-item">
                  <span className="nb-highlight-icon"><Icon name="shield" size={20} /></span>
                  <strong>Verified Agencies</strong>
                  <span>RERA-checked agency workspaces keep listings accurate and accountable.</span>
                </div>
                <div className="nb-highlight-item">
                  <span className="nb-highlight-icon"><Icon name="home" size={20} /></span>
                  <strong>Curated Spaces</strong>
                  <span>Apartments, villas, independent houses, plots, and commercial assets.</span>
                </div>
                <div className="nb-highlight-item">
                  <span className="nb-highlight-icon"><Icon name="pin" size={20} /></span>
                  <strong>Local Insight</strong>
                  <span>Neighbourhood mapping, nearby essentials, and Karnataka legal guides.</span>
                </div>
              </div>

              <div className="property-page-actions">
                <Link href={agencyName ? "/dashboard" : "/properties"} className="nb-pill-cta">
                  <span>{agencyName ? "Open Workspace" : "Explore Properties"}</span>
                  <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                </Link>
                <Link href={agencyName ? "/properties" : "/features"} className="btn workspace-secondary">
                  {agencyName ? "Browse Catalog" : "Agency Software"}
                </Link>
                {!agencyName && (
                  <Link href="/guide" className="btn workspace-secondary">
                    Karnataka Guide
                  </Link>
                )}
              </div>
            </div>

            <div className="nb-about-media">
              <Image
                src="/images/interior.jpg"
                alt="Warm sunlit living space with natural stone and bespoke wood finishes"
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1360px) 50vw, 680px"
              />
              <div className="nb-about-float-card">
                <small>NammaBhoomi Standard</small>
                <strong>Clarity First</strong>
                <p>Connecting land, homes, and trusted teams under one architectural roof.</p>
              </div>
            </div>
          </div>
          </section>
        </MotionReveal>

        {/* SECTION 4: PROPERTY CATEGORIES (DARK EDITORIAL BAND) */}
        <MotionReveal>
          <section id="categories" className="nb-dark-band" aria-labelledby="categories-heading">
          <div className="nb-section-header">
            <div>
              <p className="kicker">PROPERTY CATEGORIES</p>
              <h2 id="categories-heading">Explore spaces tailored to <em>your goals.</em></h2>
            </div>
            <p className="nb-section-lead">
              Browse residential residences, plotted developments, commercial offices, and agricultural acreage supported across the NammaBhoomi platform.
            </p>
          </div>

          <div className="nb-category-grid">
            {PROPERTY_CATEGORIES.map((category) => {
              const count = homes.length > 0
                ? homes.filter((h) => category.filterTypes.includes(h.type)).length
                : null;
              return (
                <button
                  key={category.key}
                  type="button"
                  className="nb-category-card"
                  style={{ textAlign: "left" }}
                  onClick={() => handleCategoryClick(category.key)}
                >
                  <div className="nb-category-card-bg" aria-hidden="true">
                    <Image src={category.image} alt="" fill sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 227px" />
                    <div className="nb-category-card-scrim" />
                  </div>
                  <div className="nb-category-content">
                    <span className="nb-category-icon"><Icon name={category.icon} size={18} /></span>
                    <div>
                      <h3>{category.title}</h3>
                      <p>{category.description}</p>
                    </div>
                    <div className="nb-category-foot">
                      <span>{count !== null ? `${count} ${count === 1 ? "listing" : "listings"}` : "Explore"}</span>
                      <span className="nb-circle-arrow"><Icon name="arrow" size={14} /></span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          </section>
        </MotionReveal>

        {/* SECTION 5: FEATURED PROPERTIES */}
        <MotionReveal>
          <section id="discover" className="nb-section" aria-labelledby="discover-heading">
          <div className="nb-section-header">
            <div>
              <p className="kicker">{agencyName ? "AGENCY PORTFOLIO" : "CURATED DISCOVERY"}</p>
              <h2 id="discover-heading">Discover spaces worth <em>calling home.</em></h2>
            </div>
            <div className="property-page-actions">
              {homes.length > 0 && (searchQuery || searchIntent || searchType) && (
                <button
                  type="button"
                  className="btn small workspace-secondary"
                  onClick={() => { setSearchQuery(""); setSearchIntent(""); setSearchType(""); }}
                >
                  Clear filters
                </button>
              )}
              {savedIds.length > 0 && (
                <span className="badge">{savedIds.length} saved</span>
              )}
              <Link href={agencyName ? (DEMO_MODE ? "/properties" : "/dashboard/properties") : "/properties"} className="btn small">
                {agencyName ? (DEMO_MODE ? "Browse catalog" : "Manage all properties") : "Browse catalog"} <Icon name="arrow" size={14} />
              </Link>
            </div>
          </div>

          {displayHomes.length > 0 ? (
            visibleHomes.length > 0 ? (
              <div className="nb-featured-grid">
                {visibleHomes.map((home) => (
                  <PropertyCard
                    key={home.id}
                    home={home}
                    agencyWorkspace={Boolean(agencyName)}
                    isSaved={savedIds.includes(home.id)}
                    onToggleSave={toggleSave}
                    onOpenDetails={setActiveProperty}
                  />
                ))}
              </div>
            ) : (
              <div className="nb-empty-state">
                <p className="kicker">NO MATCHING PROPERTIES</p>
                <h3>No properties match your current filter.</h3>
                <p>Adjust your search keywords, intent, or category to view more listings.</p>
                <button
                  type="button"
                  className="nb-pill-cta"
                  onClick={() => { setSearchQuery(""); setSearchIntent(""); setSearchType(""); }}
                >
                  <span>Reset search filters</span>
                  <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                </button>
              </div>
            )
          ) : (
            <div className="nb-private-card">
              <div className="nb-private-copy">
                <p className="kicker">AGENCY OPERATING SYSTEM &amp; PUBLIC CATALOGUES</p>
                <h3>
                  Your Agency. Your Properties. <em>Your Digital Workspace.</em>
                </h3>
                <p>
                  Browse customer-visible properties across Karnataka or launch your agency&apos;s own CRM, inventory workspace, and branded QR catalogue on NammaBhoomi.
                </p>
                <div className="property-page-actions">
                  <Link href="/properties" className="nb-pill-cta">
                    <span>Browse Properties</span>
                    <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                  </Link>
                  <Link href="/register" className="btn workspace-secondary">Register an Agency</Link>
                  <Link href="/features" className="btn workspace-secondary">Explore Agency OS</Link>
                  {DEMO_MODE && <Link href="/demo" className="btn workspace-secondary">Try Demo Workspace</Link>}
                </div>
              </div>

              <div className="nb-private-highlights" aria-label="Workspace highlights">
                <div className="nb-private-item">
                  <span className="nb-highlight-icon"><Icon name="shield" size={18} /></span>
                  <div>
                    <strong>Tenant-Isolated Agency CRM</strong>
                    <span>Internal owner contacts, client enquiries, deals, and private photos stay strictly isolated to your agency workspace.</span>
                  </div>
                </div>
                <div className="nb-private-item">
                  <span className="nb-highlight-icon"><Icon name="pin" size={18} /></span>
                  <div>
                    <strong>Branded Storefronts &amp; QR Catalogues</strong>
                    <span>Publish customer-visible listings to your own NammaBhoomi storefront and share instant scannable QR links.</span>
                  </div>
                </div>
                <div className="nb-private-item">
                  <span className="nb-highlight-icon"><Icon name="home" size={18} /></span>
                  <div>
                    <strong>Karnataka Discovery &amp; Tools</strong>
                    <span>Explore properties in Bengaluru, Mysuru, Kolar, and Tumakuru alongside EMI, stamp duty, and RERA guides.</span>
                  </div>
                </div>
              </div>
            </div>
          )}
          </section>
        </MotionReveal>

        {/* SECTION 6: FEATURED PROPERTY SHOWCASE (ASYMMETRICAL 2-COL) */}
        <MotionReveal>
          <section className="nb-section" style={{ paddingTop: 0 }} aria-labelledby="showcase-heading">
          <div className="nb-showcase">
            <div className="nb-showcase-copy">
              <p className="kicker">{showcaseHome ? "FEATURED RESIDENCE" : "ARCHITECTURAL STANDARD"}</p>
              <h2 id="showcase-heading">
                {showcaseHome ? showcaseHome.name : "Modern living. Timeless value."}
              </h2>
              <p>
                {showcaseHome?.description || "Every NammaBhoomi listing highlights clear specifications, verified location context, and direct access to the agency managing the property."}
              </p>
              {showcaseHome ? (
                <>
                  <div className="nb-showcase-specs">
                    <div><span>Location</span><strong>{showcaseHome.location}</strong></div>
                    <div><span>Property Type</span><strong>{showcaseHome.type}</strong></div>
                    <div><span>Area</span><strong>{showcaseHome.area.toLocaleString("en-IN")} sq ft</strong></div>
                    <div><span>Price</span><strong>{money(showcaseHome.price)}{showcaseHome.intent === "rent" ? " / month" : ""}</strong></div>
                  </div>
                  {showcaseHome.publicHref ? (
                    <Link href={showcaseHome.publicHref} className="nb-pill-cta">
                      <span>View Property Details</span>
                      <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                    </Link>
                  ) : (
                    <button type="button" className="nb-pill-cta" onClick={() => setActiveProperty(showcaseHome)}>
                      <span>View Property Details</span>
                      <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                    </button>
                  )}
                </>
              ) : (
                <div className="property-page-actions">
                  <Link href="/properties" className="nb-pill-cta">
                    <span>Explore Properties</span>
                    <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                  </Link>
                </div>
              )}
            </div>

            <div className="nb-showcase-media">
              <Image
                src={showcaseHome?.image || "/images/architecture.jpg"}
                alt={showcaseHome ? `${showcaseHome.name} — ${showcaseHome.type} in ${showcaseHome.location}` : "NammaBhoomi architectural residence showcase"}
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1360px) 60vw, 816px"
                unoptimized={Boolean(showcaseHome?.image?.startsWith("https://"))}
              />
            </div>
          </div>
          </section>
        </MotionReveal>

        {/* SIGNED-IN AGENCY OFFICE CARD (IF APPLICABLE) */}
        {agencyName && (
          <section className="nb-section" style={{ paddingTop: 0 }} aria-labelledby="agency-contact-heading">
            <div className="nb-section-header">
              <div>
                <p className="kicker">YOUR AGENCY PROFILE</p>
                <h2 id="agency-contact-heading">{agencyName}</h2>
              </div>
              {canEditAgency && (
                <Link className="btn small workspace-secondary" href="/dashboard#agency-details">
                  Update agency details <Icon name="arrow" size={14} />
                </Link>
              )}
            </div>
            <div className="panel agency-details-card">
              <div className="agency-details-copy">
                <p>
                  <strong>Phone</strong>
                  {agencyPhone ? <a href={`tel:${agencyPhone}`}>{agencyPhone}</a> : <span>Phone not provided</span>}
                </p>
                <p>
                  <strong>Office</strong>
                  <span>{agencyAddress || "Address not provided"}</span>
                </p>
              </div>
              {agencyLat != null && agencyLng != null && (
                <iframe
                  className="agency-dashboard-map"
                  title={`${agencyName} office location`}
                  loading="lazy"
                  src={`https://www.openstreetmap.org/export/embed.html?bbox=${agencyLng - 0.015},${agencyLat - 0.015},${agencyLng + 0.015},${agencyLat + 0.015}&layer=mapnik&marker=${agencyLat},${agencyLng}`}
                />
              )}
            </div>
          </section>
        )}

        {/* SECTION 7: WHY CHOOSE NAMMABHOOMI */}
        <MotionReveal>
          <section className="nb-section" style={{ paddingTop: 0 }} aria-labelledby="why-heading">
          <div className="nb-section-header">
            <div>
              <p className="kicker">WHY NAMMABHOOMI</p>
              <h2 id="why-heading">Built for clarity from <em>search to closing.</em></h2>
            </div>
            <p className="nb-section-lead">
              Every workflow in NammaBhoomi is built around real Indian real estate transactions — from enquiry tracking to financing tools.
            </p>
          </div>

          <MotionStagger className="nb-trust-grid">
            {[
              {
                num: "01",
                title: "Property Inventory & CRM",
                text: "Agencies organize residential, commercial, and land inventory with carpet area, RERA notes, and isolated lead pipelines.",
                href: agencyName ? "/dashboard/properties" : "/features/property-management",
                cta: agencyName ? "Manage properties" : "Explore inventory OS",
                icon: "shield" as IconName,
              },
              {
                num: "02",
                title: "Branded Agency Catalogs & QR",
                text: "Share instant QR-linked property catalogs and a branded storefront with clients for direct enquiries without friction.",
                href: agencyName ? "/dashboard#agency-details" : "/features/qr-property-sharing",
                cta: agencyName ? "View QR catalog" : "Explore QR sharing",
                icon: "pin" as IconName,
              },
              {
                num: "03",
                title: "Calculators & Karnataka Guide",
                text: "Built-in EMI, affordability, Karnataka stamp duty, rental yield calculators, and plain-language property guides.",
                href: agencyName ? "/dashboard#tools" : "/guide",
                cta: agencyName ? "Open toolkit" : "Read Karnataka guide",
                icon: "area" as IconName,
              },
            ].map((item) => (
              <Link href={item.href} className="nb-trust-card" key={item.num}>
                <div className="nb-trust-top">
                  <Icon name={item.icon} size={22} />
                  <span>{item.num}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <span className="nb-trust-link">
                  {item.cta} <Icon name="arrow" size={14} />
                </span>
              </Link>
            ))}
          </MotionStagger>

          {!agencyName && (
            <div style={{ marginTop: 28, padding: "22px 24px", borderRadius: "var(--nb-radius-lg)", border: "1px solid var(--nb-border)", background: "var(--nb-surface)", display: "grid", gap: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <p className="kicker" style={{ margin: 0 }}>KARNATAKA PROPERTY DISCOVERY &amp; AGENCY OS</p>
                  <p className="muted" style={{ margin: "6px 0 0", fontSize: 13.5 }}>
                    Explore customer-visible listings across Karnataka or inspect the tools built for real estate agencies.
                  </p>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <Link href="/properties/buy" className="btn small workspace-secondary">Properties for Sale</Link>
                  <Link href="/properties/rent" className="btn small workspace-secondary">Properties for Rent</Link>
                  <Link href="/properties/lease" className="btn small workspace-secondary">Lease Listings</Link>
                  <Link href="/features" className="btn small workspace-secondary">All Agency Features</Link>
                </div>
              </div>
              <nav aria-label="Karnataka property markets" style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", fontSize: 13, borderTop: "1px solid var(--nb-border)", paddingTop: 12 }}>
                <Link href="/properties/bengaluru">Properties in Bengaluru</Link>
                <Link href="/properties/mysuru">Properties in Mysuru</Link>
                <Link href="/properties/kolar">Plots &amp; Homes in Kolar</Link>
                <Link href="/properties/bangarapet">Bangarapet</Link>
                <Link href="/properties/tumakuru">Tumakuru</Link>
                <Link href="/properties/mandya">Mandya</Link>
                <Link href="/properties/hubballi-dharwad">Hubballi-Dharwad</Link>
                <Link href="/properties/mangaluru">Mangaluru</Link>
                <Link href="/properties/belagavi">Belagavi</Link>
                <Link href="/features/real-estate-crm">Real Estate CRM</Link>
                <Link href="/features/agency-website">Agency Website Builder</Link>
                <Link href="/features/commission-management">Deals &amp; Commissions</Link>
              </nav>
            </div>
          )}
          </section>
        </MotionReveal>

        {/* SECTION 8: FAQ */}
        {!agencyName && (
          <MotionReveal>
            <section id="faq" className="nb-section" style={{ paddingTop: 0 }} aria-labelledby="faq-heading">
            <div className="nb-faq-grid">
              <div>
                <p className="kicker">QUESTIONS &amp; CLARITY</p>
                <h2 id="faq-heading" style={{ fontFamily: "var(--serif)", fontSize: "clamp(32px, 3.8vw, 48px)", fontWeight: 500, marginTop: 10 }}>
                  Before you <em style={{ fontStyle: "italic", color: "var(--nb-accent)" }}>get started.</em>
                </h2>
                <p className="muted">
                  How NammaBhoomi protects agency inventory, connects buyers directly, and supports onboarding.
                </p>
                <Link href="/faq" className="nb-pill-cta" style={{ marginTop: 18 }}>
                  <span>Browse all FAQs</span>
                  <span className="nb-pill-cta-circle"><Icon name="arrow" size={14} /></span>
                </Link>
              </div>
              <div className="nb-faq-list">
                {[
                  {
                    question: "Who can see property listings?",
                    answer: "Only signed-in members of an approved agency can access their agency's internal workspace, while agencies can share their public catalog link or QR code directly with buyers and tenants.",
                  },
                  {
                    question: "Can one agency see another agency's listings?",
                    answer: "No. Property listings, client enquiries, and photos are strictly isolated to the agency workspace they belong to.",
                  },
                  {
                    question: "How can I get an agency workspace on NammaBhoomi?",
                    answer: "Submit your agency registration with RERA details. Once approved, your team can sign in, publish listings, manage enquiries, and access built-in financing tools.",
                  },
                ].map((item) => (
                  <details key={item.question}>
                    <summary>{item.question}<span aria-hidden="true">+</span></summary>
                    <p>{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
            </section>
          </MotionReveal>
        )}

        {/* SECTION 9: CLOSING CALL TO ACTION + CONTACT */}
        {!agencyName && (
          <MotionReveal>
            <section className="nb-cta-band" aria-labelledby="contact-heading">
            <div className="nb-cta-copy">
              <p className="kicker">START YOUR JOURNEY</p>
              <h2 id="contact-heading">
                Your next chapter starts with the <em>right property.</em>
              </h2>
              <p>
                Explore properties, connect with trusted agencies, and discover real estate opportunities across NammaBhoomi.
              </p>
              <div className="nb-cta-buttons">
                <Link href="/properties" className="nb-cta-btn-light">
                  Explore Properties <Icon name="arrow" size={15} />
                </Link>
                <Link href="/register" className="nb-cta-btn-outline">
                  List Your Property
                </Link>
              </div>
              <p className="muted" style={{ fontSize: 12, color: "var(--nb-band-muted)" }}>
                Direct email: <a href={`mailto:${businessEmail}`} style={{ color: "#DFC7A2", textDecoration: "underline" }}>{businessEmail}</a>
              </p>
            </div>

            <form className="nb-cta-form" onSubmit={submitContact} noValidate>
              {contactError && (
                <p className="nb-cta-form-full" role="alert" style={{ margin: 0, padding: "10px 12px", borderRadius: 10, background: "rgba(180, 59, 59, 0.16)", border: "1px solid rgba(240, 149, 149, 0.35)", fontSize: 13 }}>
                  {contactError}
                </p>
              )}
              {contactSuccess && (
                <div className="nb-cta-form-full" role="status" style={{ padding: "12px 14px", borderRadius: 10, background: "rgba(56, 128, 79, 0.18)", border: "1px solid rgba(132, 209, 155, 0.35)", fontSize: 13 }}>
                  <strong>{contactSuccess.message}</strong>
                  {contactSuccess.reference && <div style={{ marginTop: 4, fontFamily: "monospace" }}>Reference: {contactSuccess.reference}</div>}
                </div>
              )}
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
              <label>
                Your name
                <input name="name" required minLength={2} maxLength={100} autoComplete="name" placeholder="Full name" />
              </label>
              <label>
                Phone number
                <input name="phone" type="tel" required minLength={7} maxLength={25} autoComplete="tel" placeholder="+91 98..." />
              </label>
              <label>
                Email address
                <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@domain.com" />
              </label>
              <label>
                Subject / City
                <input name="agency" required minLength={3} maxLength={140} autoComplete="organization" placeholder="Bengaluru / Agency name" />
              </label>
              <label className="nb-cta-form-full">
                How can we help?
                <textarea name="message" required minLength={10} maxLength={2000} rows={3} placeholder="Tell us about the property or agency workspace you need." />
              </label>
              <div className="nb-cta-form-full">
                <PrivacyConsent id="home-cta-consent" labelPrefix="I agree to the" />
              </div>
              <button className="nb-cta-btn-light" type="submit" disabled={contactPending}>
                {contactPending ? "Sending..." : "Send Message"} <Icon name="arrow" size={15} />
              </button>
            </form>
            </section>
          </MotionReveal>
        )}
      </main>

      {/* SECTION 10: PREMIUM MULTI-COLUMN FOOTER */}
      <SiteFooter
        year={year}
        agencyName={agencyName}
        realEstateGuideEnabled={realEstateGuideEnabled}
        businessEmail={businessEmail}
      />

      {activeProperty && (
        <PropertyDetailsDialog
          property={toPropertyDetails(activeProperty, Boolean(agencyName))}
          onClose={() => setActiveProperty(null)}
        />
      )}
    </div>
  );
}
