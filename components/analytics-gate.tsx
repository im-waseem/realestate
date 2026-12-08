"use client";

import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { useEffect, useState } from "react";
import styles from "@/components/trust/trust.module.css";

export const ANALYTICS_CONSENT_KEY = "nammabhoomi-analytics-consent";
export const ANALYTICS_CONSENT_EVENT = "nammabhoomi:analytics-consent";

type ConsentState = "unset" | "accepted" | "essential";

function readConsent(): ConsentState {
  if (typeof window === "undefined") return "essential";
  try {
    const raw = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    if (raw === "accepted" || raw === "essential") return raw;
    return "unset";
  } catch {
    return "essential";
  }
}

export function setAnalyticsConsent(choice: "accepted" | "essential") {
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, choice);
    window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: choice }));
  } catch {
    // Ignore storage errors if blocked.
  }
}

export function AnalyticsGate() {
  const [consent, setConsent] = useState<ConsentState>("essential");

  useEffect(() => {
    queueMicrotask(() => setConsent(readConsent()));
    const handleUpdate = () => setConsent(readConsent());
    window.addEventListener(ANALYTICS_CONSENT_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  return (
    <>
      {consent === "accepted" && <Analytics />}
      {consent === "unset" && (
        <aside className={styles.cookieBanner} aria-label="Cookie and analytics preferences">
          <p className={styles.cookieBannerTitle}>Cookies &amp; privacy choices</p>
          <p className={styles.cookieBannerText}>
            NammaBhoomi uses strictly necessary session cookies and local browser storage for your theme and saved properties. You can also allow optional Vercel Web Analytics for aggregate traffic measurement.
          </p>
          <div className={styles.cookieBannerActions}>
            <button
              type="button"
              className={styles.submitBtn}
              style={{ minHeight: 36, padding: "7px 14px", fontSize: 12 }}
              onClick={() => {
                setAnalyticsConsent("accepted");
                setConsent("accepted");
              }}
            >
              Allow analytics
            </button>
            <button
              type="button"
              className={styles.secondaryLink}
              onClick={() => {
                setAnalyticsConsent("essential");
                setConsent("essential");
              }}
            >
              Essential only
            </button>
            <Link
              href="/cookie-policy"
              style={{ fontSize: 12, fontWeight: 600, color: "var(--nb-accent-strong)", marginLeft: "auto" }}
            >
              Cookie Policy
            </Link>
          </div>
        </aside>
      )}
    </>
  );
}
