import { StatCard } from "../shared/StatCard";
import { formatInr } from "../shared/format";
import styles from "../shared/DashboardPrimitives.module.css";

export function BusinessSummary({
  dealsClosed,
  commissionEarned,
  commissionReceived,
  commissionPending,
}: {
  dealsClosed: number;
  commissionEarned: number;
  commissionReceived: number;
  commissionPending: number;
}) {
  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.cardTitleGroup}>
          <h2 className={styles.cardTitle}>Business summary</h2>
          <p className={styles.cardSubtitle}>Closed deals and commission figures from your deal register.</p>
        </div>
        <a className={styles.cardLink} href="#orders">
          View all deals →
        </a>
      </div>

      <div className={styles.businessSummaryGrid}>
        <div className={styles.businessMetricBox}>
          <span>Deals closed</span>
          <strong>{dealsClosed}</strong>
          <small>Completed transactions</small>
        </div>
        <div className={styles.businessMetricBox}>
          <span>Commission earned</span>
          <strong>{formatInr(commissionEarned)}</strong>
          <small>Total from closed deals</small>
        </div>
        <div className={styles.businessMetricBox}>
          <span>Commission received</span>
          <strong>{formatInr(commissionReceived)}</strong>
          <small>
            {commissionPending > 0
              ? `${formatInr(commissionPending)} pending collection`
              : "All recorded commissions collected"}
          </small>
        </div>
      </div>
    </article>
  );
}

export function BusinessSummaryStatRow({
  dealsClosed,
  commissionEarned,
  commissionReceived,
}: {
  dealsClosed: number;
  commissionEarned: number;
  commissionReceived: number;
}) {
  return (
    <section className={styles.equalTwoColGrid} aria-label="Business summary">
      <StatCard
        label="Deals Closed"
        value={dealsClosed}
        description="Recorded closed property deals"
        icon="orders"
      />
      <StatCard
        label="Commission Received"
        value={formatInr(commissionReceived)}
        description={`Earned ${formatInr(commissionEarned)}`}
        icon="loans"
      />
    </section>
  );
}
