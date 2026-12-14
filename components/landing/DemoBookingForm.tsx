"use client";

import { useState } from "react";
import { submitDemoRequest } from "@/app/actions";
import { PrivacyConsent } from "@/components/trust/privacy-consent";
import styles from "@/app/landing.module.css";

export function DemoBookingForm() {
  const [name, setName] = useState("");
  const [agency, setAgency] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState<{ reference: string; message: string } | null>(null);

  function validate() {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = "Enter your full name.";
    if (agency.trim().length < 2) next.agency = "Enter your agency name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid work email address.";
    if (!/^[+\d ()-]{7,25}$/.test(phone.trim())) next.phone = "Enter a valid phone number.";
    if (message.trim().length > 2000) next.message = "Message must be 2000 characters or fewer.";
    if (!consent) next.consent = "Please acknowledge the Privacy Policy and Terms before submitting.";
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
      form.set("agency", agency.trim());
      form.set("email", email.trim());
      form.set("phone", phone.trim());
      form.set("message", message.trim());
      form.set("consent", consent ? "yes" : "no");
      form.set("website", website);

      const result = await submitDemoRequest(form);
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }
      setSuccess({ reference: result.reference, message: result.message });
      setName("");
      setAgency("");
      setEmail("");
      setPhone("");
      setMessage("");
      setConsent(false);
      setErrors({});
    } catch {
      setSubmitError("We could not reach the server right now. Please try again shortly.");
    } finally {
      setPending(false);
    }
  }

  if (success) {
    return (
      <div className={`${styles.glassCard} ${styles.demoFormCard}`}>
        <div className={styles.alertSuccess} role="status" aria-live="polite">
          <strong>Demo request confirmed</strong>
          <p>{success.message}</p>
          {success.reference && <span className={styles.refPill}>Reference: {success.reference}</span>}
          <div style={{ marginTop: 6 }}>
            <button
              type="button"
              className={styles.glassButton}
              onClick={() => setSuccess(null)}
            >
              Submit another request
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${styles.glassCard} ${styles.demoFormCard}`}>
      <form onSubmit={handleSubmit} noValidate className={styles.demoFormGrid} aria-label="Book a demo form">
        {submitError && (
          <div className={`${styles.alertError} ${styles.formFieldFull}`} role="alert">
            {submitError}
          </div>
        )}

        <label className={styles.honeypot} aria-hidden="true">
          Leave this field blank
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </label>

        <label className={styles.fieldLabel} htmlFor="demo-name">
          Full name *
          <input
            id="demo-name"
            name="name"
            required
            maxLength={100}
            autoComplete="name"
            placeholder="Your full name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "demo-name-error" : undefined}
          />
          {errors.name && <span id="demo-name-error" className={styles.fieldError}>{errors.name}</span>}
        </label>

        <label className={styles.fieldLabel} htmlFor="demo-agency">
          Agency name *
          <input
            id="demo-agency"
            name="agency"
            required
            maxLength={140}
            autoComplete="organization"
            placeholder="Your real estate agency"
            value={agency}
            onChange={(event) => setAgency(event.target.value)}
            aria-invalid={Boolean(errors.agency)}
            aria-describedby={errors.agency ? "demo-agency-error" : undefined}
          />
          {errors.agency && <span id="demo-agency-error" className={styles.fieldError}>{errors.agency}</span>}
        </label>

        <label className={styles.fieldLabel} htmlFor="demo-email">
          Work email *
          <input
            id="demo-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder="you@agency.in"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "demo-email-error" : undefined}
          />
          {errors.email && <span id="demo-email-error" className={styles.fieldError}>{errors.email}</span>}
        </label>

        <label className={styles.fieldLabel} htmlFor="demo-phone">
          Phone number *
          <input
            id="demo-phone"
            name="phone"
            type="tel"
            required
            maxLength={25}
            autoComplete="tel"
            placeholder="+91 98..."
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? "demo-phone-error" : undefined}
          />
          {errors.phone && <span id="demo-phone-error" className={styles.fieldError}>{errors.phone}</span>}
        </label>

        <label className={`${styles.fieldLabel} ${styles.formFieldFull}`} htmlFor="demo-message">
          Message (optional)
          <textarea
            id="demo-message"
            name="message"
            rows={3}
            maxLength={2000}
            placeholder="Share your team size, city, or workflows you want to walk through..."
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? "demo-message-error" : undefined}
          />
          {errors.message && <span id="demo-message-error" className={styles.fieldError}>{errors.message}</span>}
        </label>

        <div className={styles.formFieldFull}>
          <PrivacyConsent
            id="demo-booking-consent"
            checked={consent}
            onChange={setConsent}
            error={errors.consent}
          />
        </div>

        <div className={styles.formFieldFull} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <button type="submit" className={styles.limeButton} disabled={pending}>
            {pending ? "Submitting request..." : "Book a Demo"} <span aria-hidden="true">→</span>
          </button>
          <span style={{ fontSize: 12, color: "var(--lp-text-muted)" }}>
            30 days free access after agency approval · No credit card required
          </span>
        </div>
      </form>
    </div>
  );
}
