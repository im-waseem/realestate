"use client";

import { useState } from "react";
import { submitSupportContact } from "@/app/actions";
import { CONTACT_CATEGORIES } from "@/lib/site-config";
import { PrivacyConsent } from "./privacy-consent";
import styles from "./trust.module.css";

type Category = (typeof CONTACT_CATEGORIES)[number];

export function ContactForm({
  initialCategory = "General Enquiry",
  initialSubject = "",
}: {
  initialCategory?: string;
  initialSubject?: string;
}) {
  const matchedCategory = CONTACT_CATEGORIES.find(
    (item) => item.toLowerCase() === initialCategory.toLowerCase(),
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState(initialSubject);
  const [category, setCategory] = useState<Category>(matchedCategory || "General Enquiry");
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email address.";
    if (!/^[+\d ()-]{7,25}$/.test(phone.trim())) next.phone = "Enter a valid phone number.";
    if (subject.trim().length < 3) next.subject = "Enter a brief subject.";
    if (message.trim().length < 10) next.message = "Please enter at least 10 characters.";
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
      form.set("subject", subject.trim());
      form.set("category", category);
      form.set("message", message.trim());
      form.set("consent", consent ? "yes" : "no");
      form.set("website", website);

      const result = await submitSupportContact(form);
      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }
      setSuccess({ reference: result.reference || "", message: result.message });
      setName("");
      setEmail("");
      setPhone("");
      setSubject("");
      setMessage("");
      setConsent(false);
      setErrors({});
    } catch {
      setSubmitError("We could not reach the server right now. Please try again shortly.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.formCard} aria-labelledby="contact-form-heading">
      <div className={styles.formHeading}>
        <p className="kicker" style={{ margin: "0 0 6px" }}>SEND AN ENQUIRY</p>
        <h2 id="contact-form-heading">Write to NammaBhoomi</h2>
        <p>Select a category and include a few specifics so the right team can assist you.</p>
      </div>

      {success ? (
        <div className={styles.statusSuccess} role="status">
          <strong>Enquiry received</strong>
          <p style={{ margin: 0 }}>{success.message}</p>
          {success.reference && <span className={styles.refCode}>Reference: {success.reference}</span>}
          <div>
            <button
              type="button"
              className={styles.secondaryLink}
              onClick={() => setSuccess(null)}
            >
              Send another enquiry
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
            <input
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </label>

          <label className={styles.fieldLabel}>
            Full Name *
            <input
              name="name"
              required
              maxLength={100}
              autoComplete="name"
              placeholder="Your full name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name && <span className={styles.fieldError}>{errors.name}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Email Address *
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              placeholder="you@domain.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && <span className={styles.fieldError}>{errors.email}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Phone Number *
            <input
              name="phone"
              type="tel"
              required
              maxLength={25}
              autoComplete="tel"
              placeholder="+91 98..."
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              aria-invalid={Boolean(errors.phone)}
            />
            {errors.phone && <span className={styles.fieldError}>{errors.phone}</span>}
          </label>

          <label className={styles.fieldLabel}>
            Enquiry Category *
            <select
              name="category"
              value={category}
              onChange={(event) => setCategory(event.target.value as Category)}
            >
              {CONTACT_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className={`${styles.fieldLabel} ${styles.formFull}`}>
            Subject *
            <input
              name="subject"
              required
              maxLength={140}
              placeholder="Brief summary of your question or request"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              aria-invalid={Boolean(errors.subject)}
            />
            {errors.subject && <span className={styles.fieldError}>{errors.subject}</span>}
          </label>

          <label className={`${styles.fieldLabel} ${styles.formFull}`}>
            Message *
            <textarea
              name="message"
              required
              rows={5}
              maxLength={2000}
              placeholder="Share property details, city, or how our team can help..."
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              aria-invalid={Boolean(errors.message)}
            />
            {errors.message && <span className={styles.fieldError}>{errors.message}</span>}
          </label>

          <div className={styles.formFull}>
            <PrivacyConsent
              id="contact-privacy-consent"
              checked={consent}
              onChange={setConsent}
              error={errors.consent}
            />
          </div>

          <div className={styles.formFull}>
            <button type="submit" className={styles.submitBtn} disabled={pending}>
              {pending ? "Sending enquiry..." : "Submit Enquiry"} <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
