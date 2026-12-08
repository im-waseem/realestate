import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { LoanLeadActionForm } from "@/components/dashboard/loan-lead-action-form";
import { requireAgencyFeature } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import { loanStatusLabel } from "@/lib/loan-status";

export default async function AgencyLoanDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAgencyFeature("loans");
  if (!user.agency_id || user.role === "super_admin") notFound();
  const { id } = await params;
  const db = await createSupabaseServerClient();
  const [leadResult, historyResult] = await Promise.all([
    db.from("loan_leads").select("*").eq("id", id).eq("agency_id", user.agency_id).maybeSingle(),
    db.from("loan_lead_history").select("actor_name,event_type,from_status,to_status,remark,created_at").eq("loan_lead_id", id).order("created_at"),
  ]);
  const lead = supabaseData(leadResult.data, leadResult.error, "Unable to load loan request");
  if (!lead) notFound();
  const history = supabaseData(historyResult.data, historyResult.error, "Unable to load status history");
  const editable = ["draft", "info_requested"].includes(lead.status);
  return (
    <DashboardRouteShell user={user} title="Loans">
      <main className="workspace editor agency-workspace">
        <div className="workspace-title">
          <div>
            <p className="kicker">LOAN REQUEST · {loanStatusLabel(lead.status).toUpperCase()}</p>
            <h1>{[lead.first_name, lead.middle_name].filter(Boolean).join(" ") || lead.customer_name}</h1>
          </div>
          <Link className="btn small workspace-secondary" href="/dashboard/loans">← Back to applications</Link>
        </div>
        <p className="muted">{lead.admin_remarks || "Track your request and respond to any information request from the admin."}</p>
        <section className="panel dashboard-section">
          <h2>Applicant details</h2>
          <dl className="admin-detail-dl">
            <div><dt>Mother</dt><dd>{lead.mother_name || "Not collected"}</dd></div>
            <div><dt>Father</dt><dd>{lead.father_name || "Not collected"}</dd></div>
            <div><dt>Date of birth</dt><dd>{lead.date_of_birth || "Not collected"}</dd></div>
            <div><dt>Phone</dt><dd>{lead.phone}</dd></div>
            <div><dt>Email</dt><dd>{lead.email}</dd></div>
            <div><dt>PIN</dt><dd>{lead.pincode || "Not collected"}</dd></div>
            <div><dt>Address</dt><dd>{lead.applicant_address || "Not collected"}</dd></div>
            <div><dt>City</dt><dd>{lead.city}</dd></div>
            <div><dt>Loan type</dt><dd>{lead.loan_type}</dd></div>
            <div><dt>Requested</dt><dd>₹{Number(lead.loan_amount).toLocaleString("en-IN")}</dd></div>
          </dl>
          <p className="muted">No documents are requested or stored in the loan application flow.</p>
          <p><strong>Admin remarks:</strong> {lead.admin_remarks || "No remarks yet."}</p>
        </section>
        {editable && (
          <LoanLeadActionForm type="submit" className="panel dashboard-section stack">
            <input type="hidden" name="id" value={id} />
            <label className="checkbox-inline"><input type="checkbox" name="consent" value="on" required /> Customer has consented to this loan application</label>
            <div><button className="btn">Send to admin</button></div>
          </LoanLeadActionForm>
        )}
        <section className="panel dashboard-section">
          <h2>Status timeline</h2>
          {history.length ? history.map((event, index) => (
            <div className="workspace-card" key={index}>
              <p><strong>{loanStatusLabel(event.to_status || event.event_type)}</strong> · {event.actor_name}</p>
              <p className="muted">{new Date(event.created_at).toLocaleString("en-IN")}{event.remark ? ` · ${event.remark}` : ""}</p>
            </div>
          )) : <p className="muted">No status updates recorded yet.</p>}
        </section>
      </main>
    </DashboardRouteShell>
  );
}
