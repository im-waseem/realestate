import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { WhatsAppTemplatesClient } from "@/components/dashboard/whatsapp-templates-client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireWhatsAppDashboardAccess } from "@/lib/whatsapp/onboarding";
import { listWhatsAppTemplates } from "@/lib/whatsapp/templates";

export const metadata: Metadata = {
  title: "WhatsApp Templates | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function WhatsAppTemplatesPage() {
  const { user, agencyId } = await requireWhatsAppDashboardAccess();

  const supabase = await createSupabaseServerClient();
  const { data: agency } = await supabase
    .from("agencies")
    .select("name")
    .eq("id", agencyId)
    .maybeSingle();

  const initial = await listWhatsAppTemplates({ agencyId });

  return (
    <DashboardRouteShell user={user} title="WhatsApp templates" globalWhatsAppEnabled={true}>
      <main className="workspace dashboard">
        <WhatsAppTemplatesClient
          initialConnections={initial.connections}
          initialTemplates={initial.templates}
          canManageTemplates={user.role === "agency_admin"}
          configReady={initial.configReady}
          agencyName={agency?.name || "Your agency"}
        />
      </main>
    </DashboardRouteShell>
  );
}
