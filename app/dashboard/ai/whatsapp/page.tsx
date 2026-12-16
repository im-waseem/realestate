import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { WhatsAppAutomationClient } from "@/components/dashboard/ai/WhatsAppAutomationClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listAgencyWhatsAppConversations } from "@/lib/whatsapp/inbox";

export const metadata: Metadata = {
  title: "WhatsApp Automation | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiWhatsAppAutomationPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";

  const [agents, inbox] = await Promise.all([
    listAgencyAgents({ agencyId }),
    listAgencyWhatsAppConversations({ agencyId }).catch(() => ({
      conversations: [],
      connections: [],
      staff: [],
      needsHumanCount: 0,
    })),
  ]);
  const connections = inbox.connections;

  const connectedLine = connections.find((c) => c.connection_status === "connected") || null;
  const whatsappAgent =
    agents.find((a) => a.is_default_whatsapp && a.channel_scope?.includes("whatsapp")) ||
    agents.find((a) => a.channel_scope?.includes("whatsapp")) ||
    null;

  return (
    <DashboardRouteShell
      user={user}
      title="WhatsApp Automation"
      currentPath="/dashboard/ai/whatsapp"
      globalAiEnabled={true}
    >
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">WHATSAPP OPERATIONS</p>
              <h1 className={styles.title}>
                WhatsApp <em>Automation.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Monitor automated WhatsApp replies, step in when customers request a human, and pause or resume AI per thread.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="whatsapp" canManageAgents={canManage} />

          <WhatsAppAutomationClient
            initialConversations={inbox.conversations}
            connection={connectedLine}
            whatsappAgentName={whatsappAgent?.name || null}
            whatsappAgentActive={Boolean(
              connectedLine && whatsappAgent && whatsappAgent.status === "active",
            )}
            canToggleAi={true}
          />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
