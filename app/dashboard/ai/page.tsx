import Link from "next/link";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listApprovedAiModels } from "@/lib/ai/providers/registry";
import { listAgencyConversations } from "@/lib/ai/runtime/engine";

export const metadata: Metadata = {
  title: "AI Studio Overview | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiStudioOverviewPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManageAgents = user.role === "agency_admin";

  const [agents, models, conversations] = await Promise.all([
    listAgencyAgents({ agencyId }),
    listApprovedAiModels(),
    listAgencyConversations({ agencyId, limit: 25 }),
  ]);

  const activeAgents = agents.filter((a) => a.status === "active").length;
  const pausedAgents = agents.filter((a) => a.status === "paused" || a.status === "draft").length;

  return (
    <DashboardRouteShell user={user} title="AI Studio" currentPath="/dashboard/ai" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">AGENCY AI AGENT PLATFORM</p>
              <h1 className={styles.title}>
                NammaBhoomi <em>AI Studio.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Build, configure, and test agency-isolated real estate AI agents using approved models and strict tenant boundaries.
              </p>
            </div>
            {canManageAgents && (
              <div className={styles.actions}>
                <Link href="/dashboard/ai/agents/new" className="btn small">
                  + Create AI Agent
                </Link>
              </div>
            )}
          </section>

          <AiStudioSubnav active="overview" canManageAgents={canManageAgents} />

          <section className={styles.statsGrid}>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Active Agents</span>
              <strong className={styles.statValue}>{activeAgents}</strong>
              <Link href="/dashboard/ai/agents">Manage agents →</Link>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Paused / Draft</span>
              <strong className={styles.statValue}>{pausedAgents}</strong>
              <span className="muted">Ready for review</span>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Studio Conversations</span>
              <strong className={styles.statValue}>{conversations.length}</strong>
              <Link href="/dashboard/ai/conversations">Open conversations →</Link>
            </article>
            <article className={styles.statCard}>
              <span className={styles.statLabel}>Approved Models</span>
              <strong className={styles.statValue}>{models.length}</strong>
              <span className="muted">Managed by platform admin</span>
            </article>
          </section>

          {models.length === 0 && (
            <section className={styles.panelCard}>
              <p className="notice" style={{ margin: 0 }}>
                No approved AI model is enabled yet. Ask your platform administrator to configure an AI provider and enable at least one model before running live conversations.
              </p>
            </section>
          )}
        </div>
      </main>
    </DashboardRouteShell>
  );
}
