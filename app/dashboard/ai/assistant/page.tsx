import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { AssistantSettingsClient } from "@/components/dashboard/ai/AssistantSettingsClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listApprovedAiModels } from "@/lib/ai/providers/registry";
import { listAgentGrantedSkills, listGlobalAiSkills } from "@/lib/ai/skills/registry";
import type { AiAgentGrantedSkill } from "@/lib/ai/types";
import { listAgencyWhatsAppConversations } from "@/lib/whatsapp/inbox";

export const metadata: Metadata = {
  title: "AI Assistant Settings | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiAssistantPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";

  const [agents, models, skillsCatalog, whatsappInbox] = await Promise.all([
    listAgencyAgents({ agencyId }),
    listApprovedAiModels(),
    listGlobalAiSkills(),
    listAgencyWhatsAppConversations({ agencyId }).catch(() => ({
      conversations: [],
      connections: [],
      staff: [],
      needsHumanCount: 0,
    })),
  ]);
  const whatsappConnections = whatsappInbox.connections;

  const grantsEntries = await Promise.all(
    agents.map(async (agent) => {
      const grants = await listAgentGrantedSkills({ agencyId, agentId: agent.id }).catch(() => []);
      return [agent.id, grants] as const;
    }),
  );
  const grantedSkillsByAgentId: Record<string, AiAgentGrantedSkill[]> =
    Object.fromEntries(grantsEntries);

  const initialSelectedAgent =
    agents.find((a) => a.is_default_whatsapp) ||
    agents.find((a) => a.status === "active") ||
    agents[0] ||
    null;
  const defaultModelId =
    models.find((m) => m.is_default)?.id || models[0]?.id || null;

  return (
    <DashboardRouteShell
      user={user}
      title="AI Assistant"
      currentPath="/dashboard/ai/assistant"
      globalAiEnabled={true}
    >
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">ASSISTANT CONFIGURATION</p>
              <h1 className={styles.title}>
                Manage Your <em>AI Assistant.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Customize how your assistant greets buyers, which languages it speaks, and what tasks it can handle.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="assistant" canManageAgents={canManage} />

          <AssistantSettingsClient
            agents={agents}
            initialSelectedAgent={initialSelectedAgent}
            defaultModelId={defaultModelId}
            skillsCatalog={skillsCatalog}
            grantedSkillsByAgentId={grantedSkillsByAgentId}
            whatsappConnections={whatsappConnections}
            canManage={canManage}
          />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
