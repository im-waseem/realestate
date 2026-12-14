"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { BUSINESS_EMAIL, FOOTER_SOCIAL_LINKS, SITE_NAME } from "@/lib/site-config";
import styles from "./PremiumFooter.module.css";

export function PremiumFooter({
  year = new Date().getFullYear(),
  businessEmail = BUSINESS_EMAIL,
  isHome = false,
  agencyName,
}: {
  year?: number;
  businessEmail?: string;
  isHome?: boolean;
  agencyName?: string;
}) {
  const sectionHref = (hash: string) => (isHome ? hash : `/${hash}`);
  const signatureRef = useRef<HTMLDivElement>(null);
  const [signatureVisible, setSignatureVisible] = useState(false);

  useEffect(() => {
    const node = signatureRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSignatureVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const handleBackToTop = () => {
    if (typeof window === "undefined") return;
    const prefersReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  };

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        {/* Section A — Top contact & social row */}
        <div className={styles.topRow}>
          <div className={styles.topLeft}>
            <p className={styles.topLead}>
              LET&apos;S BUILD BETTER REAL ESTATE BUSINESSES.
            </p>
            <Link href="/contact" className={styles.touchLink}>
              <span>GET IN TOUCH</span>
              <span className={styles.touchArrow} aria-hidden="true">↗</span>
            </Link>
          </div>

          <nav className={styles.socialNav} aria-label="Social media">
            {FOOTER_SOCIAL_LINKS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.socialLink}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        {/* Section B — Oversized contact headline */}
        <div className={styles.contactBand}>
          <a
            href={`mailto:${businessEmail}`}
            className={`${styles.contactTitle} footer-contact-title`}
          >
            <span>{businessEmail}</span>
            <span className={styles.contactArrow} aria-hidden="true">↗</span>
          </a>
        </div>

        {/* Section C — Footer information columns */}
        <div className={styles.columnsGrid}>
          <div className={styles.brandCol}>
            <Link
              href="/"
              className={styles.brandLockup}
              aria-label={`${agencyName || SITE_NAME} home`}
            >
              <BrandMark size={34} />
              <span className={styles.brandCopy}>
                <span className={styles.brandTitleRow}>
                  <span className={styles.brandName}>{agencyName || SITE_NAME}</span>
                  {!agencyName && (
                    <span className={styles.brandKannada} lang="kn">
                      ನಮ್ಮ ಭೂಮಿ
                    </span>
                  )}
                </span>
              </span>
            </Link>
            <p className={styles.brandTagline}>
              One workspace for real estate agencies to manage properties, customer enquiries, teams and business operations.
            </p>
            <a href={`mailto:${businessEmail}`} className={styles.brandEmail}>
              {businessEmail}
            </a>
          </div>

          <div className={styles.linkCol}>
            <p className={styles.colTitle}>Platform</p>
            <nav className={styles.colNav} aria-label="Platform links">
              <Link href={sectionHref("#platform")}>Platform</Link>
              <Link href={sectionHref("#features")}>Features</Link>
              <Link href={sectionHref("#how-it-works")}>How It Works</Link>
              <Link href="/features">Agency Software</Link>
              <Link href="/properties">Public Catalogue</Link>
              <Link href="/register">Book a Demo</Link>
            </nav>
          </div>

          <div className={styles.linkCol}>
            <p className={styles.colTitle}>Company</p>
            <nav className={styles.colNav} aria-label="Company links">
              <Link href="/about">About</Link>
              <Link href="/contact">Contact</Link>
              <Link href="/faq">FAQ</Link>
              <Link href="/guide">Karnataka Guide</Link>
              <Link href="/register">Request Agency Access</Link>
            </nav>
          </div>

          <div className={styles.linkCol}>
            <p className={styles.colTitle}>Legal</p>
            <nav className={styles.colNav} aria-label="Legal links">
              <Link href="/privacy-policy">Privacy Policy</Link>
              <Link href="/terms-and-conditions">Terms of Service</Link>
              <Link href="/disclaimer">Real Estate Disclaimer</Link>
              <Link href="/listing-policy">Property Listing Policy</Link>
              <Link href="/cookie-policy">Cookie Policy</Link>
              <Link href="/safety">Safety Center</Link>
            </nav>
          </div>
        </div>

        {/* Section D — Copyright row */}
        <div className={styles.bottomRow}>
          <span>
            © {year} {agencyName ? `${agencyName} · Powered by ${SITE_NAME}` : SITE_NAME}. All rights reserved.
          </span>
          <div className={styles.bottomLinks}>
            <Link href="/privacy-policy">Privacy</Link>
            <Link href="/terms-and-conditions">Terms</Link>
            <Link href="/safety">Safety</Link>
            <button
              type="button"
              onClick={handleBackToTop}
              className={styles.backToTopBtn}
            >
              Back to top ↑
            </button>
          </div>
        </div>
      </div>

      {/* Section E — Oversized NammaBhoomi brand signature */}
      <div
        ref={signatureRef}
        className={`${styles.signatureBand} ${signatureVisible ? styles.signatureVisible : ""}`}
        aria-label={SITE_NAME}
      >
        <div className={styles.signatureWordmark}>NAMMABHOOMI</div>
      </div>
    </footer>
  );
}
