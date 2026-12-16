import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { KnowledgeClient } from "@/components/dashboard/ai/KnowledgeClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyMemory } from "@/lib/ai/memory/agency";

export const metadata: Metadata = {
  title: "AI Knowledge | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiKnowledgePage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";
  const items = await listAgencyMemory({ agencyId, includeInactive: true });

  return (
    <DashboardRouteShell user={user} title="AI Knowledge" currentPath="/dashboard/ai/knowledge" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">AGENCY MEMORY &amp; RAG</p>
              <h1 className={styles.title}>
                Agency <em>Knowledge Base.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Store agency policies, FAQs, communication preferences, and synced property knowledge strictly isolated to your workspace.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="knowledge" canManageAgents={canManage} />

          <KnowledgeClient initialItems={items} canManage={canManage} />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
