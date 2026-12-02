"use client";

import { useState } from "react";
import Link from "next/link";

export function DemoRegistrationForm({ submittedInitially = false }: { submittedInitially?: boolean }) {
  const [submitted, setSubmitted] = useState(submittedInitially);

  if (submitted) return <section className="demo-register-success" role="status">
    <span aria-hidden="true">✓</span>
    <h3>Request received - demo mode</h3>
    <p>This was a demo submission. Nothing was sent to a server or saved.</p>
    <Link className="btn" href="/">Return to Waseem Realty</Link>
  </section>;

  return <form className="stack" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }}>
    <label>Contact name<input name="name" required maxLength={100} /></label>
    <label>Agency name<input name="agency" required maxLength={150} /></label>
    <label>Phone<input name="phone" type="tel" required maxLength={25} /></label>
    <label>Work email<input name="email" type="email" required maxLength={254} /></label>
    <label>RERA agent number<input name="rera_agent_number" required maxLength={100} /></label>
    <label>RERA state<input name="rera_state" required maxLength={100} /></label>
    <label>RERA certificate (PDF or JPG, up to 5 MB)<input name="rera_certificate" type="file" accept="application/pdf,.pdf,image/jpeg,.jpg,.jpeg" required /></label>
    <label>Password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /><small>At least 12 characters. Demo submissions do not create an account.</small></label>
    <button className="btn">Submit demo request →</button>
  </form>;
}
