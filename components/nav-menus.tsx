"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { UiIcon } from "@/components/ui-icon";

export const PLATFORM_PAGE_LINKS = [
  { href: "/properties", label: "Public Properties", tag: "Catalog" },
  { href: "/features", label: "Agency Software", tag: "SaaS" },
  { href: "/guide", label: "Karnataka Guide", tag: "Guide" },
  { href: "/about", label: "About Us", tag: "Brand" },
  { href: "/faq", label: "FAQ", tag: "Help" },
  { href: "/safety", label: "Safety Center", tag: "Trust" },
  { href: "/contact", label: "Contact Us", tag: "Support" },
  { href: "/listing-policy", label: "Listing Policy", tag: "Rules" },
  { href: "/disclaimer", label: "Disclaimer", tag: "Legal" },
  { href: "/privacy-policy", label: "Privacy Policy", tag: "DPDP" },
  { href: "/terms-and-conditions", label: "Terms & Conditions", tag: "Legal" },
  { href: "/cookie-policy", label: "Cookie Policy", tag: "Storage" },
] as const;

export function PagesDropdown({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpenPath(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPath(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`nb-pages-dropdown ${className}`}>
      <button
        type="button"
        className={`nb-pages-trigger ${open ? "is-open" : ""}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpenPath((current) => (current === pathname ? null : pathname))}
      >
        <span>Pages</span>
        <span className="nb-pages-chevron" aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="nb-pages-menu" role="menu" aria-label="All marketplace and legal pages">
          <p className="nb-pages-menu-title">Discover &amp; Trust Center</p>
          <div className="nb-pages-menu-grid">
            {PLATFORM_PAGE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                className={pathname === item.href ? "is-active" : ""}
                onClick={() => setOpenPath(null)}
              >
                <span>{item.label}</span>
                <small>{item.tag}</small>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function PlatformMobileMenu({
  primaryLinks,
  ctaHref,
  ctaLabel,
  secondaryHref,
  secondaryLabel,
}: {
  primaryLinks: { href: string; label: string }[];
  ctaHref: string;
  ctaLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPath(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="platform-mobile-toggle"
        aria-label={open ? "Close pages menu" : "Open pages menu"}
        aria-expanded={open}
        aria-controls="platform-mobile-drawer"
        onClick={() => setOpenPath((current) => (current === pathname ? null : pathname))}
      >
        <UiIcon name={open ? "close" : "grid"} size={15} />
        <span>Pages</span>
        <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <nav
          id="platform-mobile-drawer"
          className="platform-mobile-drawer"
          aria-label="Mobile pages navigation"
        >
          <div className="nb-mobile-drawer-section">
            <p className="nb-mobile-section-label">Explore</p>
            <div className="nb-mobile-links-grid">
              {primaryLinks.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setOpenPath(null)}>
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <details className="nb-mobile-pages-details" open>
            <summary>
              <span>All Pages &amp; Policies</span>
              <span aria-hidden="true">▾</span>
            </summary>
            <div className="nb-mobile-links-grid">
              {PLATFORM_PAGE_LINKS.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setOpenPath(null)}>
                  <span>{item.label}</span>
                  <small>{item.tag}</small>
                </Link>
              ))}
            </div>
          </details>

          <div className="nb-mobile-actions-row">
            {secondaryHref && secondaryLabel && (
              <Link href={secondaryHref} className="nb-mobile-secondary-btn" onClick={() => setOpenPath(null)}>
                {secondaryLabel}
              </Link>
            )}
            <Link href={ctaHref} className="btn small" onClick={() => setOpenPath(null)}>
              {ctaLabel} →
            </Link>
          </div>

          <div className="nb-mobile-drawer-footer">
            <span className="muted" style={{ fontSize: 12 }}>Appearance</span>
            <ThemeToggle />
          </div>
        </nav>
      )}
    </>
  );
}
