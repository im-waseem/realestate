import Link from "next/link";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { ConversationsClient } from "@/components/dashboard/ai/ConversationsClient";
import { CustomerMemoryClient } from "@/components/dashboard/ai/CustomerMemoryClient";
import { KnowledgeClient } from "@/components/dashboard/ai/KnowledgeClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { formatDateTime } from "@/components/dashboard/shared/format";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listAgencyAuditEvents } from "@/lib/ai/gateway";
import { listAgencyMemory } from "@/lib/ai/memory/agency";
import { listCustomerMemory } from "@/lib/ai/memory/customer";
import { getAgencyUsageOverview } from "@/lib/ai/metering";
import { listAgencyConversations } from "@/lib/ai/runtime/engine";
import { listGlobalAiSkills } from "@/lib/ai/skills/registry";

export const metadata: Metadata = {
  title: "Advanced AI Settings | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiAdvancedSettingsPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const isAgencyAdmin = user.role === "agency_admin";

  const [
    agencyMemory,
    customerMemory,
    skills,
    agents,
    conversations,
    usageOverview,
    auditEvents,
  ] = await Promise.all([
    listAgencyMemory({ agencyId, includeInactive: true }),
    listCustomerMemory({ agencyId, includeInactive: true }),
    listGlobalAiSkills(),
    listAgencyAgents({ agencyId }),
    listAgencyConversations({ agencyId, limit: 40 }),
    getAgencyUsageOverview({ agencyId, limit: 30 }),
    isAgencyAdmin ? listAgencyAuditEvents({ agencyId, limit: 40 }) : Promise.resolve([]),
  ]);

  return (
    <DashboardRouteShell
      user={user}
      title="Advanced Settings"
      currentPath="/dashboard/ai/advanced"
      globalAiEnabled={true}
    >
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">EXPERT WORKSPACE CONTROLS</p>
              <h1 className={styles.title}>
                Advanced <em>Settings.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Detailed knowledge base management, customer memory inspection, skill permissions, usage records, and audit logs.
              </p>
            </div>
            <Link href="/dashboard/ai/assistant" className="btn ghost small">
              ← Back to Simple Settings
            </Link>
          </section>

          <AiStudioSubnav active="advanced" canManageAgents={isAgencyAdmin} />

          {/* 1. Knowledge Base */}
          <details className={styles.accordion} open>
            <summary className={styles.accordionSummary}>
              <span>Knowledge Base ({agencyMemory.length} items)</span>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Agency FAQs, policies, and synced listings
              </span>
            </summary>
            <div className={styles.accordionBody}>
              <KnowledgeClient initialItems={agencyMemory} canManage={isAgencyAdmin} />
            </div>
          </details>

          {/* 2. Customer Memory */}
          <details className={styles.accordion}>
            <summary className={styles.accordionSummary}>
              <span>Customer Memory ({customerMemory.length} records)</span>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Review, correct, or remove customer preferences
              </span>
            </summary>
            <div className={styles.accordionBody}>
              <CustomerMemoryClient initialItems={customerMemory.slice(0, 80)} />
            </div>
          </details>

          {/* 3. Skills & Permissions */}
          <details className={styles.accordion}>
            <summary className={styles.accordionSummary}>
              <span>Skills &amp; Permissions ({skills.length})</span>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Versioned CRM capabilities and safety levels
              </span>
            </summary>
            <div className={styles.accordionBody}>
              <div className={styles.cardsGrid}>
                {skills.map((skill) => (
                  <article key={skill.id} className={styles.agentCard}>
                    <div className={styles.agentCardHeader}>
                      <div>
                        <strong style={{ display: "block" }}>{skill.name}</strong>
                        <span className="muted" style={{ fontSize: "0.78rem" }}>
                          {skill.skill_key} · v{skill.version}
                        </span>
                      </div>
                      <StatusBadge
                        label={skill.risk_level}
                        tone={
                          skill.risk_level === "high"
                            ? "danger"
                            : skill.risk_level === "medium"
                              ? "warn"
                              : "success"
                        }
                      />
                    </div>
                    <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
                      {skill.description}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </details>

          {/* 4. Conversations & History */}
          <details className={styles.accordion}>
            <summary className={styles.accordionSummary}>
              <span>Conversations &amp; History ({conversations.length})</span>
              <span className="muted" style={{ fontSize: "0.82rem" }}>
                Multi-turn conversation logs and test sandbox
              </span>
            </summary>
            <div className={styles.accordionBody}>
              <ConversationsClient
                agents={agents}
                initialConversations={conversations}
                canTestDraft={isAgencyAdmin}
              />
            </div>
          </details>

          {/* 5. Usage & Credits */}
          {isAgencyAdmin && (
            <details className={styles.accordion}>
              <summary className={styles.accordionSummary}>
                <span>Usage &amp; Credits</span>
                <span className="muted" style={{ fontSize: "0.82rem" }}>
                  {usageOverview.entitlement
                    ? `${Number(usageOverview.entitlement.credit_balance).toFixed(2)} credits remaining`
                    : `${usageOverview.totals.totalTokens.toLocaleString("en-IN")} tokens tracked`}
                </span>
              </summary>
              <div className={styles.accordionBody}>
                <div className={styles.statsGrid}>
                  <article className={styles.statCard}>
                    <span className={styles.statLabel}>Credit Balance</span>
                    <strong className={styles.statValue}>
                      {usageOverview.entitlement
                        ? Number(usageOverview.entitlement.credit_balance).toFixed(2)
                        : "Unmetered"}
                    </strong>
                  </article>
                  <article className={styles.statCard}>
                    <span className={styles.statLabel}>Recent Requests</span>
                    <strong className={styles.statValue}>
                      {usageOverview.totals.requestsCount}
                    </strong>
                  </article>
                  <article className={styles.statCard}>
                    <span className={styles.statLabel}>Total Tokens</span>
                    <strong className={styles.statValue}>
                      {usageOverview.totals.totalTokens.toLocaleString("en-IN")}
                    </strong>
                  </article>
                </div>
                <Link href="/dashboard/ai/usage" className="btn ghost small">
                  Open Full Usage Ledger →
                </Link>
              </div>
            </details>
          )}

          {/* 6. Audit Logs (Agency Admin only) */}
          {isAgencyAdmin && (
            <details className={styles.accordion}>
              <summary className={styles.accordionSummary}>
                <span>Audit Logs ({auditEvents.length})</span>
                <span className="muted" style={{ fontSize: "0.82rem" }}>
                  Immutable tool calls, approvals, and security decisions
                </span>
              </summary>
              <div className={styles.accordionBody}>
                {auditEvents.length === 0 ? (
                  <p className="muted" style={{ margin: 0 }}>
                    No audit events recorded yet.
                  </p>
                ) : (
                  <div style={{ display: "grid", gap: 8 }}>
                    {auditEvents.slice(0, 20).map((evt) => (
                      <div key={evt.id} className={styles.toggleRow}>
                        <div>
                          <strong style={{ fontSize: "0.88rem" }}>{evt.event_type}</strong>
                          <div className="muted" style={{ fontSize: "0.78rem" }}>
                            <code>{evt.tool_name}</code> · {evt.actor_role} ·{" "}
                            {formatDateTime(evt.created_at)}
                          </div>
                        </div>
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
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </details>
          )}

          {/* 7. Technical Agent Configuration (Agency Admin only) */}
          {isAgencyAdmin && (
            <details className={styles.accordion}>
              <summary className={styles.accordionSummary}>
                <span>Technical Agent Configuration ({agents.length})</span>
                <span className="muted" style={{ fontSize: "0.82rem" }}>
                  Approved model selection, temperature, token limits, and granular skill overrides
                </span>
              </summary>
              <div className={styles.accordionBody}>
                <div className={styles.actions}>
                  <Link href="/dashboard/ai/agents/new" className="btn small">
                    + New Technical Agent Profile
                  </Link>
                  <Link href="/dashboard/ai/agents" className="btn ghost small">
                    All Agent Profiles →
                  </Link>
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {agents.map((a) => (
                    <div key={a.id} className={styles.toggleRow}>
                      <div>
                        <strong>{a.name}</strong>{" "}
                        <span className="muted" style={{ fontSize: "0.8rem" }}>
                          (temp: {a.temperature}, max tokens: {a.max_tokens})
                        </span>
                      </div>
                      <Link href={`/dashboard/ai/agents/${a.id}`} className="btn ghost small">
                        Edit Technical Settings →
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            </details>
          )}
        </div>
      </main>
    </DashboardRouteShell>
  );
}
