import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { formatShortDate } from "@/components/dashboard/shared/format";
import { SuperAdminSubpageShell } from "@/components/dashboard/super-admin/SuperAdminShell";
import { requireUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";

export default async function AdminLoanDocumentsPage() {
  const user = await requireUser();
  if (user.role !== "super_admin") notFound();

  const db = await createSupabaseServerClient();

  const [documentsResult, agenciesResult] = await Promise.all([
    db
      .from("loan_documents")
      .select(
        "id,lead_id,agency_id,doc_type,file_path,file_name,content_type,file_size,verified,verified_by,verified_at,created_at",
      )
      .order("created_at", { ascending: false }),
    db.from("agencies").select("id,name").order("name"),
  ]);

  const documents = supabaseData(
    documentsResult.data,
    documentsResult.error,
    "Unable to load loan documents",
  );
  const agencies = supabaseData(
    agenciesResult.data,
    agenciesResult.error,
    "Unable to load agencies",
  );

  const agencyNames = new Map(agencies.map((a) => [a.id, a.name]));

  return (
    <SuperAdminSubpageShell
      user={user}
      title="Submitted Documents"
      currentPath="/dashboard/admin/loans/documents"
    >
      <PageHeader
        eyebrow="Platform Administration"
        badge={`${documents.length} total`}
        title="Submitted Loan Documents"
        subtitle="Inspect uploaded loan verification documents across agencies."
        actions={
          <Link className="btn small workspace-secondary" href="/dashboard">
            ← Back to Overview
          </Link>
        }
      />

      <section className="panel dashboard-section agency-loan-results">
        <div className="agency-loan-results-heading">
          <h2>Documents</h2>
          <span>{documents.length} total</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Agency</th>
                <th>Document type</th>
                <th>File name</th>
                <th>Size</th>
                <th>Status</th>
                <th>Uploaded</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr key={doc.id} className={doc.verified ? "" : "pending-document"}>
                  <td>{agencyNames.get(doc.agency_id) || doc.agency_id}</td>
                  <td>{doc.doc_type}</td>
                  <td>{doc.file_name}</td>
                  <td>{(Number(doc.file_size) / 1024).toFixed(1)} KB</td>
                  <td>
                    <StatusBadge label={doc.verified ? "Verified" : "Pending"} tone={doc.verified ? "success" : "warn"} />
                  </td>
                  <td>{formatShortDate(doc.created_at)}</td>
                  <td>
                    <Link href={`/dashboard/admin/loans/documents/${doc.id}`} className="btn small workspace-secondary">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!documents.length && (
            <p className="agency-loan-empty">No documents have been submitted by agencies yet.</p>
          )}
        </div>
      </section>

      <section className="panel dashboard-section">
        <div className="workspace-card-heading">
          <div>
            <p className="kicker">SUMMARY</p>
            <h3>Agency summary</h3>
          </div>
        </div>
        <div className="form-grid">
          {agencies.map((agency) => {
            const docs = documents.filter((d) => d.agency_id === agency.id);
            const pending = docs.filter((d) => !d.verified).length;
            return (
              <article key={agency.id} className="panel stack">
                <strong>{agency.name}</strong>
                <div className="property-page-actions">
                  <StatusBadge label={`Submitted: ${docs.length}`} tone="neutral" />
                  {pending > 0 && <StatusBadge label={`Pending: ${pending}`} tone="warn" />}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </SuperAdminSubpageShell>
  );
}
