"use client";

import { useState } from "react";
import { submitPrivacyRequest } from "@/app/actions";
import { PRIVACY_REQUEST_TYPES } from "@/lib/site-config";
import { PrivacyConsent } from "./privacy-consent";
import styles from "./trust.module.css";

type RequestType = (typeof PRIVACY_REQUEST_TYPES)[number];

export function PrivacyRequestForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [requestType, setRequestType] = useState<RequestType>("Data access request");
  const [accountContext, setAccountContext] = useState("Property enquirer / Visitor");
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter the email associated with your enquiry or account.";
    if (accountContext.trim().length < 2) next.accountContext = "Specify your relationship with NammaBhoomi.";
    if (details.trim().length < 10) next.details = "Describe your request (at least 10 characters).";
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
      form.set("request_type", requestType);
      form.set("account_context", accountContext.trim());
      form.set("details", details.trim());
      form.set("consent", consent ? "yes" : "no");
      form.set("website", website);

      const result = await submitPrivacyRequest(form);
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }
      setSuccess({ reference: result.reference || "", message: result.message });
      setDetails("");
      setConsent(false);
      setErrors({});
    } catch {
      setSubmitError("We could not submit your privacy request right now. Please try again shortly.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.formCard} id="privacy-request" aria-labelledby="privacy-request-heading">
      <div className={styles.formHeading}>
        <p className="kicker" style={{ margin: "0 0 6px" }}>DATA RIGHTS &amp; DELETION</p>
        <h2 id="privacy-request-heading">Submit a privacy or account deletion request</h2>
        <p>
          Exercise your rights under the Digital Personal Data Protection Act, 2023 to request data access, correction, account deletion, or lodge a privacy concern.
        </p>
      </div>

      {success ? (
        <div className={styles.statusSuccess} role="status">
          <strong>Request queued for verification</strong>
          <p style={{ margin: 0 }}>{success.message}</p>
          {success.reference && <span className={styles.refCode}>Privacy Ref: {success.reference}</span>}
          <div>
            <button type="button" className={styles.secondaryLink} onClick={() => setSuccess(null)}>
              Submit another privacy request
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
            Full Name *
            <input name="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" />
            {errors.name && <span className={styles.fieldError}>{errors.name}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Email Address *
            <input name="email" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@domain.com" />
            {errors.email && <span className={styles.fieldError}>{errors.email}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Request Type *
            <select name="request_type" value={requestType} onChange={(e) => setRequestType(e.target.value as RequestType)}>
              {PRIVACY_REQUEST_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.fieldLabel}>
            Account / Role Context *
            <select name="account_context" value={accountContext} onChange={(e) => setAccountContext(e.target.value)}>
              <option value="Property enquirer / Visitor">Property enquirer / Visitor</option>
              <option value="Agency administrator">Agency administrator</option>
              <option value="Agency team agent">Agency team agent</option>
              <option value="Property owner / Loan applicant">Property owner / Loan applicant</option>
            </select>
          </label>

          <label className={`${styles.fieldLabel} ${styles.formFull}`}>
            Request Details *
            <textarea
              name="details"
              required
              rows={4}
              maxLength={2000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Specify the data to access, correct, or erase (including agency name or enquiry reference if known)..."
            />
            {errors.details && <span className={styles.fieldError}>{errors.details}</span>}
          </label>

          <div className={styles.formFull}>
            <PrivacyConsent
              id="privacy-request-consent"
              checked={consent}
              onChange={setConsent}
              error={errors.consent}
            />
          </div>

          <div className={styles.formFull}>
            <button type="submit" className={styles.submitBtn} disabled={pending}>
              {pending ? "Recording request..." : "Submit Privacy Request"} <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
