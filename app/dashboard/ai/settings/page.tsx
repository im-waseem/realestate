import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { formatDateTime } from "@/components/dashboard/shared/format";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listAgencyAuditEvents } from "@/lib/ai/gateway";

export const metadata: Metadata = {
  title: "AI Settings & Audit | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiSettingsPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";

  const [agents, auditEvents] = await Promise.all([
    listAgencyAgents({ agencyId }),
    canManage ? listAgencyAuditEvents({ agencyId, limit: 40 }) : Promise.resolve([]),
  ]);

  const defaultWhatsappAgent = agents.find((a) => a.is_default_whatsapp);

  return (
    <DashboardRouteShell user={user} title="AI Settings" currentPath="/dashboard/ai/settings" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">GOVERNANCE, PRIVACY &amp; AUDIT TRAIL</p>
              <h1 className={styles.title}>
                AI <em>Settings &amp; Audit.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Review tenant security boundaries, default WhatsApp agent routing, transcript retention posture, and immutable audit logs.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="settings" canManageAgents={canManage} />

          <section className={styles.statsGrid}>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Default WhatsApp Agent</span>
              <strong style={{ fontSize: "1.1rem" }}>
                {defaultWhatsappAgent ? defaultWhatsappAgent.name : "Not assigned"}
              </strong>
              <span className="muted">Configure via Agent Builder</span>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Prompt Injection Guard</span>
              <strong style={{ fontSize: "1.1rem" }}>Active</strong>
              <span className="muted">Untrusted delimiters + strict tool gateway</span>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>WhatsApp Policy Gate</span>
              <strong style={{ fontSize: "1.1rem" }}>Enforced</strong>
              <span className="muted">24h window + consent + opt-out checks</span>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Transcript Retention</span>
              <strong style={{ fontSize: "1.1rem" }}>
                {agents.some((a) => a.memory_config?.transcript_retention_enabled)
                  ? "Opted-in on selected agents"
                  : "Ephemeral (zero chat retention)"}
              </strong>
              <span className="muted">Per-agent configurable</span>
            </article>
          </section>

          <section className={styles.panelCard}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
              Immutable Agency Audit Log {canManage ? `(${auditEvents.length})` : "(Admins only)"}
            </h2>
            {!canManage ? (
              <p className="muted" style={{ margin: 0 }}>
                Only agency administrators can inspect the full AI governance audit trail.
              </p>
            ) : auditEvents.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No audit events recorded yet.
              </p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                  <thead>
                    <tr
                      style={{
                        textAlign: "left",
                        borderBottom: "1px solid var(--db-border, #e5e7eb)",
                      }}
                    >
                      <th style={{ padding: "8px 6px" }}>Event</th>
                      <th style={{ padding: "8px 6px" }}>Tool / Surface</th>
                      <th style={{ padding: "8px 6px" }}>Decision</th>
                      <th style={{ padding: "8px 6px" }}>Actor</th>
                      <th style={{ padding: "8px 6px" }}>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditEvents.map((evt) => (
                      <tr
                        key={evt.id}
                        style={{
                          borderBottom: "1px solid var(--db-border, rgba(0,0,0,0.06))",
                        }}
                      >
                        <td style={{ padding: "8px 6px" }}>{evt.event_type}</td>
                        <td style={{ padding: "8px 6px" }}>
                          <code>{evt.tool_name}</code>
                        </td>
                        <td style={{ padding: "8px 6px" }}>
                          <StatusBadge
                            label={evt.decision || "log"}
                            tone={
                              evt.decision === "allow"
                                ? "success"
                                : evt.decision === "deny" || evt.decision === "error"
                                  ? "danger"
                                  : "warn"
                            }
                          />
                        </td>
                        <td style={{ padding: "8px 6px" }}>{evt.actor_role}</td>
                        <td style={{ padding: "8px 6px", whiteSpace: "nowrap" }}>
                          {formatDateTime(evt.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </DashboardRouteShell>
  );
}
