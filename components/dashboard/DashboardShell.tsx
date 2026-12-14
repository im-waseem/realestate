"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { UiIcon } from "@/components/ui-icon";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import styles from "./DashboardShell.module.css";

type ViewState = { view: string; setView: (view: string) => void; collapsed: boolean; toggleCollapsed: () => void };
const View = createContext<ViewState>({ view: "overview", setView: () => {}, collapsed: false, toggleCollapsed: () => {} });
const sections = new Set(["overview", "agencies", "agency-details", "inventory", "leads", "orders", "home-loans", "loans", "loan-settings", "analytics", "tools", "services", "guide", "team", "platform-overview", "pending-approvals"]);
const COLLAPSE_KEY = "nammabhoomi-sidebar-collapsed";
const COLLAPSE_EVENT = "nammabhoomi-sidebar-collapse";

function readView(fallback = "overview") {
  const hash = window.location.hash.slice(1);
  return sections.has(hash) ? hash : fallback;
}

function subscribeToHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function readCollapsed() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribeCollapsed(callback: () => void) {
  window.addEventListener(COLLAPSE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

interface DashboardShellProps {
  children: ReactNode;
  allowedViews: string[];
  theme?: "platform" | "agency";
  defaultView?: string;
  user: {
    name: string;
    email: string;
    role: string;
  };
  agencyName?: string;
  navigation: Array<{
    label: string;
    href: string;
    icon: string;
    count?: number;
  }>;
  onLogout: () => void;
}

export function DashboardShell({
  children,
  allowedViews,
  theme = "agency",
  defaultView = "overview",
  user,
  agencyName,
  navigation,
  onLogout,
}: DashboardShellProps) {
  const hashView = useSyncExternalStore(subscribeToHash, () => readView(defaultView), () => defaultView);
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const view = allowedViews.includes(hashView) ? hashView : defaultView;
  const setView = (nextView: string) => {
    if (window.location.hash.slice(1) !== nextView) window.location.hash = nextView;
  };
  const toggleCollapsed = () => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "0" : "1");
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  };
  useEffect(() => {
    if (window.location.hash) document.getElementById(view)?.focus({ preventScroll: true });
  }, [view]);

  const isSuperAdmin = user.role === "super_admin";

  return (
    <View.Provider value={{ view, setView, collapsed, toggleCollapsed }}>
      <div className={`${styles.shell} ${theme === "platform" ? styles.platform : styles.agency} ${collapsed ? styles.collapsed : ""}`}>
        <aside className={styles.sidebar} aria-label="Main navigation">
          <Link className={styles.sidebarBrand} href="/" title="NammaBhoomi">
            <BrandMark size={36} />
            <span className={styles.sidebarBrandText}>
              {isSuperAdmin ? "NAMMABHOOMI" : agencyName || "AGENCY"}
              <small>WORKSPACE</small>
            </span>
          </Link>

          <div className={styles.sidebarAccount}>
            <span className={styles.sidebarAvatar}>{user.name.slice(0, 1).toUpperCase()}</span>
            <span className={styles.sidebarAccountCopy}>
              <strong>{user.name}</strong>
              <small>{isSuperAdmin ? "Super admin" : agencyName || "Agency workspace"}</small>
            </span>
          </div>

          <p className={styles.sidebarLabel}>WORKSPACE</p>
          <nav aria-label="Dashboard sections" className={styles.sidebarNav}>
            {navigation.map((item) => (
              item.href.startsWith("/") ? (
                <Link
                  key={`${item.label}-${item.href}`}
                  href={item.href}
                  title={item.label}
                  prefetch={item.href.startsWith("/api/") ? false : undefined}
                  className={`${styles.navLink} ${view === item.href.replace(/^\/dashboard#?/, "") ? styles.active : ""}`}
                >
                  <SidebarIcon name={item.icon} />
                  <span>{item.label}</span>
                  {item.count ? <small>{item.count}</small> : null}
                </Link>
              ) : (
                <WorkspaceNavLink
                  key={`${item.label}-${item.href}`}
                  href={item.href}
                  title={item.label}
                  isActive={view === item.href.replace("#", "")}
                >
                  <SidebarIcon name={item.icon} />
                  <span>{item.label}</span>
                  {item.count ? <small>{item.count}</small> : null}
                </WorkspaceNavLink>
              )
            ))}
          </nav>

          <div className={styles.sidebarBottom}>
            {!isSuperAdmin && (
              <Link className={styles.sidebarAdd} href="/dashboard/properties/new" title="Add property">
                <span>+</span>
                <span>Add property</span>
              </Link>
            )}
            <Link className={styles.sidebarPublic} href="/faq" title="Help Center">
              <UiIcon name="help" size={16} />
              <span>Help Center</span>
            </Link>
            <Link className={styles.sidebarPublic} href="/" title="View public website">
              <UiIcon name="home" size={16} />
              <span>View public website</span>
            </Link>
            <SidebarCollapseButton />
            <button className={styles.sidebarSignout} onClick={onLogout} title="Sign out">
              <SidebarIcon name="logout" />
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        <div className={styles.main}>
          <header className={styles.topbar}>
            <div className={styles.topbarLeft}>
              <span className={styles.statusDot} aria-hidden="true" />
              {isSuperAdmin ? "Platform control center" : "Agency workspace"}
            </div>
            <div className={styles.topbarActions}>
              <ThemeToggle compact />
              <details className={styles.userMenu}>
                <summary aria-label={`Account menu for ${user.name}`}>
                  <span className={styles.userAvatar}>{user.name.trim().slice(0, 1).toUpperCase()}</span>
                  <span className={styles.userCopy}>
                    <strong>{user.name}</strong>
                    <small>{isSuperAdmin ? "Administrator" : agencyName || "Agency workspace"}</small>
                  </span>
                  <span className={styles.userChevron} aria-hidden="true">⌄</span>
                </summary>
                <div className={styles.userMenuPanel}>
                  <strong>{user.name}</strong>
                  <small>{user.email}</small>
                  <button className={styles.topbarSignout} onClick={onLogout}>Sign out</button>
                </div>
              </details>
            </div>
          </header>
          <main className={`${styles.workspace} ${theme === "platform" ? styles.platformDashboard : styles.agencyDashboard}`}>
            {children}
          </main>
        </div>
      </div>
    </View.Provider>
  );
}

function SidebarIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></>,
    agencies: <><path d="M3 21h18" /><path d="M5 21V7l7-4 7 4v14" /><path d="M9 21v-5h6v5M9 9h.01M15 9h.01" /></>,
    properties: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-7h6v7" /></>,
    leads: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 8v6m3-3h-6" /></>,
    loans: <><path d="M3 10h18" /><path d="M5 10v10h14V10M4 20h16" /><path d="M7 6h10M9 3h6" /><path d="M9 14h6" /></>,
    tools: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h2m4 0h2M8 15h2m4 0h2" /><path d="M10 19v-2h4v2" /></>,
    team: <><path d="M16 21v-2a4 4 0 0 0-3-3.87" /><path d="M8 21v-2a4 4 0 0 1 4-4h1" /><circle cx="9" cy="7" r="4" /><path d="M18 8a4 4 0 0 1 0 8" /></>,
    services: <><path d="m14.7 6.3 3 3" /><path d="M4 20 14.7 9.3" /><path d="M12.2 5.8a5 5 0 0 0 6 6L21 14.6 17.6 18l-2.8-2.8a5 5 0 0 0-6-6L6 6.4l3.4-3.4z" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1-.1 1.9z" transform="translate(-1 -1)" /></>,
    logout: <><path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    customers: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
    orders: <><path d="M16 3l4 4-4 4" /><path d="M20 7H4" /><path d="M8 21l-4-4 4-4" /><path d="M4 17h16" /></>,
    check: <><path d="M20 6 9 17l-5-5" /></>,
    home: <><path d="M3 9 9 3 15 9v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12" /></>,
    guide: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
  };

  return (
    <svg aria-hidden="true" className={styles.sidebarIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

export function WorkspaceSection({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  const { view } = useContext(View);
  return <section id={id} hidden={view !== id} tabIndex={-1} className={`${styles.workspaceView} ${className}`} aria-label={id.replaceAll("-", " ")}>{children}</section>;
}

function WorkspaceNavLink({ href, title, children, isActive }: { href: string; title?: string; children: ReactNode; isActive: boolean }) {
  const { setView } = useContext(View);
  return (
    <a
      href={href}
      title={title}
      aria-current={isActive ? "page" : undefined}
      onClick={(e) => {
        e.preventDefault();
        setView(href.slice(1));
      }}
      className={`${styles.navLink} ${isActive ? styles.active : ""}`}
    >
      {children}
    </a>
  );
}

function SidebarCollapseButton() {
  const { collapsed, toggleCollapsed } = useContext(View);
  return (
    <button
      type="button"
      className={styles.sidebarCollapse}
      onClick={toggleCollapsed}
      aria-expanded={!collapsed}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
    >
      <UiIcon name={collapsed ? "expand" : "collapse"} size={16} />
      <span>{collapsed ? "Expand" : "Collapse"}</span>
    </button>
  );
}