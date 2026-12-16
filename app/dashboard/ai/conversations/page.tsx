import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { ConversationsClient } from "@/components/dashboard/ai/ConversationsClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listAgencyConversations } from "@/lib/ai/runtime/engine";

export const metadata: Metadata = {
  title: "AI Conversations | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiConversationsPage({
  searchParams,
}: {
  searchParams: Promise<{ agentId?: string }>;
}) {
  const { user, agencyId } = await requireAiDashboardAccess();
  const query = await searchParams;
  const canManageAgents = user.role === "agency_admin";

  const [agents, conversations] = await Promise.all([
    listAgencyAgents({ agencyId }),
    listAgencyConversations({ agencyId, limit: 50 }),
  ]);

  return (
    <DashboardRouteShell user={user} title="AI Conversations" currentPath="/dashboard/ai/conversations" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">PERSISTENT RUNTIME CONVERSATIONS</p>
              <h1 className={styles.title}>
                AI <em>Conversations.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Review persistent threads and run multi-turn conversations with your agency&apos;s AI agents.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="conversations" canManageAgents={canManageAgents} />

          <ConversationsClient
            agents={agents}
            initialConversations={conversations}
            initialSelectedAgentId={query.agentId}
            canTestDraft={canManageAgents}
          />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
