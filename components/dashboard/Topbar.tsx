"use client";

import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { UiIcon } from "@/components/ui-icon";
import { useDashboardView } from "./AppShell";
import styles from "./AppShell.module.css";

export function Topbar({
  title,
  user,
  agencyName,
  settingsHref,
  onLogout,
}: {
  title: string;
  user: {
    name: string;
    email: string;
    role: "super_admin" | "agency_admin" | "agent";
  };
  agencyName?: string;
  settingsHref?: string;
  onLogout: () => Promise<void> | void;
}) {
  const { setMobileOpen, setView } = useDashboardView();
  const isSuperAdmin = user.role === "super_admin";
  const roleLabel = isSuperAdmin
    ? "Super Admin"
    : user.role === "agency_admin"
      ? "Agency Admin"
      : "Agent";

  return (
    <header className={styles.topbar}>
      <div className={styles.topbarLeft}>
        <button
          type="button"
          className={styles.mobileMenuBtn}
          aria-label="Open navigation menu"
          onClick={() => setMobileOpen(true)}
        >
          <UiIcon name="menu" size={18} />
        </button>

        <div className={styles.breadcrumb}>
          <span className={styles.breadcrumbRoot}>
            {isSuperAdmin ? "NammaBhoomi Platform" : agencyName || "Agency Workspace"}
          </span>
          <span className={styles.breadcrumbSep} aria-hidden="true">/</span>
          <span className={styles.breadcrumbCurrent}>{title}</span>
        </div>

        <span className={styles.livePill}>
          <span className={styles.liveDot} aria-hidden="true" />
          {isSuperAdmin ? "Control Center" : "Workspace Live"}
        </span>
      </div>

      <div className={styles.topbarRight}>
        <ThemeToggle compact />

        <details className={styles.userMenu}>
          <summary className={styles.userMenuSummary} aria-label={`Account menu for ${user.name}`}>
            <span className={styles.userMenuAvatar} aria-hidden="true">
              {user.name.trim().slice(0, 1).toUpperCase() || "U"}
            </span>
            <span className={styles.userMenuText}>
              <strong>{user.name}</strong>
              <small>{roleLabel}</small>
            </span>
          </summary>

          <div className={styles.userMenuPanel}>
            <div className={styles.userMenuHeader}>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
              <span className={styles.userMenuRole}>{roleLabel}</span>
            </div>

            {settingsHref && (
              settingsHref.startsWith("#") ? (
                <a
                  href={settingsHref}
                  className={styles.userMenuLink}
                  onClick={(event) => {
                    event.preventDefault();
                    setView(settingsHref.slice(1));
                  }}
                >
                  <UiIcon name="settings" size={15} />
                  <span>Workspace settings</span>
                </a>
              ) : (
                <Link href={settingsHref} className={styles.userMenuLink}>
                  <UiIcon name="settings" size={15} />
                  <span>Workspace settings</span>
                </Link>
              )
            )}

            <Link href="/faq" className={styles.userMenuLink}>
              <UiIcon name="help" size={15} />
              <span>Help Center</span>
            </Link>

            <form action={onLogout}>
              <button type="submit" className={styles.userMenuSignout}>
                <UiIcon name="logout" size={15} />
                <span>Sign out</span>
              </button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}
