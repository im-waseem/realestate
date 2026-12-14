import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { StatusBadge } from "../shared/StatusBadge";
import { EmptyState } from "../shared/EmptyState";
import { formatShortDate } from "../shared/format";
import { PendingApprovalActions } from "./PendingApprovalActions";
import styles from "../shared/DashboardPrimitives.module.css";

export async function PendingApprovals() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("agencies")
    .select("id,name,contact_name,contact_email,phone,rera_agent_number,rera_verified,created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(8);

  const pendingAgencies = data ?? [];

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>Pending agency approvals</h2>
          <p className={styles.cardSubtitle}>
            New agency registrations stay locked until reviewed and approved.
          </p>
        </div>
        <Link className={styles.cardLink} href="/dashboard/admin/agencies?status=pending">
          Full approval queue →
        </Link>
      </div>

      {pendingAgencies.length > 0 ? (
        <div className={styles.approvalList}>
          {pendingAgencies.map((agency) => {
            const verificationLabel = agency.rera_verified
              ? "Verified"
              : agency.rera_agent_number
                ? "RERA Submitted"
                : "Not Verified";
            const verificationTone = agency.rera_verified
              ? "success"
              : agency.rera_agent_number
                ? "warn"
                : "neutral";

            return (
              <div key={agency.id} className={styles.approvalCard}>
                <div className={styles.approvalInfo}>
                  <div className={styles.approvalTitleRow}>
                    <strong>{agency.name}</strong>
                    <StatusBadge label={verificationLabel} tone={verificationTone} />
                  </div>
                  <div className={styles.approvalMeta}>
                    <span>Registered {formatShortDate(agency.created_at)}</span>
                    {agency.contact_email && <span>· {agency.contact_email}</span>}
                    {agency.phone && <span>· {agency.phone}</span>}
                  </div>
                </div>

                <PendingApprovalActions agencyId={agency.id} agencyName={agency.name} />
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon="shield"
          title="No pending agency approvals"
          description="All submitted agency registrations have been reviewed."
          actionLabel="View approval history"
          actionHref="/dashboard/admin/agencies?status=approved"
        />
      )}
    </article>
  );
}
