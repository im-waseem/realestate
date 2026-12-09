import Link from "next/link";
import { logout } from "@/app/actions";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { MotionPage } from "@/components/motion";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import type { User } from "@/lib/db";

export function DashboardRouteShell({ user, children, title = "Dashboard" }: { user: Pick<User, "name" | "email" | "role">; children: React.ReactNode; title?: string }) {
  const admin = user.role === "super_admin";
  const links = admin
    ? [["/dashboard", "Overview"], ["/dashboard#agencies", "Agencies"], ["/dashboard#inventory", "Properties"], ["/dashboard#loans", "Loans"]]
    : [["/dashboard", "Overview"], ["/dashboard#inventory", "Properties"], ["/dashboard#leads", "Enquiries"], ["/dashboard/loans", "Loans"], ["/dashboard/home-loans", "Home loans"], ["/dashboard#team", "Team"]];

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
