"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logout } from "@/app/actions";
import { PropertyDetailsDialog, type PropertyDetails } from "@/components/property-details-dialog";
import { DEMO_MODE } from "@/lib/demo/config";
import { clearDemoSession } from "@/lib/data/browser-repository";

export type Home = {
  id: string; name: string; location: string; price: number;
  beds: number; baths: number; area: number; image: string | null; images?: string; type: string;
  intent?: string; status?: string; workspaceHref?: string;
  floorNumber: number; totalFloors: number | null; carParking: number; twoWheelerParking: number;
  description?: string; amenities?: string; furnishing?: string; ageYears?: number | null; postalCode?: string;
  securityDeposit?: number | null; maintenanceFee?: number | null; availableFrom?: string | null;
  lat?: number | null; lng?: number | null; address?: string; ownerName?: string; ownerPhone?: string; ownerEmail?: string;
};
type IconName = "arrow" | "search" | "pin" | "heart" | "menu" | "close" | "home" | "check" | "bed" | "area";
function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
    pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
    heart: <path d="M20 9c0 4.5-8 10-8 10S4 13.5 4 9a4.5 4.5 0 0 1 8-2.7A4.5 4.5 0 0 1 20 9Z" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    home: <><path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    bed: <><path d="M3 18v-7h18v7M3 15h18M5 11V6h14v5M8 8h3m2 0h3" /></>,
    area: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 4l6 6m10 10-6-6" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

function PropertyCard({ home, agencyWorkspace = false }: { home: Home; agencyWorkspace?: boolean }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const propertyDetails: PropertyDetails = {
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
  return (
    <article className="home-card">
      <div className="home-card-visual">
        <button type="button" className="home-card-image home-card-image-button" onClick={() => setDetailsOpen(true)} aria-label={`View ${home.name}`}>
          {home.image && !imageFailed ? <Image src={home.image} alt={home.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 33vw" unoptimized={home.image.startsWith("https://")} onError={() => setImageFailed(true)} /> : <span className="photo-unavailable"><Icon name="home" size={36} /><span>Photos coming soon</span></span>}
        </button>
        <span className="home-card-tag">{agencyWorkspace ? home.status : `For ${home.intent || "sale"}`}</span>
      </div>
      <div className="home-card-body">
        <p className="home-card-price">{money(home.price)}</p>
        <h3><button type="button" className="home-card-title-button" onClick={() => setDetailsOpen(true)}>{home.name}</button></h3>
        <p className="home-card-location"><Icon name="pin" size={16} />{home.location}</p>
        <div className="home-card-specs"><span><Icon name="bed" size={17} />{home.beds} beds</span><span>{home.baths} baths</span><span><Icon name="area" size={16} />{home.area.toLocaleString("en-IN")} sq ft</span></div>
        <p className="home-card-extra">
          {agencyWorkspace ? `${home.intent} · ` : ""}{home.type} · {home.floorNumber === 0 ? "Ground floor" : `Floor ${home.floorNumber}`}
          {home.totalFloors ? ` of ${home.totalFloors}` : ""}
          · {home.carParking} car · {home.twoWheelerParking} two-wheeler parking
        </p>
        <div className="home-card-actions">
          <button type="button" className="home-card-details-button" onClick={() => setDetailsOpen(true)}>View details</button>
          {agencyWorkspace && home.workspaceHref && <Link href={home.workspaceHref}>Edit property</Link>}
        </div>
      </div>
      {detailsOpen && <PropertyDetailsDialog property={propertyDetails} onClose={() => setDetailsOpen(false)} />}
    </article>
  );
}

export default function HomeClient({
  homes,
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
  year: number;
  agencyName?: string;
  agencyPhone?: string;
  agencyAddress?: string;
  agencyLat?: number | null;
  agencyLng?: number | null;
  canEditAgency?: boolean;
  realEstateGuideEnabled?: boolean;
}) {
  const businessEmail = process.env.NEXT_PUBLIC_BUSINESS_EMAIL || "hello@waseemrealty.com";
  const [menuOpen, setMenuOpen] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const visible = homes.slice(0, 6);

  function submitContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const subject = `Waseem Realty workspace enquiry - ${String(form.get("agency") || "Agency")}`;
    const body = [
      `Name: ${String(form.get("name") || "")}`,
      `Agency: ${String(form.get("agency") || "")}`,
      `Email: ${String(form.get("email") || "")}`,
      "",
      String(form.get("message") || ""),
    ].join("\n");
    window.location.href = `mailto:${businessEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  useEffect(() => {
    const root = pageRef.current;
    if (!root || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); } });
    }, { threshold: 0.1 });
    root.querySelectorAll("[data-reveal]").forEach(element => observer.observe(element));
    root.classList.add("motion-ready");
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") { setMenuOpen(false); menuButton.current?.focus(); } };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  return (
    <div className="realty-home" ref={pageRef} id="top">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header className="home-header">
        <Link href="/" className="home-brand" aria-label={`${agencyName || "Waseem Realty"} home`}><span className="home-monogram">{agencyName ? agencyName.trim().slice(0, 1).toUpperCase() : "W"}</span><span>{agencyName || "WASEEM REALTY"}<small>{agencyName ? "AGENCY WORKSPACE" : "REAL ESTATE WORKSPACE"}</small></span></Link>
        <nav id="home-navigation" className={`home-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          {agencyName ? (
            <>
              <Link href="/dashboard" onClick={() => setMenuOpen(false)}>Workspace</Link>
              <Link href="/dashboard/properties" onClick={() => setMenuOpen(false)}>My properties</Link>
              <Link href="/dashboard/properties/new" onClick={() => setMenuOpen(false)}>Add property</Link>
              {realEstateGuideEnabled && <Link href="/dashboard#guide" onClick={() => setMenuOpen(false)}>Property guide</Link>}
            </>
          ) : (
            <>
              {DEMO_MODE && <Link href="/demo" onClick={() => setMenuOpen(false)}>Try the demo</Link>}
              <Link href="/login" onClick={() => setMenuOpen(false)}>Agency sign in</Link>
              <Link href="/guide" onClick={() => setMenuOpen(false)}>Property guide</Link>
              <a href="#our-approach" onClick={() => setMenuOpen(false)}>Our approach</a>
              <Link href="/register" className="nav-agencies" onClick={() => setMenuOpen(false)}>For agencies <Icon name="arrow" size={15} /></Link>
            </>
          )}
        </nav>
        <div className="home-header-actions">
          {agencyName
            ? <form action={logout} onSubmit={() => { if (DEMO_MODE) clearDemoSession(); }}><button className="home-sign-in" type="submit">Sign out</button></form>
            : <Link href="/login" className="home-sign-in">Sign in <Icon name="arrow" size={16} /></Link>}
          <button ref={menuButton} type="button" className="home-menu-button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="home-navigation" onClick={() => setMenuOpen(value => !value)}><Icon name={menuOpen ? "close" : "menu"} /></button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className="home-hero" aria-labelledby="hero-title">
          <div className="home-hero-copy">
            <p className="home-eyebrow"><span />A PRIVATE SPACE FOR LOCAL AGENCIES</p>
            <h1 id="hero-title">{agencyName ? <>Your agency.<br />Your properties.<br /><em>Your workspace.</em></> : <>Your agency.<br />Your properties.<br /><em>Your workspace.</em></>}</h1>
            <p className="home-hero-description">{agencyName ? `Welcome to ${agencyName}. Manage your property listings and agency details from one place.` : "Sign in to your approved agency workspace to view and manage your own property listings."}</p>
            <Link href={agencyName ? "#discover" : "/login"} className="home-link">{agencyName ? "View your properties" : "Agency sign in"} <Icon name="arrow" size={19} /></Link>
            <div className="hero-detail"><span className="hero-detail-icon"><Icon name="home" size={22} /></span><p>Your listings.<br /><strong>{agencyName ? "Your agency workspace." : "Private to your agency."}</strong></p></div>
          </div>
          <div className="home-hero-visual">
            <Image src="/images/architecture.jpg" alt="Light-filled contemporary home opening onto a landscaped courtyard" fill preload sizes="(max-width: 800px) 100vw, 55vw" className="hero-architecture" />
            <div className="hero-image-shade" />
            <span className="hero-photo-label">THE ART OF FEELING AT HOME</span>
            <div className="hero-caption"><span className="hero-caption-star" aria-hidden="true">✳</span><p>Room for<br /><em>what matters.</em></p></div>
            <span className="hero-photo-credit">A little inspiration for your next chapter.</span>
          </div>
        </section>

        {!agencyName && <div className="home-search-wrap"><div className="home-assurances"><span><Icon name="check" size={15} />Your listings stay in your agency</span><span><Icon name="check" size={15} />Secure team access</span><span><Icon name="check" size={15} />Sign in to continue</span></div></div>}

        {agencyName ? (
          <section id="discover" className="home-section discover-section" aria-labelledby="discover-heading" data-reveal>
            <div className="home-section-heading"><div><p className="home-eyebrow">PRIVATE PROPERTY WORKSPACES</p><h2 id="discover-heading">Your listings. Your workspace.</h2><p>{agencyName} workspace includes this agency&apos;s listings only. Open a listing to see its details, or choose edit to update it.</p></div><Link href="/dashboard/properties" className="home-link">Manage all properties <Icon name="arrow" size={19} /></Link></div>
            {visible.length ? <div className="home-property-grid">{visible.map(home => <PropertyCard key={home.id} home={home} agencyWorkspace />)}</div> : <div className="home-empty"><span className="home-empty-icon"><Icon name="home" size={30} /></span><h3>No properties yet.</h3><p>Add your agency&apos;s first property to see it here.</p><Link href="/dashboard/properties/new" className="home-button home-button-outline">Add a property <Icon name="arrow" size={18} /></Link></div>}
          </section>
        ) : <section className="home-section discover-section" aria-labelledby="public-listings-heading" data-reveal><div className="home-section-heading"><div><p className="home-eyebrow">AGENCY PROPERTY WORKSPACE</p><h2 id="public-listings-heading">Your listings stay yours.</h2><p>Sign in with an approved agency account to view that agency&apos;s properties. Listings from other agencies are not shown here.</p></div><div className="home-listing-cta"><Link href="/login" className="home-link">Sign in to your agency <Icon name="arrow" size={19} /></Link></div></div><div className="home-empty"><h3>Agency members only.</h3><p>Register your agency to request a workspace, or sign in to open your agency&apos;s property listings.</p><Link href="/register" className="home-button">Register an agency <Icon name="arrow" size={18} /></Link></div></section>}

        {agencyName ? (
          <section className="home-section home-agency-contact" aria-labelledby="agency-contact-heading">
            <div className="home-section-heading">
              <div>
                <p className="home-eyebrow">YOUR AGENCY PROFILE</p>
                <h2 id="agency-contact-heading">{agencyName}</h2>
                <p>Agency contact details shown only in this signed-in workspace.</p>
              </div>
              {canEditAgency && <Link className="home-link" href="/dashboard#agency-details">Update agency details <Icon name="arrow" size={19} /></Link>}
            </div>
            <div className="panel agency-details-copy">
              <p><strong>Phone</strong>{agencyPhone ? <a href={`tel:${agencyPhone}`}>{agencyPhone}</a> : <span>Phone not provided</span>}</p>
              <p><strong>Office</strong><span>{agencyAddress || "Address not provided"}</span></p>
              {agencyLat != null && agencyLng != null && <iframe className="agency-dashboard-map" title={`${agencyName} office location`} loading="lazy" src={`https://www.openstreetmap.org/export/embed.html?bbox=${agencyLng-.015},${agencyLat-.015},${agencyLng+.015},${agencyLat+.015}&layer=mapnik&marker=${agencyLat},${agencyLng}`} />}
            </div>
          </section>
        ) : (
          <section id="our-approach" className="home-approach" aria-labelledby="approach-heading">
          <div className="approach-visual"><Image src="/images/interior.jpg" alt="Warm neutral living room with natural materials and a sunlit seating area" fill sizes="(max-width: 800px) 100vw, 50vw" /><span className="approach-image-note">A home should feel like <em>you.</em></span></div>
          <div className="approach-copy" data-reveal><p className="home-eyebrow">REAL ESTATE. A LITTLE MORE HUMAN.</p><h2 id="approach-heading">A clear workspace.<br /><em>For your agency.</em></h2><p>Keep your agency&apos;s listings, team, and customer enquiries together in one secure workspace.</p><div className="approach-points"><div><span>01</span><p><strong>Your inventory.</strong>View and manage your agency&apos;s properties.</p></div><div><span>02</span><p><strong>Your team.</strong>Give approved members access to the same workspace.</p></div><div><span>03</span><p><strong>Your customers.</strong>Manage enquiries with your agency team.</p></div></div><Link href="/login" className="home-link">Sign in to your workspace <Icon name="arrow" size={19} /></Link></div>
          </section>
        )}

        {!agencyName && <section className="home-section home-paths" aria-labelledby="paths-heading" data-reveal><div className="home-section-heading"><div><p className="home-eyebrow">YOUR AGENCY WORKSPACE</p><h2 id="paths-heading">Keep every listing in its place.</h2></div><p>Private access for agency teams.</p></div><div className="home-path-grid">{[{ number: "01", title: "Already have an account?", text: "Sign in to see properties assigned to your agency.", href: "/login", action: "Agency sign in", icon: "home" }, { number: "02", title: "Need a workspace?", text: "Register your agency and request access.", href: "/register", action: "Register your agency", icon: "pin" }, { number: "03", title: "Your agency. More possibility.", text: "Bring your listings, your team, and your customers together.", href: "/register", action: "Get started", icon: "area" }].map(path => <Link href={path.href} className="home-path-card" key={path.number}><div className="path-card-top"><Icon name={path.icon as IconName} size={27} /><span>{path.number}</span></div><h3>{path.title}</h3><p>{path.text}</p><span className="path-card-action">{path.action}<Icon name="arrow" size={19} /></span></Link>)}</div></section>}

        {!agencyName && <section className="home-contact" aria-labelledby="contact-heading"><div className="home-contact-inner" data-reveal><span className="contact-star" aria-hidden="true">✳</span><p className="home-eyebrow">A WORKSPACE FOR YOUR AGENCY</p><h2 id="contact-heading">Let&apos;s make room<br />for <em>your agency.</em></h2><p>Tell us what your team needs. We&apos;ll help you find the right next step.</p><form className="home-contact-form" onSubmit={submitContact}><div><label htmlFor="contact-name">Your name</label><input id="contact-name" name="name" required maxLength={100} autoComplete="name" /></div><div><label htmlFor="contact-agency">Agency</label><input id="contact-agency" name="agency" required maxLength={120} autoComplete="organization" /></div><div><label htmlFor="contact-email">Business email</label><input id="contact-email" name="email" type="email" required maxLength={254} autoComplete="email" /></div><div className="home-contact-message"><label htmlFor="contact-message">How can we help?</label><textarea id="contact-message" name="message" required maxLength={2000} rows={4} /></div><button className="home-button home-button-cream" type="submit">Contact Waseem Realty <Icon name="arrow" size={19} /></button></form><p className="home-contact-email">Or email us at <a href={`mailto:${businessEmail}`}>{businessEmail}</a></p></div></section>}

        {!agencyName && <section className="home-section home-faq" aria-labelledby="faq-heading" data-reveal><div><p className="home-eyebrow">A LITTLE CLARITY</p><h2 id="faq-heading">Before you<br /><em>get started.</em></h2></div><div className="faq-list">{[{ question: "Who can see property listings?", answer: "Only signed-in members of an approved agency can see that agency's properties. Each agency sees only its own listings." }, { question: "Can one agency see another agency's listings?", answer: "No. Property listings and photos are restricted to the agency they belong to." }, { question: "How can I get an agency workspace?", answer: "Register your agency and wait for approval. After approval, your team can sign in and manage your own properties." }].map(item => <details key={item.question}><summary>{item.question}<span aria-hidden="true">+</span></summary><p>{item.answer}</p></details>)}</div></section>}
      </main>

      <footer className="home-footer"><div className="home-footer-top"><Link href="/" className="home-brand"><span className="home-monogram">{agencyName ? agencyName.trim().slice(0, 1).toUpperCase() : "W"}</span><span>{agencyName || "WASEEM REALTY"}<small>{agencyName ? "AGENCY WORKSPACE" : "REAL ESTATE WORKSPACE"}</small></span></Link><p>Thoughtful spaces.<br />New beginnings.</p><nav aria-label="Footer navigation">{agencyName ? <><Link href="/dashboard">Workspace</Link><Link href="/dashboard/properties">My properties</Link><Link href="/dashboard/properties/new">Add property</Link>{realEstateGuideEnabled && <Link href="/dashboard#guide">Property guide</Link>}</> : <><Link href="/login">Agency sign in</Link><Link href="/register">For agencies</Link><Link href="/guide">Property guide</Link></>}<a href={`mailto:${businessEmail}`}>Email {businessEmail} <Icon name="arrow" size={15} /></a></nav></div><div className="home-footer-bottom"><span>© {year} {agencyName || "Waseem Realty"}. All rights reserved.</span><a href="#top">Back to top ↑</a></div></footer>
    </div>
  );
}
