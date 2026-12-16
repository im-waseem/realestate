import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { logout } from "@/app/actions";
import { currentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAgencyFeature } from "@/lib/features";
import { getWhatsAppAccessSummary } from "@/lib/whatsapp/navigation";
import { isGlobalWhatsAppEnabled } from "@/lib/whatsapp/onboarding";
import { isGlobalAiEnabled } from "@/lib/ai/access";
import { DEMO_MODE } from "@/lib/demo/config";
import { getGuideArticles } from "@/lib/real-estate-guide";
import { DemoWorkspace } from "@/app/demo/workspace";
import { Notice } from "@/components/platform";
import { ActionToast } from "@/components/dashboard/action-toast";
import { AppShell, DashboardSection } from "@/components/dashboard/AppShell";
import { getDashboardNavGroups } from "@/components/dashboard/navigation";
import type { NavGroup } from "@/components/dashboard/Sidebar";
import { AgencyOverview } from "@/components/dashboard/agency/AgencyOverview";
import { PlatformOverview } from "@/components/dashboard/super-admin/PlatformOverview";
import { SectionSkeleton } from "@/components/dashboard/shared/Skeleton";
import {
  AgenciesAdminSection,
  AgencyDetailsSection,
  AnalyticsAdminSection,
  GuideSection,
  HomeLoansSection,
  InventorySection,
  LeadsSection,
  LoanSettingsSection,
  LoansAdminSection,
  OrdersSection,
  ServicesSection,
  TeamSection,
  ToolsSection,
} from "@/components/dashboard/sections/SecondarySections";

export const metadata: Metadata = { title: "Overview" };

type DashboardQuery = {
  toast?: string;
  message?: string;
  leadsPage?: string;
  enquiryStatus?: string;
  enquirySearch?: string;
  assignedTo?: string;
  propertyId?: string;
  openAgency?: string;
  openLoanAgency?: string;
  range?: string;
};

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<DashboardQuery>;
}) {
  const query = await searchParams;
  if (DEMO_MODE) {
    return (
      <>
        <ActionToast event={query.toast} />
        <DemoWorkspace guideArticles={getGuideArticles()} />
      </>
    );
  }

  const [user, globalWhatsAppEnabled, globalAiEnabled] = await Promise.all([
    currentUser(),
    isGlobalWhatsAppEnabled(),
    isGlobalAiEnabled(),
  ]);

  if (!user) redirect("/no-access");

  if (user.role !== "super_admin" && (user.agency_status !== "approved" || user.agency_is_active === false)) {
    const supabase = await createSupabaseServerClient();
    const { data: agency } = user.agency_id
      ? await supabase.from("agencies").select("name,rejection_reason").eq("id", user.agency_id).maybeSingle()
      : { data: null };
    const suspended = user.agency_status === "suspended";
    const rejected = user.agency_status === "rejected";
    const inactive = user.agency_is_active === false;

    return (
      <AppShell
        allowedViews={[]}
        defaultView="overview"
        user={{ name: user.name, email: user.email, role: user.role }}
        agencyName={agency?.name || user.agency_name}
        navGroups={[
          {
            label: "Workspace",
            items: [{ label: "Account status", href: "/dashboard", icon: "shield" }],
          },
        ]}
        onLogout={logout}
        staticTitle="Account status"
      >
        <ActionToast event={query.toast} />
        <section className="panel" style={{ padding: 28, display: "grid", gap: 10 }}>
          <p className="kicker">WORKSPACE ACCESS</p>
          <h1 style={{ margin: 0 }}>
            {suspended
              ? "Access suspended"
              : rejected
                ? "Application not approved"
                : inactive
                  ? "Workspace inactive"
                  : "Awaiting approval"}
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            {suspended
              ? "Your agency workspace is suspended. Contact NammaBhoomi support for help restoring access."
              : rejected
                ? "Your agency registration was not approved. Contact NammaBhoomi support if you need more information."
                : inactive
                  ? "Your agency workspace has been deactivated. Contact NammaBhoomi support to restore access."
                  : "Your registration and RERA documents are waiting for review. Dashboard access will be available after approval."}
          </p>
          {rejected && agency?.rejection_reason && (
            <p style={{ margin: 0 }}>
              <strong>Reason:</strong> {agency.rejection_reason}
            </p>
          )}
        </section>
      </AppShell>
    );
  }

  const isSuperAdmin = user.role === "super_admin";
  const toolsEnabled = hasAgencyFeature(user, "tools");
  const homeLoansEnabled = hasAgencyFeature(user, "home_loans");
  const guideEnabled = hasAgencyFeature(user, "real_estate_guide");
  const whatsappAccess = getWhatsAppAccessSummary({ user, globalEnabled: globalWhatsAppEnabled });

  const navGroups: NavGroup[] = getDashboardNavGroups({
    user,
    globalWhatsAppEnabled,
    globalAiEnabled,
    onSubpage: false,
  });

  const allowedViews = isSuperAdmin
    ? [
        "overview",
        "agencies",
        "inventory",
        "orders",
        "team",
        "loans",
        "loan-settings",
        "analytics",
        ...(guideEnabled ? ["guide"] : []),
        ...(homeLoansEnabled ? ["home-loans"] : []),
        ...(toolsEnabled ? ["tools", "services"] : []),
      ]
    : [
        "overview",
        "agency-details",
        "inventory",
        "orders",
        "leads",
        "team",
        ...(guideEnabled ? ["guide"] : []),
        ...(homeLoansEnabled ? ["home-loans"] : []),
        ...(toolsEnabled ? ["tools", "services"] : []),
      ];

  return (
    <AppShell
      allowedViews={allowedViews}
      defaultView="overview"
      user={{ name: user.name, email: user.email, role: user.role }}
      agencyName={user.agency_name}
      navGroups={navGroups}
      settingsHref={isSuperAdmin ? "#loan-settings" : "#agency-details"}
      onLogout={logout}
    >
      <ActionToast event={query.toast} />
      <Notice message={query.message} />

      {/* Priority 1 + Priority 2 + Priority 3 Overview */}
      <DashboardSection id="overview">
        {isSuperAdmin ? (
          <PlatformOverview />
        ) : (
          <AgencyOverview user={user} agencyName={user.agency_name} />
        )}
      </DashboardSection>

      {/* Secondary Hash Views — Deferred Client Mount + Independent Server Suspense Streaming */}
      <DashboardSection id="orders" className="dashboard-section" deferMount>
        <Suspense fallback={<SectionSkeleton />}>
          <OrdersSection user={user} />
        </Suspense>
      </DashboardSection>

      <DashboardSection id="inventory" className="dashboard-section" deferMount>
        <Suspense fallback={<SectionSkeleton />}>
          <InventorySection user={user} />
        </Suspense>
      </DashboardSection>

      {!isSuperAdmin && (
        <DashboardSection id="leads" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <LeadsSection user={user} query={query} />
          </Suspense>
        </DashboardSection>
      )}

      {!isSuperAdmin && user.agency_id && (
        <DashboardSection id="agency-details" className="dashboard-section agency-profile-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <AgencyDetailsSection user={user} whatsappAccess={whatsappAccess} />
          </Suspense>
        </DashboardSection>
      )}

      {isSuperAdmin && (
        <DashboardSection id="agencies" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <AgenciesAdminSection openAgencyId={query.openAgency} />
          </Suspense>
        </DashboardSection>
      )}

      {isSuperAdmin && (
        <DashboardSection id="analytics" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <AnalyticsAdminSection />
          </Suspense>
        </DashboardSection>
      )}

      {guideEnabled && (
        <DashboardSection id="guide" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <GuideSection toolsEnabled={toolsEnabled} />
          </Suspense>
        </DashboardSection>
      )}

      {homeLoansEnabled && (
        <DashboardSection id="home-loans" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <HomeLoansSection user={user} />
          </Suspense>
        </DashboardSection>
      )}

      {isSuperAdmin && (
        <DashboardSection id="loans" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <LoansAdminSection />
          </Suspense>
        </DashboardSection>
      )}

      {isSuperAdmin && (
        <DashboardSection id="loan-settings" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <LoanSettingsSection />
          </Suspense>
        </DashboardSection>
      )}

      {toolsEnabled && (
        <DashboardSection id="tools" className="dashboard-section" deferMount>
          <ToolsSection />
        </DashboardSection>
      )}

      {toolsEnabled && (
        <DashboardSection id="services" className="dashboard-section" deferMount>
          <Suspense fallback={<SectionSkeleton />}>
            <ServicesSection user={user} />
          </Suspense>
        </DashboardSection>
      )}

      <DashboardSection id="team" className="dashboard-section" deferMount>
        <Suspense fallback={<SectionSkeleton />}>
          <TeamSection user={user} />
        </Suspense>
      </DashboardSection>
    </AppShell>
  );
}
