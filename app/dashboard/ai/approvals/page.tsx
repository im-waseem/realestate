import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { ApprovalsClient } from "@/components/dashboard/ai/ApprovalsClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listApprovalRequests } from "@/lib/ai/approvals";

export const metadata: Metadata = {
  title: "AI Approvals | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiApprovalsPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManage = user.role === "agency_admin";
  const approvals = await listApprovalRequests({ agencyId, limit: 60 });

  return (
    <DashboardRouteShell user={user} title="AI Approvals" currentPath="/dashboard/ai/approvals" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">HUMAN-IN-THE-LOOP GOVERNANCE</p>
              <h1 className={styles.title}>
                Human <em>Approvals.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Review, modify, approve, or reject high-risk CRM actions, site visit confirmations, commercial commitments, and sensitive WhatsApp replies.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="approvals" canManageAgents={canManage} />

          <ApprovalsClient initialApprovals={approvals} canReview={canManage} />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
