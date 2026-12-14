"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { UiIcon } from "@/components/ui-icon";
import { SOCIAL_LINKS } from "@/lib/site-config";
import styles from "@/app/landing.module.css";

export function MarketingHeader({
  isHome = false,
  activeRoute,
  isAuthenticated = false,
  workspaceHref = "/dashboard",
  demoMode = false,
}: {
  isHome?: boolean;
  activeRoute?: "/about";
  isAuthenticated?: boolean;
  workspaceHref?: string;
  demoMode?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const sectionHref = (hash: string) => (isHome ? hash : `/${hash}`);

  const navItems = [
    { href: sectionHref("#platform"), label: "Platform" },
    { href: sectionHref("#features"), label: "Features" },
    { href: sectionHref("#for-agencies"), label: "Solutions" },
    { href: sectionHref("#how-it-works"), label: "How It Works" },
    { href: "/about", label: "About", active: activeRoute === "/about" },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <header className={styles.navbarWrap}>
      <div className={`${styles.navbar} ${scrolled ? styles.navbarScrolled : ""}`}>
        <Link href="/" className={styles.brandLink} aria-label="NammaBhoomi home">
          <BrandMark size={32} />
          <span className={styles.brandCopy}>
            <span className={styles.brandTitleRow}>
              <span className={styles.brandName}>NammaBhoomi</span>
            </span>
            <span className={styles.brandTag}>Agency OS</span>
          </span>
        </Link>

        <nav className={styles.navCenter} aria-label="Primary navigation">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.navLink} ${item.active ? styles.navLinkActive : ""}`}
              aria-current={item.active ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={styles.navRight}>
          {isAuthenticated ? (
            <Link href={workspaceHref} className={styles.navLoginLink}>
              Open Workspace
            </Link>
          ) : (
            <Link href="/login" className={styles.navLoginLink}>
              {demoMode ? "Demo Login" : "Login"}
            </Link>
          )}
          <ThemeToggle compact />
          <Link
            href={sectionHref("#book-demo")}
            className={`${styles.limeButton} ${styles.limeButtonCompact} ${styles.navDemoBtn}`}
          >
            Book a Demo
          </Link>
          <button
            ref={menuBtnRef}
            type="button"
            className={styles.mobileToggle}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="marketing-mobile-menu"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            <UiIcon name={mobileOpen ? "close" : "menu"} size={17} />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav id="marketing-mobile-menu" className={styles.mobileDrawer} aria-label="Mobile navigation">
          <div className={styles.mobileNavLinks}>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <Link href="/properties" onClick={() => setMobileOpen(false)}>
              Public Catalogue
            </Link>
          </div>
          <div className={styles.mobileNavActions}>
            <Link
              href={isAuthenticated ? workspaceHref : "/login"}
              className={styles.glassButton}
              onClick={() => setMobileOpen(false)}
            >
              {isAuthenticated ? "Open Workspace" : demoMode ? "Demo Login" : "Login"}
            </Link>
            <Link
              href={sectionHref("#book-demo")}
              className={styles.limeButton}
              onClick={() => setMobileOpen(false)}
            >
              Book a Demo
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

export function MarketingFooter({
  year,
  businessEmail,
  isHome = false,
}: {
  year: number;
  businessEmail: string;
  isHome?: boolean;
}) {
  const sectionHref = (hash: string) => (isHome ? hash : `/${hash}`);

  return (
    <footer className={styles.footerSection}>
      <div className={styles.container}>
        <div className={styles.footerLimeRule} aria-hidden="true" />

        <div className={styles.footerGrid}>
          <div className={`${styles.glassCard} ${styles.footerPanel}`}>
            <Link href="/" className={styles.brandLink} aria-label="NammaBhoomi home">
              <BrandMark size={34} />
              <span className={styles.brandCopy}>
                <span className={styles.brandTitleRow}>
                  <span className={styles.brandName}>NammaBhoomi</span>
                  <span className={styles.brandKannada} lang="kn">
                    ನಮ್ಮ ಭೂಮಿ
                  </span>
                </span>
                <span className={styles.brandTag}>Real Estate Agency Management Platform</span>
              </span>
            </Link>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: "var(--lp-text-secondary)" }}>
              Manage properties, customer enquiries, agents, deals, and your agency&apos;s branded online catalogue from one workspace.
            </p>
            <a
              href={`mailto:${businessEmail}`}
              style={{ fontSize: 13, fontWeight: 600, color: "var(--lp-text)", textDecoration: "underline" }}
            >
              {businessEmail}
            </a>
            {SOCIAL_LINKS.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, paddingTop: 4 }} aria-label="Social media">
                {SOCIAL_LINKS.map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: 12.5, color: "var(--lp-text-secondary)", textDecoration: "underline" }}
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className={`${styles.glassCard} ${styles.footerPanel}`}>
            <p className={styles.footerColTitle}>Product</p>
            <nav className={styles.footerLinks} aria-label="Product links">
              <Link href={sectionHref("#platform")}>Platform</Link>
              <Link href={sectionHref("#features")}>Features</Link>
              <Link href={sectionHref("#how-it-works")}>How It Works</Link>
              <Link href={sectionHref("#book-demo")}>Book a Demo</Link>
              <Link href="/features">Agency Software</Link>
              <Link href="/properties">Public Catalogue</Link>
            </nav>
          </div>

          <div className={`${styles.glassCard} ${styles.footerPanel}`}>
            <p className={styles.footerColTitle}>Company</p>
            <nav className={styles.footerLinks} aria-label="Company links">
              <Link href="/about">About</Link>
              <Link href="/contact">Contact</Link>
              <Link href="/faq">FAQ</Link>
              <Link href="/guide">Karnataka Guide</Link>
              <Link href="/register">Request Agency Access</Link>
            </nav>
          </div>

          <div className={`${styles.glassCard} ${styles.footerPanel}`}>
            <p className={styles.footerColTitle}>Legal</p>
            <nav className={styles.footerLinks} aria-label="Legal links">
              <Link href="/privacy-policy">Privacy Policy</Link>
              <Link href="/terms-and-conditions">Terms of Service</Link>
              <Link href="/disclaimer">Real Estate Disclaimer</Link>
              <Link href="/listing-policy">Property Listing Policy</Link>
              <Link href="/cookie-policy">Cookie Policy</Link>
              <Link href="/safety">Safety Center</Link>
            </nav>
          </div>
        </div>

        <div className={styles.footerBottom}>
          <span>© {year} NammaBhoomi. All rights reserved.</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            <Link href="/privacy-policy">Privacy</Link>
            <Link href="/terms-and-conditions">Terms</Link>
            <Link href="/safety">Safety</Link>
            <a href="#top">Back to top ↑</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
