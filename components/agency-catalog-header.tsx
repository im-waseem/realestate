"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { PagesDropdown, PLATFORM_PAGE_LINKS } from "@/components/nav-menus";
import { ThemeToggle } from "@/components/theme-toggle";

type AgencyCatalogHeaderProps = {
  agencyName: string;
  agencySubtitle: string;
  agencySlug: string;
  logoUrl?: string | null;
  hasAgency: boolean;
};

export function AgencyCatalogHeader({
  agencyName,
  agencySubtitle,
  agencySlug,
  logoUrl,
  hasAgency,
}: AgencyCatalogHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const basePath = hasAgency ? `/${encodeURIComponent(agencySlug)}` : "/";

  return (
    <header ref={headerRef} className="nb-header">
      <div className="nb-header-bar">
        <Link href={basePath} className="nb-brand" aria-label={`${agencyName} catalog`}>
          {logoUrl ? (
            <Image
              src={logoUrl}
              alt={`${agencyName} logo`}
              width={34}
              height={34}
              unoptimized
              className="nb-brand-mark"
              style={{ width: 34, height: 34, objectFit: "cover", borderRadius: 10 }}
            />
          ) : (
            <BrandMark size={34} />
          )}
          <span className="nb-brand-text">
            <strong>{agencyName}</strong>
            <small>{agencySubtitle}</small>
          </span>
        </Link>

        <nav className="nb-nav" aria-label="Agency navigation">
          {hasAgency ? (
            <>
              <a href="#about-agency">About</a>
              <a href="#categories">Categories</a>
              <a href="#agency-listings-title">Properties</a>
              <a href="#agency-office">Office</a>
              <a href="#enquiry">Contact</a>
              <Link href="/">Marketplace</Link>
              <PagesDropdown />
            </>
          ) : (
            <>
              <Link href="/properties">Properties</Link>
              <Link href="/about">About</Link>
              <Link href="/guide">Property Guide</Link>
              <Link href="/contact">Contact</Link>
              <PagesDropdown />
            </>
          )}
        </nav>

        <div className="nb-header-actions">
          {hasAgency && (
            <a href="#property-search" className="nb-icon-btn" aria-label="Jump to property search" title="Search listings">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
            </a>
          )}
          <ThemeToggle compact />
          {hasAgency ? (
            <a href="#enquiry" className="nb-pill-cta">
              <span>Enquire Now</span>
              <span className="nb-pill-cta-circle" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14m-5-5 5 5-5 5" />
                </svg>
              </span>
            </a>
          ) : (
            <Link href="/properties" className="nb-pill-cta">
              <span>Browse Properties</span>
              <span className="nb-pill-cta-circle" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14m-5-5 5 5-5 5" />
                </svg>
              </span>
            </Link>
          )}
          <button
            ref={menuButtonRef}
            type="button"
            className="nb-menu-btn"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="nb-agency-mobile-nav"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {menuOpen ? <path d="m6 6 12 12M6 18 18 6" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
            <span className="nb-menu-label">Pages</span>
            <span className="nb-menu-caret" aria-hidden="true">{menuOpen ? "▴" : "▾"}</span>
          </button>
        </div>
      </div>

      <nav id="nb-agency-mobile-nav" className={`nb-mobile-drawer ${menuOpen ? "is-open" : ""}`} aria-label="Mobile navigation">
        {hasAgency ? (
          <>
            <a href="#agency-listings-title" onClick={() => setMenuOpen(false)}>Browse Properties</a>
            <a href="#about-agency" onClick={() => setMenuOpen(false)}>About {agencyName}</a>
            <a href="#agency-office" onClick={() => setMenuOpen(false)}>Office &amp; Location</a>
            <a href="#enquiry" onClick={() => setMenuOpen(false)}>Send Enquiry</a>
            <Link href="/" onClick={() => setMenuOpen(false)}>Namma Boomi Home</Link>
          </>
        ) : (
          <>
            <Link href="/properties" onClick={() => setMenuOpen(false)}>Browse Properties</Link>
            <Link href="/login" onClick={() => setMenuOpen(false)}>Agency Sign In</Link>
            <Link href="/register" onClick={() => setMenuOpen(false)}>List Your Property</Link>
          </>
        )}
        <details className="nb-mobile-pages-details" open>
          <summary>
            <span>All Pages &amp; Trust Center</span>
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
        <div className="nb-mobile-drawer-footer">
          <span className="muted" style={{ fontSize: 12 }}>Appearance</span>
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
