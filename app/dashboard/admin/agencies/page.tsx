import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { decideAgencyApproval, updateAgencyFeature, verifyAgencyRera } from "@/app/actions";
import { AgencyCatalogLink } from "@/components/dashboard/agency-catalog-link";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { formatShortDate } from "@/components/dashboard/shared/format";
import { SuperAdminSubpageShell } from "@/components/dashboard/super-admin/SuperAdminShell";
import { requireUser } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseData } from "@/lib/supabase/results";

export const metadata: Metadata = { title: "Agency approvals", robots: { index: false, follow: false } };

const statuses = ["pending", "approved", "rejected", "suspended"] as const;
type ApprovalStatus = (typeof statuses)[number];

export default async function AdminAgenciesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; message?: string }>;
}) {
  const user = await requireUser();
  if (user.role !== "super_admin") notFound();

  const query = await searchParams;
  const activeStatus = statuses.includes(query.status as ApprovalStatus)
    ? (query.status as ApprovalStatus)
    : "pending";

  const admin = createSupabaseAdminClient();
  const result = await admin
    .from("agencies")
    .select(
      "id,name,public_catalog_slug,status,contact_name,contact_email,phone,rera_agent_number,rera_state,rera_certificate_path,rera_verified,features,rejection_reason,created_at",
    )
    .eq("status", activeStatus)
    .order("created_at", { ascending: false });

  const agencies = supabaseData(result.data, result.error, "Unable to load agency applications.");
  const certificateLinks = await Promise.all(
    agencies.map(async (agency) => {
      if (!agency.rera_certificate_path) return [agency.id, ""] as const;
      const { data } = await admin.storage
        .from("agency-rera-documents")
        .createSignedUrl(agency.rera_certificate_path, 300);
      return [agency.id, data?.signedUrl || ""] as const;
    }),
  );
  const certificateByAgency = new Map(certificateLinks);

  return (
    <SuperAdminSubpageShell
      user={user}
      title="Agency Approvals"
      currentPath="/dashboard/admin/agencies"
    >
      <PageHeader
        eyebrow="Platform Administration"
        badge={`${agencies.length} ${activeStatus}`}
        title="Agency Approvals"
        subtitle="Review registrations, RERA documents, feature access, and workspace status."
        actions={
          <Link className="btn small workspace-secondary" href="/dashboard">
            ← Back to Overview
          </Link>
        }
      />

      {query.message && (
        <p className="notice" role="status">
          {query.message}
        </p>
      )}

      <nav className="property-page-actions" aria-label="Filter agencies by status">
        {statuses.map((status) => (
          <Link
            key={status}
            className={`btn small ${activeStatus === status ? "" : "workspace-secondary"}`}
            href={`/dashboard/admin/agencies?status=${status}`}
          >
            {status[0].toUpperCase() + status.slice(1)}
          </Link>
        ))}
      </nav>

      {!agencies.length && (
        <section className="panel" style={{ padding: 24 }}>
          <p className="muted" style={{ margin: 0 }}>
            No {activeStatus} agencies.
          </p>
        </section>
      )}

      <div className="stack">
        {agencies.map((agency) => (
          <article className="panel stack" key={agency.id} style={{ padding: 24 }}>
            <div className="dashboard-section-heading" style={{ marginBottom: 8 }}>
              <div>
                <p className="kicker">
                  {agency.status.toUpperCase()} · REGISTERED {formatShortDate(agency.created_at)}
                </p>
                <h2 style={{ margin: "4px 0 0", fontSize: 22 }}>{agency.name}</h2>
              </div>
              <StatusBadge label={agency.status} />
            </div>

            <AgencyCatalogLink
              agencyId={agency.id}
              agencyName={agency.name}
              publicSlug={agency.public_catalog_slug}
              status={agency.status}
            />

            <div className="form-grid">
              <p>
                <strong>Contact</strong>
                <br />
                {agency.contact_name || "—"}
              </p>
              <p>
                <strong>Email</strong>
                <br />
                <a href={`mailto:${agency.contact_email}`}>{agency.contact_email}</a>
              </p>
              <p>
                <strong>Phone</strong>
                <br />
                <a href={`tel:${agency.phone}`}>{agency.phone}</a>
              </p>
              <p>
                <strong>RERA agent number</strong>
                <br />
                {agency.rera_agent_number || "—"}
              </p>
              <p>
                <strong>RERA state</strong>
                <br />
                {agency.rera_state || "—"}
              </p>
              <p>
                <strong>RERA verification</strong>
                <br />
                <StatusBadge
                  label={agency.rera_verified ? "Verified" : "Not verified"}
                  tone={agency.rera_verified ? "success" : "warn"}
                />
              </p>
            </div>

            {agency.rejection_reason && (
              <p>
                <strong>Rejection reason:</strong> {agency.rejection_reason}
              </p>
            )}

            {certificateByAgency.get(agency.id) ? (
              <p>
                <a
                  className="workbook-template-link"
                  href={certificateByAgency.get(agency.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  View RERA certificate (link expires in 5 minutes)
                </a>
              </p>
            ) : (
              <p className="muted">No RERA certificate is available.</p>
            )}

            <div className="property-page-actions">
              {!agency.rera_verified && agency.rera_certificate_path && (
                <form action={verifyAgencyRera}>
                  <input type="hidden" name="agency_id" value={agency.id} />
                  <button className="btn small workspace-secondary">Mark RERA verified</button>
                </form>
              )}

              {agency.status === "pending" && (
                <>
                  <form action={decideAgencyApproval}>
                    <input type="hidden" name="agency_id" value={agency.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <input type="hidden" name="reason" value="" />
                    <button className="btn small">Approve agency</button>
                  </form>
                  <form action={decideAgencyApproval} className="agency-approval-reject-form">
                    <input type="hidden" name="agency_id" value={agency.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <label>
                      Rejection reason
                      <input
                        name="reason"
                        required
                        maxLength={1000}
                        placeholder="Reason for rejection"
                      />
                    </label>
                    <button className="btn small danger-button">Reject</button>
                  </form>
                </>
              )}

              {agency.status === "approved" && (
                <form action={decideAgencyApproval}>
                  <input type="hidden" name="agency_id" value={agency.id} />
                  <input type="hidden" name="decision" value="suspend" />
                  <input type="hidden" name="reason" value="" />
                  <button className="btn small danger-button">Suspend access</button>
                </form>
              )}

              {agency.status === "suspended" && (
                <form action={decideAgencyApproval}>
                  <input type="hidden" name="agency_id" value={agency.id} />
                  <input type="hidden" name="decision" value="reactivate" />
                  <input type="hidden" name="reason" value="" />
                  <button className="btn small">Reactivate agency</button>
                </form>
              )}
            </div>

            <div className="agency-feature-controls">
              {(
                [
                  ["home_loans", "Home loans"],
                  ["loans", "Loan applications"],
                  ["tools", "Tools"],
                  ["real_estate_guide", "Real estate guide"],
                  ["whatsapp", "WhatsApp Business integration"],
                  ["ai_agents", "AI Agent Platform"],
                ] as const
              ).map(([feature, label]) => (
                <form action={updateAgencyFeature} className="agency-feature-control" key={feature}>
                  <input type="hidden" name="agency_id" value={agency.id} />
                  <input type="hidden" name="feature" value={feature} />
                  <input
                    type="hidden"
                    name="enabled"
                    value={agency.features[feature] ? "false" : "true"}
                  />
                  <input type="hidden" name="return_to" value="/dashboard/admin/agencies" />
                  <span>{label}</span>
                  <StatusBadge
                    label={agency.features[feature] ? "Enabled" : "Disabled"}
                    tone={agency.features[feature] ? "success" : "danger"}
                  />
                  <button className="btn small workspace-secondary">
                    {agency.features[feature] ? "Disable" : "Enable"}
                  </button>
                </form>
              ))}
            </div>
          </article>
        ))}
      </div>
    </SuperAdminSubpageShell>
  );
}
