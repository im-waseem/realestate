"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { UiIcon } from "@/components/ui-icon";
import { PremiumFooter } from "@/components/marketing/PremiumFooter";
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
            href="/register"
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
              href="/register"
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
  return (
    <PremiumFooter
      year={year}
      businessEmail={businessEmail}
      isHome={isHome}
    />
  );
}
