import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EmptyState } from "../shared/EmptyState";
import { formatShortDate } from "../shared/format";
import styles from "../shared/DashboardPrimitives.module.css";

export async function PlatformActivityCard() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("activity")
    .select("id,actor,action,created_at")
    .order("created_at", { ascending: false })
    .limit(8);

  const items = data ?? [];

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>Platform activity</h2>
          <p className={styles.cardSubtitle}>Recent workspace and administrative events.</p>
        </div>
        <a className={styles.cardLink} href="#analytics">
          View analytics →
        </a>
      </div>

      {items.length > 0 ? (
        <div className={styles.activityList}>
          {items.map((entry) => (
            <div key={entry.id} className={styles.activityRow}>
              <div>
                <strong>{entry.action}</strong>
                <small>By {entry.actor}</small>
              </div>
              <span className={styles.activityDate}>{formatShortDate(entry.created_at)}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon="activity"
          title="No recent activity"
          description="Administrative actions, approvals, and workspace updates will appear here."
        />
      )}
    </article>
  );
}
