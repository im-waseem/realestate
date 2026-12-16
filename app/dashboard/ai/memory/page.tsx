import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { AiStudioSubnav } from "@/components/dashboard/ai/AiStudioSubnav";
import { CustomerMemoryClient } from "@/components/dashboard/ai/CustomerMemoryClient";
import styles from "@/components/dashboard/ai/ai-studio.module.css";
import { requireAiDashboardAccess } from "@/lib/ai/access";
import { listCustomerMemory } from "@/lib/ai/memory/customer";

export const metadata: Metadata = {
  title: "Customer Memory | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function AiCustomerMemoryPage() {
  const { user, agencyId } = await requireAiDashboardAccess();
  const canManageAgents = user.role === "agency_admin";
  const items = await listCustomerMemory({ agencyId });

  return (
    <DashboardRouteShell user={user} title="Customer Memory" currentPath="/dashboard/ai/memory" globalAiEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={styles.header}>
            <div>
              <p className="kicker">PER-CUSTOMER PERSISTENT MEMORY</p>
              <h1 className={styles.title}>
                Customer <em>Memory.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Review, correct, or delete customer requirements, budgets, preferred locations, language, and summaries. Never shared across customers or agencies.
              </p>
            </div>
          </section>

          <AiStudioSubnav active="memory" canManageAgents={canManageAgents} />

          <CustomerMemoryClient initialItems={items} />
        </div>
      </main>
    </DashboardRouteShell>
  );
}
