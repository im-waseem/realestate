import { logout } from "@/app/actions";
import { AppShell } from "@/components/dashboard/AppShell";
import { getDashboardNavGroups } from "@/components/dashboard/navigation";
import type { User } from "@/lib/db";
import type { WhatsAppNavigationUser } from "@/lib/whatsapp/navigation";
import { isGlobalWhatsAppEnabled } from "@/lib/whatsapp/onboarding";

export type DashboardRouteShellUser = Pick<User, "name" | "email" | "role"> &
  Partial<Pick<User, "agency_name">> &
  WhatsAppNavigationUser;

export function DashboardRouteShellView({
  user,
  children,
  title = "Dashboard",
  globalWhatsAppEnabled = false,
  currentPath,
  agencyName,
}: {
  user: DashboardRouteShellUser;
  children: React.ReactNode;
  title?: string;
  globalWhatsAppEnabled?: boolean;
  currentPath?: string;
  agencyName?: string;
}) {
  const isSuperAdmin = user.role === "super_admin";
  const navGroups = getDashboardNavGroups({
    user,
    globalWhatsAppEnabled,
    onSubpage: true,
  });

  return (
    <AppShell
      allowedViews={[]}
      defaultView="overview"
      user={{ name: user.name, email: user.email, role: user.role }}
      agencyName={isSuperAdmin ? undefined : agencyName || user.agency_name}
      navGroups={navGroups}
      settingsHref={
        isSuperAdmin
          ? "/dashboard/admin/loan-settings"
          : user.role === "agency_admin"
            ? "/dashboard#agency-details"
            : undefined
      }
      currentPath={currentPath}
      onLogout={logout}
      staticTitle={title}
    >
      {children}
    </AppShell>
  );
}

export async function DashboardRouteShell({
  user,
  children,
  title = "Dashboard",
  globalWhatsAppEnabled,
  currentPath,
  agencyName,
}: {
  user: DashboardRouteShellUser;
  children: React.ReactNode;
  title?: string;
  globalWhatsAppEnabled?: boolean;
  currentPath?: string;
  agencyName?: string;
}) {
  const globalEnabled =
    typeof globalWhatsAppEnabled === "boolean"
      ? globalWhatsAppEnabled
      : await isGlobalWhatsAppEnabled();

  return (
    <DashboardRouteShellView
      user={user}
      title={title}
      globalWhatsAppEnabled={globalEnabled}
      currentPath={currentPath}
      agencyName={agencyName}
    >
      {children}
    </DashboardRouteShellView>
  );
}
