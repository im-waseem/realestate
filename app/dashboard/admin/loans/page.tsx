import Link from "next/link";
import { notFound } from "next/navigation";
import { updateAgencyLoanFields, updateAgencyLoanProduct } from "@/app/actions";
import { LoanLeadActionForm } from "@/components/dashboard/loan-lead-action-form";
import { DeleteLoanLeadButton } from "@/components/dashboard/delete-loan-lead-button";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { formatInr, formatShortDate } from "@/components/dashboard/shared/format";
import { SuperAdminSubpageShell } from "@/components/dashboard/super-admin/SuperAdminShell";
import { loanStatusLabel } from "@/lib/loan-status";
import { requireUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";

const loanStatuses = [
  "draft",
  "info_requested",
  "submitted_to_admin",
  "under_review",
  "sanctioned",
  "disbursed",
  "rejected",
  "cancelled",
] as const;

export default async function AdminLoansPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  if (user.role !== "super_admin") notFound();

  const q = await searchParams;
  const page = Math.max(1, Number(q.page) || 1);
  const db = await createSupabaseServerClient();
  const [summaryResult, leadsResult, agenciesResult, typesResult, lendersResult, fieldSettingsResult, loanProductsResult] =
    await Promise.all([
      db
        .from("loan_summary_by_agency_v")
        .select("agency_id,agency_name,total_leads,submitted_to_admin,under_review,info_requested,sanctioned,disbursed,rejected")
        .order("agency_name"),
      (() => {
        let query = db
          .from("loan_leads_admin_v")
          .select(
            "id,agency_id,agency_name,loan_type_name,lender_name,customer_name,first_name,middle_name,mother_name,father_name,date_of_birth,pincode,applicant_address,phone,email,loan_amount,status,forwarded_at",
            { count: "exact" },
          )
          .order("created_at", { ascending: false });
        query = query.eq("agency_id", q.agency || "__select_an_agency__");
        if (loanStatuses.includes(q.status as (typeof loanStatuses)[number])) {
          query = query.eq("status", q.status as (typeof loanStatuses)[number]);
        }
        if (q.type) query = query.eq("loan_type", q.type);
        if (q.lender) query = query.eq("assigned_lender_id", q.lender);
        if (q.from) query = query.gte("forwarded_at", q.from);
        if (q.to) query = query.lte("forwarded_at", `${q.to}T23:59:59`);
        if (q.min) query = query.gte("loan_amount", Number(q.min));
        if (q.max) query = query.lte("loan_amount", Number(q.max));
        if (q.q) {
          const needle = q.q.replace(/[,%()]/g, " ");
          query = query.or(`customer_name.ilike.%${needle}%,phone.ilike.%${needle}%`);
        }
        return query.range((page - 1) * 25, page * 25 - 1);
      })(),
      db.from("agencies").select("id,name").order("name"),
      db.from("loan_types").select("code,name").order("sort_order"),
      db.from("lenders").select("id,name").order("name"),
      db.from("agency_loan_field_settings").select("agency_id,enabled_fields"),
      db.from("agency_loan_products").select("agency_id,loan_type,enabled"),
    ]);

  const summary = supabaseData(summaryResult.data, summaryResult.error, "Unable to load loan summary");
  const leads = supabaseData(leadsResult.data, leadsResult.error, "Unable to load loan applications");
  const agencies = supabaseData(agenciesResult.data, agenciesResult.error, "Unable to load agencies");
  const types = supabaseData(typesResult.data, typesResult.error, "Unable to load loan types");
  const lenders = supabaseData(lendersResult.data, lendersResult.error, "Unable to load lenders");
  const fieldSettings = supabaseData(fieldSettingsResult.data, fieldSettingsResult.error, "Unable to load loan field settings");
  const loanProducts = supabaseData(loanProductsResult.data, loanProductsResult.error, "Unable to load agency loan products");
  const selectedAgency = agencies.find((agency) => agency.id === q.agency);
  const visibleSummary = q.agency ? summary.filter((agency) => agency.agency_id === q.agency) : summary;
  const total = leadsResult.count || 0;
  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <SuperAdminSubpageShell user={user} title="Loan Applications" currentPath="/dashboard/admin/loans">
      <PageHeader
        eyebrow="Platform Administration"
        badge={selectedAgency ? selectedAgency.name : `${summary.length} agencies`}
        title="Loan Applications"
        subtitle="Review submitted loan requests, filter by agency or status, and configure agency intake controls."
        actions={
          <Link className="btn small workspace-secondary" href="/dashboard">
            ← Back to Overview
          </Link>
        }
      />

      {q.message && (
        <p className="notice" role="status">
          {q.message}
        </p>
      )}
      {q.settings === "updated" && (
        <p className="notice" role="status">
          Agency collection settings saved.
        </p>
      )}

      <section className="panel dashboard-section agency-loan-select">
        <div className="dashboard-section-heading">
          <div>
            <p className="kicker">AGENCY VIEW</p>
            <h2>Choose an agency</h2>
          </div>
          <p className="muted">Click an agency to load its loan summary, applications, and collection settings below.</p>
        </div>
        <form method="get" className="agency-loan-picker-form">
          <label>
            Agency
            <select name="agency" defaultValue={q.agency || ""}>
              <option value="">Select an agency</option>
              {agencies.map((agency) => (
                <option key={agency.id} value={agency.id}>
                  {agency.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn small">View agency</button>
        </form>
        <details className="agency-loan-filter-details">
          <summary>Additional application filters</summary>
          <form method="get" className="form-grid">
            {selectedAgency && <input type="hidden" name="agency" value={selectedAgency.id} />}
            <label>
              Status
              <select name="status" defaultValue={q.status || ""}>
                <option value="">All statuses</option>
                {loanStatuses.map((status) => (
                  <option key={status} value={status}>
                    {loanStatusLabel(status)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Loan type
              <select name="type" defaultValue={q.type || ""}>
                <option value="">All types</option>
                {types.map((type) => (
                  <option key={type.code} value={type.code}>
                    {type.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Lender
              <select name="lender" defaultValue={q.lender || ""}>
                <option value="">All lenders</option>
                {lenders.map((lender) => (
                  <option key={lender.id} value={lender.id}>
                    {lender.name}
                  </option>
                ))}
              </select>
            </label>
            <label>From<input type="date" name="from" defaultValue={q.from} /></label>
            <label>To<input type="date" name="to" defaultValue={q.to} /></label>
            <label>Minimum amount<input type="number" name="min" defaultValue={q.min} /></label>
            <label>Maximum amount<input type="number" name="max" defaultValue={q.max} /></label>
            <label>Applicant or phone<input name="q" defaultValue={q.q} /></label>
            <button className="btn small">Apply filters</button>
            <a
              className="btn small workspace-secondary"
              href={`/dashboard/admin/loans/export?${new URLSearchParams(Object.entries(q).filter((entry): entry is [string, string] => !!entry[1]))}`}
            >
              Export CSV
            </a>
          </form>
        </details>
      </section>

      <section id="agency-loan-details" className="panel dashboard-section">
        <h2>{selectedAgency ? `${selectedAgency.name} loan details` : "Loan details by agency"}</h2>
        {selectedAgency && (
          <p>
            <a href="#agency-loan-controls">Manage this agency&apos;s loan types and collected details ↓</a>
          </p>
        )}
        {visibleSummary.length ? (
          <div className="agency-loan-summary-grid">
            {visibleSummary.map((agency) => (
              <Link
                href={`/dashboard/admin/loans?agency=${encodeURIComponent(agency.agency_id)}#agency-loan-details`}
                className={`agency-loan-summary-card${q.agency === agency.agency_id ? " is-selected" : ""}`}
                key={agency.agency_id}
              >
                <strong>{agency.agency_name}</strong>
                <span>
                  Pending: <b>{agency.submitted_to_admin}</b>
                </span>
                <span>
                  Total {agency.total_leads} · in process {agency.under_review} · approved {agency.sanctioned} · disbursed {agency.disbursed}
                </span>
                <span className="agency-loan-open">View this agency →</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">
            {selectedAgency ? `No loan details have been submitted by ${selectedAgency.name} yet.` : "No agency loan details yet."}
          </p>
        )}
      </section>

      {selectedAgency && (
        <section className="panel dashboard-section agency-loan-results">
          <div className="agency-loan-results-heading">
            <h2>Applications</h2>
            <span>
              {total} {total === 1 ? "request" : "requests"}
            </span>
          </div>
          <div className="table-wrap agency-loan-applications">
            <table>
              <thead>
                <tr>
                  <th>Agency</th>
                  <th>Type</th>
                  <th>Lender</th>
                  <th>Applicant</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Forwarded</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id} className={lead.status === "submitted_to_admin" ? "new-loan-lead" : ""}>
                    <td>{lead.agency_name}</td>
                    <td>{lead.loan_type_name}</td>
                    <td>{lead.lender_name || "—"}</td>
                    <td>
                      <Link href={`/dashboard/admin/loans/${lead.id}`} className="workbook-template-link">
                        {[lead.first_name, lead.middle_name].filter(Boolean).join(" ") || lead.customer_name}
                      </Link>
                      <small>
                        {lead.phone} · {lead.email || "No email"}
                        {lead.pincode ? ` · ${lead.pincode}` : ""}
                      </small>
                    </td>
                    <td>{formatInr(Number(lead.loan_amount))}</td>
                    <td>
                      <StatusBadge label={loanStatusLabel(lead.status)} />
                      <LoanLeadActionForm type="admin" className="admin-loan-inline-form">
                        <input type="hidden" name="id" value={lead.id} />
                        <select name="status" defaultValue={lead.status}>
                          <option value={lead.status}>{loanStatusLabel(lead.status)}</option>
                          {["submitted_to_admin", "info_requested", "under_review", "sanctioned", "disbursed", "rejected", "cancelled"]
                            .filter((s) => s !== lead.status)
                            .map((s) => (
                              <option key={s} value={s}>
                                {loanStatusLabel(s)}
                              </option>
                            ))}
                        </select>
                        <textarea name="admin_remarks" placeholder="Remarks" />
                        <button className="btn small">Update</button>
                      </LoanLeadActionForm>
                    </td>
                    <td>{formatShortDate(lead.forwarded_at)}</td>
                    <td>
                      <div className="row-actions">
                        <Link href={`/dashboard/admin/loans/${lead.id}`}>Details</Link>
                        <DeleteLoanLeadButton id={lead.id} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!leads.length && <p className="agency-loan-empty">No loan applications match these filters.</p>}
          {total > 0 && (
            <nav className="agency-loan-pagination" aria-label="Application pages">
              <Link
                aria-disabled={page <= 1}
                tabIndex={page <= 1 ? -1 : undefined}
                href={`?${new URLSearchParams({ ...q, page: String(Math.max(page - 1, 1)) } as Record<string, string>)}`}
              >
                Previous
              </Link>
              <span>
                Page {page} of {totalPages}
              </span>
              <Link
                aria-disabled={page >= totalPages}
                tabIndex={page >= totalPages ? -1 : undefined}
                href={`?${new URLSearchParams({ ...q, page: String(Math.min(page + 1, totalPages)) } as Record<string, string>)}`}
              >
                Next
              </Link>
            </nav>
          )}
        </section>
      )}

      {selectedAgency && (
        <details id="agency-loan-controls" className="panel dashboard-section">
          <summary>
            <strong>Agency loan controls</strong>
          </summary>
          <p className="muted">
            Enable loan types and choose which optional applicant details each agency may collect. Phone, email, loan type, and requested amount stay required. No documents are collected.
          </p>
          <div className="stack">
            {agencies
              .filter((agency) => agency.id === selectedAgency.id)
              .map((agency) => {
                const setting = fieldSettings.find((row) => row.agency_id === agency.id);
                const enabled = new Set<string>(
                  setting?.enabled_fields || [
                    "first_name",
                    "middle_name",
                    "mother_name",
                    "father_name",
                    "date_of_birth",
                    "pincode",
                    "applicant_address",
                  ],
                );
                return (
                  <article className="panel dashboard-section" key={agency.id}>
                    <h3>{agency.name}</h3>
                    <h4>Loan types</h4>
                    <div className="form-grid">
                      {types.map((type) => {
                        const active = loanProducts.some(
                          (row) => row.agency_id === agency.id && row.loan_type === type.code && row.enabled,
                        );
                        return (
                          <form action={updateAgencyLoanProduct} className="agency-feature-control" key={type.code}>
                            <input type="hidden" name="agency_id" value={agency.id} />
                            <input type="hidden" name="loan_type" value={type.code} />
                            <input type="hidden" name="enabled" value={active ? "false" : "true"} />
                            <input
                              type="hidden"
                              name="return_to"
                              value={`/dashboard/admin/loans?agency=${encodeURIComponent(agency.id)}#agency-loan-details`}
                            />
                            <strong>{type.name}</strong>
                            <StatusBadge label={active ? "Enabled" : "Disabled"} tone={active ? "success" : "danger"} />
                            <button className="btn small workspace-secondary">{active ? "Disable" : "Enable"}</button>
                          </form>
                        );
                      })}
                    </div>
                    <h4>Optional applicant details</h4>
                    <form action={updateAgencyLoanFields} className="form-grid">
                      <input type="hidden" name="agency_id" value={agency.id} />
                      <input
                        type="hidden"
                        name="return_to"
                        value={`/dashboard/admin/loans?agency=${encodeURIComponent(agency.id)}#agency-loan-details`}
                      />
                      {[
                        ["first_name", "First name"],
                        ["middle_name", "Middle name"],
                        ["mother_name", "Mother's name"],
                        ["father_name", "Father's name"],
                        ["date_of_birth", "Date of birth"],
                        ["pincode", "PIN code lookup"],
                        ["applicant_address", "Address"],
                      ].map(([key, label]) => (
                        <label className="checkbox-inline" key={key}>
                          <input type="checkbox" name={key} defaultChecked={enabled.has(key)} />
                          {label}
                        </label>
                      ))}
                      <button className="btn small">Save data settings</button>
                    </form>
                  </article>
                );
              })}
          </div>
        </details>
      )}
    </SuperAdminSubpageShell>
  );
}
