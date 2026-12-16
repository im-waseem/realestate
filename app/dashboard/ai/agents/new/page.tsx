import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AgentBuilderClient } from "@/components/dashboard/ai/AgentBuilderClient";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listApprovedAiModels } from "@/lib/ai/providers/registry";

export const metadata: Metadata = {
  title: "Create AI Agent | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function NewAiAgentPage() {
  const { user } = await requireAiDashboardAccess();
  if (user.role !== "agency_admin") notFound();

  const models = await listApprovedAiModels();

  return (
    <DashboardRouteShell user={user} title="Agent Builder" currentPath="/dashboard/ai/agents/new" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">AGENT BUILDER</p>
              <h1 className={styles.title}>
                Build a new <em>AI Agent.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Configure identity, instructions, approved LLM model, languages, and memory governance.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="builder" canManageAgents={true} />

          <AgentBuilderClient models={models} canManageAgents={true} />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
