"use client";

import { useState, useTransition } from "react";
import { updateAgencyQrEnquiry } from "@/app/actions";

export function AgencyQrUpdateForm({ agencyId }: { agencyId: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  function submit(form: FormData) {
    startTransition(async () => {
      const result = await updateAgencyQrEnquiry(form);
      setMessage(result.message);
      setSuccess(result.ok);
    });
  }

  return <section className="agency-qr-update">
    <button className="agency-qr-update-toggle" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>Already sent an enquiry? Update your details</button>
    {open && <form action={submit} className="agency-qr-form">
      <input type="hidden" name="agency_id" value={agencyId} />
      <label className="agency-qr-honeypot" aria-hidden="true">Leave this blank<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <label>Current mobile number<input name="current_phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} required /></label>
      <label>Six-digit code<input name="code" inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={6} pattern="[0-9]{6}" required /></label>
      <label>Your name<input name="name" autoComplete="name" maxLength={100} required /></label>
      <label>Updated mobile number<input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={25} required /></label>
      <label>Email (optional)<input name="email" type="email" autoComplete="email" maxLength={254} /></label>
      <label>Looking to<select name="intent" defaultValue="buy"><option value="buy">Buy</option><option value="sell">Sell</option><option value="rent">Rent</option><option value="lease">Lease</option></select></label>
      <label className="agency-qr-requirements">Updated requirements<textarea name="requirements" minLength={10} maxLength={2000} rows={4} required /></label>
      <button className="btn" type="submit" disabled={pending}>{pending ? "Updating…" : "Update enquiry"}</button>
      {message && <p className={success ? "agency-qr-success" : "agency-qr-error"} role={success ? "status" : "alert"}>{message}</p>}
    </form>}
  </section>;
}
