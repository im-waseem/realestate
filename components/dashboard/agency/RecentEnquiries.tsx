import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { User } from "@/lib/db";
import { stageLabel } from "@/lib/stages";
import { StatusBadge } from "../shared/StatusBadge";
import { EmptyState } from "../shared/EmptyState";
import { formatShortDate } from "../shared/format";
import styles from "../shared/DashboardPrimitives.module.css";

export async function RecentEnquiries({ user }: { user: User }) {
  const agencyId = user.agency_id || "";
  const isAgent = user.role === "agent";
  const supabase = await createSupabaseServerClient();

  let leadsQuery = supabase
    .from("leads")
    .select("id,name,phone,status,requirements,property_id,assigned_to,created_at")
    .eq("agency_id", agencyId)
    .order("created_at", { ascending: false })
    .limit(6);

  if (isAgent) {
    leadsQuery = leadsQuery.eq("assigned_to", user.id);
  }

  const { data: leadRows } = await leadsQuery;
  const leads = leadRows ?? [];

  const propertyIds = [...new Set(leads.map((l) => l.property_id).filter((id): id is string => Boolean(id)))];
  const assigneeIds = [...new Set(leads.map((l) => l.assigned_to).filter((id): id is string => Boolean(id)))];

  const [propLookup, staffLookup] = await Promise.all([
    propertyIds.length
      ? supabase.from("properties").select("id,title").in("id", propertyIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    assigneeIds.length
      ? supabase.from("profiles").select("id,name").in("id", assigneeIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);

  const propertyMap = new Map((propLookup.data ?? []).map((p) => [p.id, p.title]));
  const staffMap = new Map((staffLookup.data ?? []).map((s) => [s.id, s.name]));

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>{isAgent ? "My recent enquiries" : "Recent enquiries"}</h2>
          <p className={styles.cardSubtitle}>
            {isAgent ? "Latest customer leads assigned to you." : "Latest customer leads across your agency."}
          </p>
        </div>
        <a className={styles.cardLink} href="#leads">
          View all →
        </a>
      </div>

      {leads.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Property</th>
                <th>Assigned Agent</th>
                <th>Status</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => {
                const statusLabel = stageLabel(lead.status === "visit" ? "visit scheduled" : lead.status);
                const propertyName = lead.property_id ? propertyMap.get(lead.property_id) : undefined;
                const agentName = lead.assigned_to ? staffMap.get(lead.assigned_to) : undefined;

                return (
                  <tr key={lead.id}>
                    <td>
                      <div className={styles.primaryCell}>
                        <strong>{lead.name}</strong>
                        <small>{lead.phone}</small>
                      </div>
                    </td>
                    <td>{propertyName || lead.requirements?.slice(0, 48) || "General enquiry"}</td>
                    <td>{agentName || "Unassigned"}</td>
                    <td>
                      <StatusBadge label={statusLabel} />
                    </td>
                    <td>{formatShortDate(lead.created_at)}</td>
                    <td>
                      <a
                        className={styles.cardLink}
                        href={`/dashboard?enquirySearch=${encodeURIComponent(lead.name)}#leads`}
                      >
                        View
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon="leads"
          title={isAgent ? "No enquiries assigned yet" : "No enquiries yet"}
          description={
            isAgent
              ? "Enquiries assigned to you or created by you will appear here."
              : "Add a customer enquiry or share your storefront link to start tracking leads."
          }
          actionLabel="+ Add enquiry"
          actionHref="/dashboard/leads/new"
        />
      )}
    </article>
  );
}
