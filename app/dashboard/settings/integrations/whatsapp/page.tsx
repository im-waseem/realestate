import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { WhatsAppIntegrationClient } from "@/components/dashboard/whatsapp-integration-client";
import { requireAgencyFeature } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWhatsAppIntegrationStatus, isGlobalWhatsAppEnabled } from "@/lib/whatsapp/onboarding";

export const metadata: Metadata = {
  title: "WhatsApp Business integration | Settings",
  robots: { index: false, follow: false },
};

export default async function WhatsAppIntegrationSettingsPage() {
  const user = await requireAgencyFeature("whatsapp");
  const globalEnabled = await isGlobalWhatsAppEnabled();

  if (user.role === "super_admin") {
    return (
      <DashboardRouteShell user={user} title="WhatsApp integration" globalWhatsAppEnabled={globalEnabled}>
        <main className="workspace dashboard">
          <article className="panel" style={{ padding: "26px", display: "grid", gap: "12px" }}>
            <p className="kicker">PLATFORM ADMINISTRATION</p>
            <h1 style={{ margin: 0 }}>Agency-owned WhatsApp Business connections</h1>
            <p className="muted" style={{ margin: 0 }}>
              Global platform WhatsApp switch (<code>platform_settings.whatsapp_enabled</code>):{" "}
              <strong>{globalEnabled ? "Enabled" : "Disabled"}</strong>.
            </p>
            <p className="muted" style={{ margin: 0 }}>
              Each approved agency connects its own WhatsApp Business Account from its agency dashboard. Enable or
              disable WhatsApp access per agency under Agencies → Feature access or Agency approvals.
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <Link className="btn" href="/dashboard#agencies">
                Manage agency feature access
              </Link>
              <Link className="btn workspace-secondary" href="/dashboard/admin/agencies?status=approved">
                Open approved agency controls
              </Link>
            </div>
          </article>
        </main>
      </DashboardRouteShell>
    );
  }

  if (!user.agency_id || user.agency_is_active === false || !globalEnabled || user.role !== "agency_admin") {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const { data: agency } = await supabase
    .from("agencies")
    .select("name")
    .eq("id", user.agency_id)
    .maybeSingle();

  const initialStatus = await getWhatsAppIntegrationStatus({
    user,
    agencyId: user.agency_id,
    refresh: false,
  });

  return (
    <DashboardRouteShell user={user} title="WhatsApp integration" globalWhatsAppEnabled={globalEnabled}>
      <main className="workspace dashboard">
        <div style={{ marginBottom: "14px" }}>
          <Link className="muted" href="/dashboard#agency-details">
            ← Back to Agency Settings
          </Link>
        </div>
        <WhatsAppIntegrationClient
          initialStatus={initialStatus}
          agencyName={agency?.name || "Your agency"}
        />
      </main>
    </DashboardRouteShell>
  );
}
