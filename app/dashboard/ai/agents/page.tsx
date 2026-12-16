import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AgentListClient } from "@/components/dashboard/ai/AgentListClient";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listApprovedAiModels } from "@/lib/ai/providers/registry";

export const metadata: Metadata = {
  title: "AI Agents | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiAgentsDirectoryPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManageAgents = user.role === "agency_admin";

  const [agents, models] = await Promise.all([
    listAgencyAgents({ agencyId }),
    listApprovedAiModels(),
  ]);

  return (
    <DashboardRouteShell user={user} title="AI Agents" currentPath="/dashboard/ai/agents" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">AGENCY AGENTS</p>
              <h1 className={styles.title}>
                Configured <em>AI Agents.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Activate, pause, or test specialized real estate agents scoped strictly to your agency.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="agents" canManageAgents={canManageAgents} />

          <AgentListClient initialAgents={agents} models={models} canManageAgents={canManageAgents} />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
