import Link from "next/link";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { DashboardTools } from "@/components/tools/dashboard-tools";
import { requireAgencyFeature } from "@/lib/auth";

export const metadata: Metadata = { title: "Property finance tools", robots: { index: false, follow: false } };

export default async function ToolsPage() {
  const user = await requireAgencyFeature("tools");

  return (
    <DashboardRouteShell user={user} title="Finance tools" currentPath="/dashboard/tools">
      <div className="workspace editor">
        <p className="kicker">AGENCY TOOLKIT</p>
        <div className="workspace-title">
          <div>
            <h1>Property finance <em>tools.</em></h1>
            <p className="muted">Explore estimates for loans, ownership costs, returns and property areas. Results stay in this browser.</p>
          </div>
          <Link className="btn workspace-secondary" href="/dashboard#services">Service providers</Link>
        </div>
        <DashboardTools />
      </div>
    </DashboardRouteShell>
  );
}
