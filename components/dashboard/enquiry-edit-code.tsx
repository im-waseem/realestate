"use client";

import { useState, useTransition } from "react";
import { generateAgencyQrEditCode } from "@/app/actions";

export function EnquiryEditCode({ leadId, agencyId }: { leadId: string; agencyId: string }) {
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  function issue() {
    const form = new FormData();
    form.set("lead_id", leadId);
    form.set("agency_id", agencyId);
    startTransition(async () => {
      const result = await generateAgencyQrEditCode(form);
      setMessage(result.message);
      setCode(result.ok ? result.code || "" : "");
      setExpiresAt(result.expiresAt || "");
    });
  }

  return <section className="enquiry-edit-code">
    <div><p className="kicker">CUSTOMER SELF-SERVICE</p><strong>QR enquiry edit code</strong><p className="muted">Generate a six-digit code and share it with the customer. It expires at the end of your agency&apos;s edit window.</p></div>
    <button type="button" className="btn small workspace-secondary" disabled={pending} onClick={issue}>{pending ? "Generating…" : code ? "Generate new code" : "Generate 6-digit code"}</button>
    {message && <p role={code ? "status" : "alert"}>{message}</p>}
    {code && <div className="enquiry-edit-code-result"><strong aria-label={`Six-digit edit code ${code}`}>{code}</strong><span>Expires {new Date(expiresAt).toLocaleString()}</span><small>Share this code privately. A new code replaces the previous one.</small></div>}
  </section>;
}
