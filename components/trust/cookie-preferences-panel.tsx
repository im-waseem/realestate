"use client";

import { useEffect, useState } from "react";
import {
  ANALYTICS_CONSENT_EVENT,
  ANALYTICS_CONSENT_KEY,
  setAnalyticsConsent,
} from "@/components/analytics-gate";
import styles from "./trust.module.css";

export function CookiePreferencesPanel() {
  const [choice, setChoice] = useState<"unset" | "accepted" | "essential">("unset");
  const [savedNotice, setSavedNotice] = useState("");

  useEffect(() => {
    const sync = () => {
      try {
        const value = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
        setChoice(value === "accepted" || value === "essential" ? value : "unset");
      } catch {
        setChoice("essential");
      }
    };
    sync();
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sync);
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, sync);
  }, []);

  function updateAnalytics(next: "accepted" | "essential") {
    setAnalyticsConsent(next);
    setChoice(next);
    setSavedNotice(
      next === "accepted"
        ? "Preference saved: Essential storage + aggregate Vercel Web Analytics enabled."
        : "Preference saved: Essential storage only. Optional Web Analytics is turned off.",
    );
  }

  function clearOptionalLocalData() {
    try {
      window.localStorage.removeItem("nammabhoomi-saved-ids");
      setSavedNotice("Cleared saved property shortlist from browser local storage.");
    } catch {
      setSavedNotice("Could not clear browser local storage.");
    }
  }

  return (
    <section className={styles.formCard} id="cookie-preferences" aria-labelledby="cookie-prefs-heading">
      <div className={styles.formHeading}>
        <p className="kicker" style={{ margin: "0 0 6px" }}>CONSENT &amp; BROWSER STORAGE CONTROLS</p>
        <h2 id="cookie-prefs-heading">Manage your preferences</h2>
        <p>
          Strictly necessary session cookies remain active when you sign in to an agency workspace. Optional aggregate Web Analytics can be switched on or off below.
        </p>
      </div>

      <div style={{ display: "grid", gap: 14 }}>
        <div className={styles.metaPills}>
          <span className={styles.metaPill}>
            Current setting:{" "}
            <strong>
              {choice === "accepted"
                ? "Essential + Web Analytics"
                : choice === "essential"
                  ? "Essential only"
                  : "Not chosen yet (analytics paused)"}
            </strong>
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button
            type="button"
            className={choice === "essential" ? styles.submitBtn : styles.secondaryLink}
            onClick={() => updateAnalytics("essential")}
          >
            Use Essential Storage Only
          </button>
          <button
            type="button"
            className={choice === "accepted" ? styles.submitBtn : styles.secondaryLink}
            onClick={() => updateAnalytics("accepted")}
          >
            Allow Vercel Web Analytics
          </button>
          <button
            type="button"
            className={styles.secondaryLink}
            onClick={clearOptionalLocalData}
          >
            Clear Saved Shortlist
          </button>
        </div>

        {savedNotice && (
          <div className={styles.statusSuccess} role="status">
            {savedNotice}
          </div>
        )}
      </div>
    </section>
  );
}
