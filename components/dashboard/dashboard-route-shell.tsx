import Link from "next/link";
import { logout } from "@/app/actions";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { MotionPage } from "@/components/motion";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import type { User } from "@/lib/db";
import { getWhatsAppAccessSummary, type WhatsAppNavigationUser } from "@/lib/whatsapp/navigation";
import { isGlobalWhatsAppEnabled } from "@/lib/whatsapp/onboarding";

export type DashboardRouteShellUser = Pick<User, "name" | "email" | "role"> & WhatsAppNavigationUser;

export function DashboardRouteShellView({
  user,
  children,
  title = "Dashboard",
  globalWhatsAppEnabled = false,
}: {
  user: DashboardRouteShellUser;
  children: React.ReactNode;
  title?: string;
  globalWhatsAppEnabled?: boolean;
}) {
  const admin = user.role === "super_admin";
  const whatsappAccess = getWhatsAppAccessSummary({
    user,
    globalEnabled: globalWhatsAppEnabled,
  });
  const links = admin
    ? [["/dashboard", "Overview"], ["/dashboard#agencies", "Agencies"], ["/dashboard/admin/agencies", "Agency approvals"], ["/dashboard#inventory", "Properties"], ["/dashboard#loans", "Loans"]]
    : [
        ["/dashboard", "Overview"],
        ["/dashboard#inventory", "Properties"],
        ["/dashboard#leads", "Enquiries"],
        ["/dashboard/loans", "Loans"],
        ["/dashboard/home-loans", "Home loans"],
        ["/dashboard#team", "Team"],
      ];

  return (
    <WorkspaceShell theme={admin ? "platform" : "agency"} defaultView="overview" allowedViews={[]}>
      <aside className="dashboard-sidebar">
        <Link className="dashboard-sidebar-brand" href="/dashboard">
          <BrandMark size={40} />
          <span className="dashboard-sidebar-brandtext">NAMMABHOOMI<small>WORKSPACE</small></span>
        </Link>
        <div className="dashboard-sidebar-account">
          <span className="dashboard-sidebar-avatar">{user.name.trim().slice(0, 1).toUpperCase()}</span>
          <span className="dashboard-sidebar-account-copy">
            <strong>{user.name}</strong>
            <small>{admin ? "Super admin" : "Agency workspace"}</small>
          </span>
        </div>
        <p className="dashboard-sidebar-label">WORKSPACE</p>
        <nav aria-label="Dashboard sections" className="dashboard-sidebar-nav">
          {links.map(([href, label]) => (
            <Link key={href} href={href} aria-current={label === title ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        {whatsappAccess.navItems.length > 0 && (
          <>
            <p className="dashboard-sidebar-label">WHATSAPP</p>
            <nav aria-label="WhatsApp sections" className="dashboard-sidebar-nav">
              {whatsappAccess.navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.titles.includes(title) || item.label === title ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </>
        )}
        <div className="dashboard-sidebar-bottom">
          <Link className="dashboard-sidebar-public" href="/">View public website</Link>
          <form action={logout}>
            <button className="dashboard-sidebar-signout" type="submit">Sign out</button>
          </form>
        </div>
      </aside>
      <div className="dashboard-main">
        <header className="workspace-topbar">
          <div><span className="workspace-status-dot" /> {admin ? "Platform control center" : "Agency workspace"}</div>
          <div className="workspace-topbar-actions">
            <ThemeToggle compact />
            <details className="dashboard-user-menu">
              <summary>
                <span className="dashboard-user-avatar">{user.name.trim().slice(0, 1).toUpperCase()}</span>
                <span className="dashboard-user-copy"><strong>{user.name}</strong><small>{user.email}</small></span>
                <span className="dashboard-user-chevron" aria-hidden="true">⌄</span>
              </summary>
              <div className="dashboard-user-menu-panel">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
                <form action={logout}><button className="dashboard-topbar-signout" type="submit">Sign out</button></form>
              </div>
            </details>
          </div>
        </header>
        <MotionPage>{children}</MotionPage>
      </div>
    </WorkspaceShell>
  );
}

export async function DashboardRouteShell({
  user,
  children,
  title = "Dashboard",
  globalWhatsAppEnabled,
}: {
  user: DashboardRouteShellUser;
  children: React.ReactNode;
  title?: string;
  globalWhatsAppEnabled?: boolean;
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
    >
      {children}
    </DashboardRouteShellView>
  );
}
