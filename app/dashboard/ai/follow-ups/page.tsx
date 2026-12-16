import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { FollowUpsApprovalsClient } from "@/components/dashboard/ai/FollowUpsApprovalsClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listAgencyAgents } from "@/lib/ai/agents";
import { listApprovalRequests } from "@/lib/ai/approvals";
import { listAgencyRoutines, listRoutineRuns } from "@/lib/ai/routines";

export const metadata: Metadata = {
  title: "Follow-ups & Approvals | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiFollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";
  const query = await searchParams;
  const initialTab = query.tab === "approvals" ? "approvals" : "follow-ups";

  const [routines, runs, approvals, agents] = await Promise.all([
    listAgencyRoutines({ agencyId }),
    listRoutineRuns({ agencyId, limit: 30 }),
    listApprovalRequests({ agencyId, limit: 50 }),
    listAgencyAgents({ agencyId }),
  ]);

  const defaultAgentId =
    agents.find((a) => a.status === "active" && a.is_default_whatsapp)?.id ||
    agents.find((a) => a.status === "active")?.id ||
    agents[0]?.id ||
    null;

  return (
    <DashboardRouteShell
      user={user}
      title="Follow-ups & Approvals"
      currentPath="/dashboard/ai/follow-ups"
      globalAiEnabled={true}
    >
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">PROACTIVE CARE &amp; OVERSIGHT</p>
              <h1 className={styles.title}>
                Follow-ups &amp; <em>Approvals.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Automate customer reminders and review important site visits, commitments, or discounts before they go out.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="follow-ups" canManageAgents={canManage} />

          <FollowUpsApprovalsClient
            initialTab={initialTab}
            initialRoutines={routines}
            initialRuns={runs}
            initialApprovals={approvals}
            defaultAgentId={defaultAgentId}
            agents={agents}
            canManage={canManage}
          />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
