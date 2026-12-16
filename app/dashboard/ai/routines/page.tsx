import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { RoutinesClient } from "@/components/dashboard/ai/RoutinesClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listAgencyRoutines, listRoutineRuns } from "@/lib/ai/routines";

export const metadata: Metadata = {
  title: "AI Routines | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiRoutinesPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";

  const [routines, runs, agents] = await Promise.all([
    listAgencyRoutines({ agencyId }),
    listRoutineRuns({ agencyId, limit: 40 }),
    listAgencyAgents({ agencyId }),
  ]);

  return (
    <DashboardRouteShell user={user} title="AI Routines" currentPath="/dashboard/ai/routines" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">DURABLE SCHEDULER &amp; AUTOMATIONS</p>
              <h1 className={styles.title}>
                AI <em>Routines.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Configure timezone-aware recurring, scheduled, and event-driven automations powered by NammaBhoomi&apos;s PostgreSQL durable queue.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="routines" canManageAgents={canManage} />

          <RoutinesClient
            initialRoutines={routines}
            initialRuns={runs}
            agents={agents}
            canManage={canManage}
          />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
