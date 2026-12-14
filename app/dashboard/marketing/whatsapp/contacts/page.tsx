import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { WhatsAppContactsClient } from "@/components/dashboard/whatsapp-contacts-client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listWhatsAppContacts } from "@/lib/whatsapp/contacts";
import { requireWhatsAppDashboardAccess } from "@/lib/whatsapp/onboarding";

export const metadata: Metadata = {
  title: "WhatsApp Contacts & Consent | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function WhatsAppContactsPage() {
  const { user, agencyId } = await requireWhatsAppDashboardAccess();

  const supabase = await createSupabaseServerClient();
  const { data: agency } = await supabase
    .from("agencies")
    .select("name")
    .eq("id", agencyId)
    .maybeSingle();

  const initialData = await listWhatsAppContacts({ agencyId });

  return (
    <DashboardRouteShell user={user} title="WhatsApp contacts" globalWhatsAppEnabled={true}>
      <main className="workspace dashboard">
        <WhatsAppContactsClient
          initialData={initialData}
          agencyName={agency?.name || "Your agency"}
          canManageIntegration={user.role === "agency_admin"}
        />
      </main>
    </DashboardRouteShell>
  );
}
