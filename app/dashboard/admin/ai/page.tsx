import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AdminAiControlPlaneClient } from "@/components/dashboard/ai/AdminAiControlPlaneClient";
import { AdminAiProvidersClient } from "@/components/dashboard/ai/AdminAiProvidersClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { SuperAdminSubpageShell } from "@/components/dashboard/super-admin/SuperAdminShell";
import { getPlatformAiAdminOverview } from "@/lib/ai/metering";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "AI Control Plane & Metering | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AdminAiProvidersPage() {
  const user = await requireUser();
  if (user.role !== "super_admin") notFound();

  const overview = await getPlatformAiAdminOverview();

  return (
    <SuperAdminSubpageShell
      user={user}
      title="AI Control Plane"
      currentPath="/dashboard/admin/ai"
    >
      <main className="workspace dashboard">
        <div className={styles.page}>
          <PageHeader
            eyebrow="Platform Administration"
            badge={`${overview.models.length} models · ${overview.entitlements.length} metered agencies`}
            title="AI Platform Control Plane"
            subtitle="Manage encrypted LLM providers, model costs, global skill registry, agency credit entitlements, failed jobs, agent activity, and platform audit trails."
            actions={
              <Link className="btn small workspace-secondary" href="/dashboard/admin/agencies?status=approved">
                Manage Agency AI Access →
              </Link>
            }
          />

          <AdminAiProvidersClient
            initialGlobalEnabled={overview.globalEnabled}
            initialProviders={overview.providers}
            initialModels={overview.models}
          />

          <AdminAiControlPlaneClient
            initialSkills={overview.skills}
            initialEntitlements={overview.entitlements}
            initialTransactions={overview.creditTransactions}
            initialUsageEvents={overview.usageEvents}
            initialFailedJobs={overview.failedJobs}
            initialAgents={overview.agentActivity}
            initialAuditEvents={overview.auditEvents}
            agencies={overview.agencies}
          />
        </div>
      </main>
    </SuperAdminSubpageShell>
  );
}
