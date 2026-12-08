"use client";

import { useState } from "react";
import { submitListingReport } from "@/app/actions";
import { REPORT_REASONS } from "@/lib/site-config";
import { PrivacyConsent } from "./privacy-consent";
import styles from "./trust.module.css";

type Reason = (typeof REPORT_REASONS)[number];

export function ReportListingForm({
  initialListing = "",
  initialAgency = "",
}: {
  initialListing?: string;
  initialAgency?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [listingRef, setListingRef] = useState(initialListing);
  const [agencyName, setAgencyName] = useState(initialAgency);
  const [reason, setReason] = useState<Reason>(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState<{ reference: string; message: string } | null>(null);

  function validate() {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = "Enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email address.";
    if (phone.trim() && !/^[+\d ()-]{7,25}$/.test(phone.trim())) next.phone = "Enter a valid phone number.";
    if (listingRef.trim().length < 2) next.listingRef = "Provide the listing ID, property title, or page URL.";
    if (details.trim().length < 10) next.details = "Describe what appears inaccurate or suspicious (at least 10 characters).";
    if (!consent) next.consent = "Please agree to the Terms & Conditions and acknowledge the Privacy Policy.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    if (!validate() || pending) return;
    setPending(true);
    try {
      const form = new FormData();
      form.set("name", name.trim());
      form.set("email", email.trim());
      form.set("phone", phone.trim());
      form.set("listing_reference", listingRef.trim());
      form.set("agency_name", agencyName.trim());
      form.set("reason", reason);
      form.set("details", details.trim());
      form.set("consent", consent ? "yes" : "no");
      form.set("website", website);

      const result = await submitListingReport(form);
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }
      setSuccess({ reference: result.reference || "", message: result.message });
      setDetails("");
      setConsent(false);
      setErrors({});
    } catch {
      setSubmitError("We could not submit this report right now. Please try again shortly.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.formCard} id="report" aria-labelledby="report-listing-heading">
      <div className={styles.formHeading}>
        <p className="kicker" style={{ margin: "0 0 6px" }}>TRUST &amp; MODERATION</p>
        <h2 id="report-listing-heading">Report a listing or suspicious behaviour</h2>
        <p>
          Flag inaccurate property claims, unauthorised listings, duplicate ads, or suspicious payment requests for platform review.
        </p>
      </div>

      {success ? (
        <div className={styles.statusSuccess} role="status">
          <strong>Report recorded</strong>
          <p style={{ margin: 0 }}>{success.message}</p>
          {success.reference && <span className={styles.refCode}>Report ID: {success.reference}</span>}
          <div>
            <button type="button" className={styles.secondaryLink} onClick={() => setSuccess(null)}>
              Submit another report
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className={styles.formGrid}>
          {submitError && (
            <div className={`${styles.statusError} ${styles.formFull}`} role="alert">
              {submitError}
            </div>
          )}

          <label className={styles.honeypot} aria-hidden="true">
            Leave blank
            <input name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </label>

          <label className={styles.fieldLabel}>
            Your Name *
            <input name="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
            {errors.name && <span className={styles.fieldError}>{errors.name}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Email Address *
            <input name="email" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@domain.com" />
            {errors.email && <span className={styles.fieldError}>{errors.email}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Phone Number (optional)
            <input name="phone" type="tel" maxLength={25} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98..." />
            {errors.phone && <span className={styles.fieldError}>{errors.phone}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Issue Category *
            <select name="reason" value={reason} onChange={(e) => setReason(e.target.value as Reason)}>
              {REPORT_REASONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.fieldLabel}>
            Listing ID, Title, or URL *
            <input
              name="listing_reference"
              required
              maxLength={300}
              value={listingRef}
              onChange={(e) => setListingRef(e.target.value)}
              placeholder="e.g. demo-property-01 or listing URL"
            />
            {errors.listingRef && <span className={styles.fieldError}>{errors.listingRef}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Agency Name (if known)
            <input
              name="agency_name"
              maxLength={150}
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
              placeholder="Agency shown on listing"
            />
          </label>

          <label className={`${styles.fieldLabel} ${styles.formFull}`}>
            What happened? *
            <textarea
              name="details"
              required
              rows={4}
              maxLength={2000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe the discrepancy, deceptive pricing, advance-payment demand, or verification concern..."
            />
            {errors.details && <span className={styles.fieldError}>{errors.details}</span>}
          </label>

          <div className={styles.formFull}>
            <PrivacyConsent
              id="report-privacy-consent"
              checked={consent}
              onChange={setConsent}
              error={errors.consent}
            />
          </div>

          <div className={styles.formFull}>
            <button type="submit" className={styles.submitBtn} disabled={pending}>
              {pending ? "Submitting report..." : "Report Listing"} <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
