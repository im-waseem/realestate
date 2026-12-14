import Link from "next/link";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { requireAgencyFeature } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import { loanStatusLabel } from "@/lib/loan-status";

const loanStatuses = ["draft", "info_requested", "submitted_to_admin", "under_review", "sanctioned", "disbursed", "rejected", "cancelled"] as const;
type LoanStatus = typeof loanStatuses[number];
const statusTabs: { value: string; label: string; statuses: LoanStatus[] }[] = [
  { value: "all", label: "All applications", statuses: [] as LoanStatus[] },
  { value: "pending", label: "Pending", statuses: ["submitted_to_admin"] },
  { value: "in_review", label: "In review", statuses: ["under_review", "info_requested"] },
  { value: "approved", label: "Approved / disbursed", statuses: ["sanctioned", "disbursed"] },
  { value: "rejected", label: "Rejected", statuses: ["rejected"] },
];

type LoanSearch = { status?: string; type?: string; q?: string; page?: string };

function filterParams(query: LoanSearch, page = 1) {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.type) params.set("type", query.type);
  if (query.q) params.set("q", query.q);
  if (page > 1) params.set("page", String(page));
  const value = params.toString();
  return value ? `?${value}` : "?";
}

export default async function AgencyLoansPage({ searchParams }: { searchParams: Promise<LoanSearch> }) {
  const user = await requireAgencyFeature("loans");
  if (user.role === "super_admin" || !user.agency_id) {
    return (
      <DashboardRouteShell user={user} title="Loans" currentPath="/dashboard/loans">
        <section className="panel stack">
          <h1>Loan applications unavailable</h1>
          <p className="muted">Open the admin loan review page.</p>
          <div>
            <Link className="btn" href="/dashboard/admin/loans">Admin loan review</Link>
          </div>
        </section>
      </DashboardRouteShell>
    );
  }

  const query = await searchParams;
  const requestedPage = Number(query.page);
  const safeRequestedPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const activeTab = statusTabs.find((tab) => tab.value === query.status);
  const selectedStatuses: LoanStatus[] = activeTab?.statuses
    ?? (loanStatuses.includes(query.status as LoanStatus) ? [query.status as LoanStatus] : []);
  const search = query.q?.trim().slice(0, 80).replace(/[,%_*()]/g, " ").trim() || "";
  const supabase = await createSupabaseServerClient();
  const [typesResult, countResult] = await Promise.all([
    supabase.from("loan_types").select("code,name").eq("is_active", true).order("sort_order"),
    (async () => {
      let queryBuilder = supabase.from("loan_leads").select("id", { count: "exact", head: true }).eq("agency_id", user.agency_id!);
      if (selectedStatuses.length === 1) queryBuilder = queryBuilder.eq("status", selectedStatuses[0]);
      else if (selectedStatuses.length > 1) queryBuilder = queryBuilder.in("status", selectedStatuses);
      if (query.type) queryBuilder = queryBuilder.eq("loan_type", query.type);
      if (search) queryBuilder = queryBuilder.or(`customer_name.ilike.%${search}%,phone.ilike.%${search}%`);
      return queryBuilder;
    })(),
  ]);

  if (countResult.error) throw new Error(`Unable to count loan applications: ${countResult.error.message}`);
  const total = countResult.count || 0;
  const pageCount = Math.max(1, Math.ceil(total / 20));
  const page = Math.min(safeRequestedPage, pageCount);
  let leadsQuery = supabase.from("loan_leads")
    .select("id,loan_type,customer_name,phone,loan_amount,status,created_at", { count: "exact" })
    .eq("agency_id", user.agency_id)
    .order("created_at", { ascending: false });
  if (selectedStatuses.length === 1) leadsQuery = leadsQuery.eq("status", selectedStatuses[0]);
  else if (selectedStatuses.length > 1) leadsQuery = leadsQuery.in("status", selectedStatuses);
  if (query.type) leadsQuery = leadsQuery.eq("loan_type", query.type);
  if (search) leadsQuery = leadsQuery.or(`customer_name.ilike.%${search}%,phone.ilike.%${search}%`);
  const leadsResult = await leadsQuery.range((page - 1) * 20, page * 20 - 1);
  const types = supabaseData(typesResult.data, typesResult.error, "Unable to load loan types");
  const leads = supabaseData(leadsResult.data, leadsResult.error, "Unable to load loan applications");
  const typeNames = new Map(types.map((type) => [type.code, type.name]));
  const currentTab = activeTab?.value || (!query.status ? "all" : "");

  return <DashboardRouteShell user={user} title="Loans">
    <main className="workspace agency-loans-page">
      <header className="agency-loans-heading">
        <div><p className="kicker">AGENCY WORKSPACE</p><h1>Loan <em>applications.</em></h1><p className="muted">Create requests and track admin decisions.</p></div>
        <Link className="btn" href="/dashboard/loans/new">+ New loan request</Link>
      </header>

      <nav className="agency-loan-tabs" aria-label="Filter loan applications by status">
        {statusTabs.map((tab) => <Link
          key={tab.value}
          href={filterParams({ ...query, status: tab.value === "all" ? undefined : tab.value }, 1)}
          aria-current={currentTab === tab.value ? "page" : undefined}
          className={currentTab === tab.value ? "active" : ""}
        >{tab.label}</Link>)}
      </nav>

      <form method="get" className="agency-loan-filters">
        <label>Status<select name="status" defaultValue={query.status || "all"}>
          {statusTabs.map((tab) => <option key={tab.value} value={tab.value}>{tab.label}</option>)}
          <optgroup label="Other statuses">{["draft", "cancelled"].map((status) => <option key={status} value={status}>{loanStatusLabel(status)}</option>)}</optgroup>
        </select></label>
        <label>Loan type<select name="type" defaultValue={query.type || ""}><option value="">All types</option>{types.map((type) => <option key={type.code} value={type.code}>{type.name}</option>)}</select></label>
        <label>Search name or phone<input name="q" defaultValue={query.q || ""} placeholder="Enter a name or phone number" /></label>
        <button className="btn">Apply filters</button>
      </form>

      <section className="panel agency-loan-results" aria-label="Loan applications">
        <div className="agency-loan-results-heading"><h2>{statusTabs.find((tab) => tab.value === currentTab)?.label || "Filtered applications"}</h2><span>{total} {total === 1 ? "request" : "requests"}</span></div>
        <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Type</th><th>Amount</th><th>Status</th><th>Created</th></tr></thead><tbody>
          {leads.map((lead) => <tr key={lead.id}><td><Link href={`/dashboard/loans/${lead.id}`}>{lead.customer_name}</Link><small>{lead.phone}</small></td><td>{typeNames.get(lead.loan_type) || lead.loan_type}</td><td>₹{Number(lead.loan_amount).toLocaleString("en-IN")}</td><td><span className={`badge loan-status-${lead.status}`}>{loanStatusLabel(lead.status)}</span></td><td>{new Date(lead.created_at).toLocaleDateString("en-IN")}</td></tr>)}
        </tbody></table></div>
        {!leads.length && <p className="agency-loan-empty">No loan applications match these filters.</p>}
        {total > 0 && <nav className="agency-loan-pagination" aria-label="Loan application pages">
          <Link aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : 0} href={filterParams(query, Math.max(1, page - 1))}>Previous</Link>
          <span>Page {page} of {pageCount}</span>
          <Link aria-disabled={page >= pageCount} tabIndex={page >= pageCount ? -1 : 0} href={filterParams(query, Math.min(pageCount, page + 1))}>Next</Link>
        </nav>}
      </section>
    </main>
  </DashboardRouteShell>;
}
