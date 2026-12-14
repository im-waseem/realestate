import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { WhatsAppInboxClient } from "@/components/dashboard/whatsapp-inbox-client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWhatsAppConversationDetail, listAgencyWhatsAppConversations } from "@/lib/whatsapp/inbox";
import { requireWhatsAppDashboardAccess } from "@/lib/whatsapp/onboarding";

export const metadata: Metadata = {
  title: "WhatsApp Agency Inbox | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function WhatsAppInboxPage() {
  const { user, agencyId } = await requireWhatsAppDashboardAccess();

  const supabase = await createSupabaseServerClient();
  const { data: agency } = await supabase
    .from("agencies")
    .select("name")
    .eq("id", agencyId)
    .maybeSingle();

  const list = await listAgencyWhatsAppConversations({ agencyId });
  const initialDetail = list.conversations[0]
    ? await getWhatsAppConversationDetail({
        agencyId,
        contactId: list.conversations[0].contact.id,
      })
    : null;

  return (
    <DashboardRouteShell user={user} title="WhatsApp inbox" globalWhatsAppEnabled={true}>
      <main className="workspace dashboard">
        <WhatsAppInboxClient
          initialConversations={list.conversations}
          initialConnections={list.connections}
          initialStaff={list.staff}
          initialNeedsHumanCount={list.needsHumanCount}
          initialDetail={initialDetail}
          currentUserId={user.id}
          isAgencyAdmin={user.role === "agency_admin"}
          agencyName={agency?.name || "Your agency"}
        />
      </main>
    </DashboardRouteShell>
  );
}
