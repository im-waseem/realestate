import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { formatDateTime } from "@/components/dashboard/shared/format";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { getAgencyUsageOverview } from "@/lib/ai/metering";

export const metadata: Metadata = {
  title: "AI Usage & Credits | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiUsagePage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";
  const overview = await getAgencyUsageOverview({ agencyId, limit: 50 });

  return (
    <DashboardRouteShell user={user} title="AI Usage & Credits" currentPath="/dashboard/ai/usage" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">CONSUMPTION &amp; ENTITLEMENTS</p>
              <h1 className={styles.title}>
                Usage &amp; <em>Credits.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Monitor token consumption, remaining credit balance, and ledger allocations managed by platform administration.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="usage" canManageAgents={canManage} />

          <section className={styles.statsGrid}>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Credit Balance</span>
              <strong className={styles.statValue}>
                {overview.entitlement
                  ? Number(overview.entitlement.credit_balance).toFixed(2)
                  : "Unmetered"}
              </strong>
              <span className="muted">
                {overview.entitlement
                  ? `Plan: ${overview.entitlement.plan_tier} (${overview.entitlement.monthly_credit_allowance}/mo)`
                  : "Allocated on demand by platform admin"}
              </span>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>AI Requests (Recent)</span>
              <strong className={styles.statValue}>{overview.totals.requestsCount}</strong>
              <span className="muted">Across Studio, WhatsApp &amp; Routines</span>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>Total Tokens Used</span>
              <strong className={styles.statValue}>
                {overview.totals.totalTokens.toLocaleString("en-IN")}
              </strong>
              <span className="muted">Prompt + completion tokens</span>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>Credits Charged</span>
              <strong className={styles.statValue}>
                {overview.totals.totalCreditsCharged.toFixed(2)}
              </strong>
              <span className="muted">
                Est. provider cost: ${overview.totals.totalEstimatedCostUsd.toFixed(4)}
              </span>
            </article>
          </section>

          <section className={styles.panelCard}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
              Recent AI Usage Events ({overview.usageEvents.length})
            </h2>
            {overview.usageEvents.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No AI usage events recorded yet.
              </p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                  <thead>
                    <tr style={{ textAlign: "left", borderBottom: "1px solid var(--db-border, #e5e7eb)" }}>
                      <th style={{ padding: "8px 6px" }}>Channel</th>
                      <th style={{ padding: "8px 6px" }}>Model</th>
                      <th style={{ padding: "8px 6px" }}>Tokens</th>
                      <th style={{ padding: "8px 6px" }}>Credits</th>
                      <th style={{ padding: "8px 6px" }}>Latency</th>
                      <th style={{ padding: "8px 6px" }}>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.usageEvents.map((u) => (
                      <tr
                        key={u.id}
                        style={{ borderBottom: "1px solid var(--db-border, rgba(0,0,0,0.06))" }}
                      >
                        <td style={{ padding: "8px 6px" }}>
                          <StatusBadge label={u.channel} tone="neutral" />
                        </td>
                        <td style={{ padding: "8px 6px" }}>
                          <code>{u.model_key || "—"}</code>
                        </td>
                        <td style={{ padding: "8px 6px" }}>{u.total_tokens}</td>
                        <td style={{ padding: "8px 6px" }}>{Number(u.credits_charged).toFixed(2)}</td>
                        <td style={{ padding: "8px 6px" }}>
                          {u.latency_ms ? `${u.latency_ms}ms` : "—"}
                        </td>
                        <td style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                          {formatDateTime(u.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {canManage && (
            <section className={styles.panelCard}>
              <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
                Credit Ledger ({overview.creditLedger.length})
              </h2>
              {overview.creditLedger.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  No credit ledger transactions recorded yet.
                </p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                    <thead>
                      <tr style={{ textAlign: "left", borderBottom: "1px solid var(--db-border, #e5e7eb)" }}>
                        <th style={{ padding: "8px 6px" }}>Type</th>
                        <th style={{ padding: "8px 6px" }}>Amount</th>
                        <th style={{ padding: "8px 6px" }}>Balance After</th>
                        <th style={{ padding: "8px 6px" }}>Description</th>
                        <th style={{ padding: "8px 6px" }}>Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.creditLedger.map((entry) => (
                        <tr
                          key={entry.id}
                          style={{ borderBottom: "1px solid var(--db-border, rgba(0,0,0,0.06))" }}
                        >
                          <td style={{ padding: "8px 6px" }}>
                            <StatusBadge
                              label={entry.tx_type}
                              tone={Number(entry.amount) >= 0 ? "success" : "neutral"}
                            />
                          </td>
                          <td style={{ padding: "8px 6px" }}>
                            {Number(entry.amount) >= 0 ? "+" : ""}
                            {Number(entry.amount).toFixed(2)}
                          </td>
                          <td style={{ padding: "8px 6px" }}>
                            {Number(entry.balance_after).toFixed(2)}
                          </td>
                          <td style={{ padding: "8px 6px" }}>{entry.description}</td>
                          <td style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                            {formatDateTime(entry.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </DashboardRouteShell>
  );
}
