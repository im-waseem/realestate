import Link from "next/link";
import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import styles from "@/components/dashboard/whatsapp-marketing.module.css";
import { listWhatsAppContacts } from "@/lib/whatsapp/contacts";
import { listAgencyWhatsAppConversations } from "@/lib/whatsapp/inbox";
import { requireWhatsAppDashboardAccess } from "@/lib/whatsapp/onboarding";
import { listWhatsAppTemplates } from "@/lib/whatsapp/templates";

export const metadata: Metadata = {
  title: "WhatsApp Marketing Hub | NammaBhoomi",
  robots: { index: false, follow: false },
};

export default async function WhatsAppMarketingHubPage() {
  const { user, agencyId } = await requireWhatsAppDashboardAccess();

  const [contactsData, templatesData, inboxData] = await Promise.all([
    listWhatsAppContacts({ agencyId, rawFilters: { pageSize: 5 } }),
    listWhatsAppTemplates({ agencyId }),
    listAgencyWhatsAppConversations({ agencyId }),
  ]);

  const approvedTemplates = templatesData.templates.filter((t) => t.approval_status === "APPROVED").length;
  const activeConnections = templatesData.connections.filter((c) => c.connection_status === "connected").length;
  const canManageIntegration = user.role === "agency_admin";

  return (
    <DashboardRouteShell user={user} title="WhatsApp marketing" globalWhatsAppEnabled={true}>
      <main className="workspace dashboard">
        <div className={styles.page}>
          <section className={`panel ${styles.header}`}>
            <div>
              <p className="kicker">AGENCY WHATSAPP PLATFORM</p>
              <h1 className={styles.title}>
                WhatsApp <em>operations hub.</em>
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Manage your agency&apos;s contacts, consent ledger, Meta templates, and human-handoff inbox.
              </p>
            </div>
            {canManageIntegration && (
              <div className={styles.actions}>
                <Link className="btn small" href="/dashboard/settings/integrations/whatsapp">
                  Meta Connection Settings
                </Link>
              </div>
            )}
          </section>

          <section className={styles.statsGrid}>
            <article className={`panel ${styles.statCard}`}>
              <span>Active WABA numbers</span>
              <strong>{activeConnections}</strong>
              {canManageIntegration ? (
                <Link href="/dashboard/settings/integrations/whatsapp">Manage connections →</Link>
              ) : (
                <span className="muted">Managed by agency admin</span>
              )}
            </article>
            <article className={`panel ${styles.statCard}`}>
              <span>Contacts &amp; consent</span>
              <strong>{contactsData.marketingEligibleCount} / {contactsData.totalContactsInWorkspace}</strong>
              <Link href="/dashboard/marketing/whatsapp/contacts">Open contacts &amp; segments →</Link>
            </article>
            <article className={`panel ${styles.statCard}`}>
              <span>Approved templates</span>
              <strong>{approvedTemplates} / {templatesData.templates.length}</strong>
              <Link href="/dashboard/marketing/whatsapp/templates">Sync &amp; preview templates →</Link>
            </article>
            <article className={`panel ${styles.statCard}`}>
              <span>Inbox awaiting follow-up</span>
              <strong>{inboxData.needsHumanCount}</strong>
              <Link href="/dashboard/marketing/whatsapp/inbox">Open agency inbox →</Link>
            </article>
          </section>
        </div>
      </main>
    </DashboardRouteShell>
  );
}
