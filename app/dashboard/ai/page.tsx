import Link from "next/link";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiOnboardingWizard } from "@/components/dashboard/ai/AiOnboardingWizard";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { StatusBadge } from "@/components/dashboard/shared/StatusBadge";
import { formatDateTime } from "@/components/dashboard/shared/format";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listApprovalRequests } from "@/lib/ai/approvals";
import { listCustomerMemory } from "@/lib/ai/memory/customer";
import { listApprovedAiModels } from "@/lib/ai/providers/registry";
import { listAgencyRoutines } from "@/lib/ai/routines";
import { listAgencyConversations } from "@/lib/ai/runtime/engine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { listAgencyWhatsAppConversations } from "@/lib/whatsapp/inbox";

export const metadata: Metadata = {
  title: "Your AI Assistant | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiStudioOverviewPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";
  const admin = createSupabaseAdminClient();

  const [
    agents,
    models,
    conversations,
    approvals,
    routines,
    pendingFollowups,
    waInbox,
    publishedPropsRes,
  ] = await Promise.all([
    listAgencyAgents({ agencyId }),
    listApprovedAiModels(),
    listAgencyConversations({ agencyId, limit: 25 }),
    listApprovalRequests({ agencyId, status: "pending", limit: 20 }),
    listAgencyRoutines({ agencyId }),
    listCustomerMemory({ agencyId, memoryType: "pending_followup" }),
    listAgencyWhatsAppConversations({ agencyId }).catch(() => ({
      conversations: [],
      connections: [],
      staff: [],
      needsHumanCount: 0,
    })),
    admin
      .from("properties")
      .select("id", { count: "exact", head: true })
      .eq("agency_id", agencyId)
      .eq("status", "published"),
  ]);
  const waConnections = waInbox.connections;

  const activeAgents = agents.filter((a) => a.status === "active");
  const primaryAgent =
    activeAgents.find((a) => a.is_default_whatsapp) ||
    activeAgents[0] ||
    agents[0] ||
    null;
  const isAiActive = activeAgents.length > 0;
  const connectedWa = waConnections.find((c) => c.connection_status === "connected") || null;
  const whatsappAiReady = Boolean(
    connectedWa &&
      activeAgents.some(
        (a) => Array.isArray(a.channel_scope) && a.channel_scope.includes("whatsapp"),
      ),
  );
  const activeFollowupRoutines = routines.filter((r) => r.status === "active").length;
  const followupsDueCount = pendingFollowups.filter((f) => f.is_active).length;
  const defaultModelId =
    models.find((m) => m.is_default)?.id || models[0]?.id || null;
  const publishedPropertiesCount = publishedPropsRes.count ?? 0;
  const showOnboarding = !isAiActive;
  const completedSteps = [
    Boolean(primaryAgent),
    Boolean(connectedWa) || publishedPropertiesCount > 0,
    isAiActive,
  ].filter(Boolean).length;

  return (
    <DashboardRouteShell
      user={user}
      title="Your AI Assistant"
      currentPath="/dashboard/ai"
      globalAiEnabled={true}
    >
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">NAMMABHOOMI AI ASSISTANT</p>
              <h1 className={styles.title}>
                Your <em>AI Assistant.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Let AI handle routine enquiries while your team focuses on customers.
              </p>
            </div>
            <div className={styles.actions}>
              <StatusBadge
                label={isAiActive ? "AI Active" : "AI Paused"}
                tone={isAiActive ? "success" : "warn"}
              />
              <Link href="/dashboard/ai/assistant" className="btn small">
                Manage AI Assistant
              </Link>
            </div>
          </section>

          <AiStudioSubnav active="overview" canManageAgents={canManage} />

          {showOnboarding && (
            <AiOnboardingWizard
              initialAgent={primaryAgent}
              defaultModelId={defaultModelId}
              whatsappConnected={Boolean(connectedWa)}
              publishedPropertiesCount={publishedPropertiesCount}
              hasConversationHistory={conversations.length > 0}
              canManage={canManage}
            />
          )}

          <section className={styles.statsGrid}>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>AI Status</span>
              <strong className={styles.statValue}>{isAiActive ? "Active" : "Paused"}</strong>
              <span className="muted">
                {primaryAgent ? primaryAgent.name : "No assistant set up yet"}
              </span>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>Enquiries Handled by AI</span>
              <strong className={styles.statValue}>{conversations.length}</strong>
              <span className="muted">
                {activeFollowupRoutines} active follow-up automations
              </span>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>Waiting for Human Attention</span>
              <strong className={styles.statValue}>{waInbox.needsHumanCount}</strong>
              <Link href="/dashboard/ai/whatsapp">Review WhatsApp handoffs →</Link>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>Follow-ups Due</span>
              <strong className={styles.statValue}>{followupsDueCount}</strong>
              <Link href="/dashboard/ai/follow-ups">Open Follow-ups →</Link>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>Pending Approvals</span>
              <strong className={styles.statValue}>{approvals.length}</strong>
              <Link href="/dashboard/ai/follow-ups?tab=approvals">Review approvals →</Link>
            </article>

            <article className={styles.statCard}>
              <span className={styles.statLabel}>WhatsApp AI Status</span>
              <strong style={{ fontSize: "1.15rem", fontWeight: 700 }}>
                {whatsappAiReady
                  ? "Auto-Replies On"
                  : connectedWa
                    ? "Connected (AI Off)"
                    : "Not Connected"}
              </strong>
              <span className="muted">
                {connectedWa?.display_phone_number || "Connect WhatsApp line in settings"}
              </span>
            </article>
          </section>

          <section className={styles.panelCard}>
            <div className={styles.agentCardHeader}>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Recent AI Conversations</h2>
                <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.84rem" }}>
                  Latest customer questions handled across WhatsApp and your team workspace.
                </p>
              </div>
              <Link href="/dashboard/ai/advanced" className="btn ghost small">
                View Full History →
              </Link>
            </div>

            {conversations.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                No conversations yet. Try testing your assistant or enable WhatsApp auto-replies.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {conversations.slice(0, 8).map((conv) => (
                  <div key={conv.id} className={styles.toggleRow}>
                    <div>
                      <strong style={{ display: "block", fontSize: "0.92rem" }}>
                        {conv.title || "Customer conversation"}
                      </strong>
                      <span className="muted" style={{ fontSize: "0.78rem" }}>
                        {conv.channel === "whatsapp"
                          ? "WhatsApp"
                          : conv.channel === "routine"
                            ? "Follow-up Routine"
                            : "Test Chat"}{" "}
                        · {formatDateTime(conv.updated_at)}
                      </span>
                    </div>
                    <StatusBadge
                      label={conv.status === "paused_for_human" ? "Human Handoff" : conv.status}
                      tone={conv.status === "paused_for_human" ? "warn" : "success"}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {!showOnboarding && (
            <details className={styles.accordion}>
              <summary className={styles.accordionSummary}>
                <span>Setup Checklist ({completedSteps}/3 completed)</span>
                <span className="muted" style={{ fontSize: "0.82rem" }}>Expand checklist</span>
              </summary>
              <div className={styles.accordionBody}>
                <AiOnboardingWizard
                  initialAgent={primaryAgent}
                  defaultModelId={defaultModelId}
                  whatsappConnected={Boolean(connectedWa)}
                  publishedPropertiesCount={publishedPropertiesCount}
                  hasConversationHistory={conversations.length > 0}
                  canManage={canManage}
                />
              </div>
            </details>
          )}
        </div>
      </main>
    </DashboardRouteShell>
  );
}
