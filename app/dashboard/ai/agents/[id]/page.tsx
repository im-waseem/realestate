import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AgentBuilderClient } from "@/components/dashboard/ai/AgentBuilderClient";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { AiServiceError, requireAiDashboardAccess } from "@/lib/ai/access";
import { getAgencyAgent } from "@/lib/ai/agents";
import { listApprovedAiModels } from "@/lib/ai/providers/registry";
import { listAgentGrantedSkills, listGlobalAiSkills } from "@/lib/ai/skills/registry";

export const metadata: Metadata = {
  title: "Configure AI Agent | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function EditAiAgentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, agencyId } = await requireAiDashboardAccess();
  const { id } = await params;

  let agent;
  try {
    agent = await getAgencyAgent({ agencyId, agentId: id });
  } catch (err) {
    if (err instanceof AiServiceError && err.status === 404) notFound();
    throw err;
  }

  const [models, skillsCatalog, grantedSkills] = await Promise.all([
    listApprovedAiModels(),
    listGlobalAiSkills(),
    listAgentGrantedSkills({ agencyId, agentId: agent.id }),
  ]);
  const canManageAgents = user.role === "agency_admin";

  return (
    <DashboardRouteShell user={user} title={agent.name} currentPath="/dashboard/ai/agents" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">AGENT CONFIGURATION</p>
              <h1 className={styles.title}>
                {agent.name}
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Edit instructions, model settings, memory flags, granted skills, or test live turns in the Studio Sandbox.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="agents" canManageAgents={canManageAgents} />

          <AgentBuilderClient
            agent={agent}
            models={models}
            skillsCatalog={skillsCatalog}
            initialGrantedSkills={grantedSkills}
            canManageAgents={canManageAgents}
          />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
