import Link from "next/link";
import { notFound } from "next/navigation";
import { logout } from "@/app/actions";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { UiIcon } from "@/components/ui-icon";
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
    <WorkspaceShell theme="platform" defaultView="loans" allowedViews={[]}>
      <aside className="dashboard-sidebar">
        <Link className="dashboard-sidebar-brand" href="/dashboard">
          <BrandMark size={40} />
          <span className="dashboard-sidebar-brandtext">
            NAMMA BOOMI<small>WORKSPACE</small>
          </span>
        </Link>
        <div className="dashboard-sidebar-account">
          <span className="dashboard-sidebar-avatar">
            {user.name.trim().slice(0, 1).toUpperCase()}
          </span>
          <span className="dashboard-sidebar-account-copy">
            <strong>{user.name}</strong>
            <small>Super admin</small>
          </span>
        </div>
        <p className="dashboard-sidebar-label">WORKSPACE</p>
        <nav aria-label="Dashboard sections" className="dashboard-sidebar-nav">
          <Link href="/dashboard"><span aria-hidden="true"><UiIcon name="overview" size={16} /></span><span>Overview</span></Link>
          <Link href="/dashboard#agencies"><span aria-hidden="true"><UiIcon name="agencies" size={16} /></span><span>Agencies</span></Link>
          <Link href="/dashboard/admin/agencies"><span aria-hidden="true"><UiIcon name="check" size={16} /></span><span>Agency approvals</span></Link>
          <Link href="/dashboard#inventory"><span aria-hidden="true"><UiIcon name="home" size={16} /></span><span>Properties</span></Link>
          <Link href="/dashboard/admin/loans"><span aria-hidden="true"><UiIcon name="loans" size={16} /></span><span>Loan applications</span></Link>
          <Link href="/dashboard/admin/loans/documents" aria-current="page"><span aria-hidden="true"><UiIcon name="document" size={16} /></span><span>Submitted documents</span></Link>
          <Link href="/dashboard#loan-settings"><span aria-hidden="true"><UiIcon name="settings" size={16} /></span><span>Loan settings</span></Link>
          <Link href="/dashboard#team"><span aria-hidden="true"><UiIcon name="team" size={16} /></span><span>Team</span></Link>
        </nav>
        <div className="dashboard-sidebar-bottom">
          <Link className="dashboard-sidebar-public" href="/">View public website</Link>
          <form action={logout}><button className="dashboard-sidebar-signout" type="submit">Sign out</button></form>
        </div>
      </aside>
      <div className="dashboard-main">
        <main className="workspace dashboard platform-dashboard-page">
          <header className="workspace-topbar"><div><span className="workspace-status-dot" /> Platform control center</div><div className="workspace-topbar-actions"><ThemeToggle compact /><details className="dashboard-user-menu"><summary><span className="dashboard-user-avatar">{user.name.trim().slice(0, 1).toUpperCase()}</span><span className="dashboard-user-copy"><strong>{user.name}</strong><small>Administrator</small></span><span className="dashboard-user-chevron" aria-hidden="true">⌄</span></summary><div className="dashboard-user-menu-panel"><strong>{user.name}</strong><small>{user.email}</small><form action={logout}><button className="dashboard-topbar-signout" type="submit">Sign out</button></form></div></details></div></header>
          <p className="kicker">PLATFORM ADMINISTRATION</p>
          <h1>Submitted loan <em>documents.</em></h1>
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
                      <td><span className={`badge ${doc.verified ? "active" : "pending"}`}>{doc.verified ? "Verified" : "Pending"}</span></td>
                      <td>{doc.created_at ? new Date(doc.created_at).toLocaleDateString("en-IN") : "—"}</td>
                      <td><Link href={`/dashboard/admin/loans/documents/${doc.id}`} className="btn small workspace-secondary">View</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!documents.length && <p className="agency-loan-empty">No documents have been submitted by agencies yet.</p>}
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
                      <span className="badge">Submitted: {docs.length}</span>
                      {pending > 0 && <span className="badge pending">Pending: {pending}</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </main>
      </div>
    </WorkspaceShell>
  );
}
