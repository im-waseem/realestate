"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { UiIcon } from "@/components/ui-icon";
import { useDashboardView } from "./AppShell";
import type { NavGroup, NavItem } from "./navigation";
import styles from "./AppShell.module.css";

export type { NavItem, NavGroup } from "./navigation";

function resolveBestActiveHref(navGroups: NavGroup[], activePath: string): string | null {
  if (!activePath) return null;
  let bestHref: string | null = null;
  let bestScore = -1;

  for (const group of navGroups) {
    for (const item of group.items) {
      if (item.href.startsWith("#") || item.href.includes("#")) continue;
      if (item.href === activePath) {
        const score = 1000 + item.href.length;
        if (score > bestScore) {
          bestScore = score;
          bestHref = item.href;
        }
        continue;
      }

      if (item.href !== "/dashboard" && activePath.startsWith(`${item.href}/`)) {
        const score = item.href.length;
        if (score > bestScore) {
          bestScore = score;
          bestHref = item.href;
        }
      }

      if (item.matchPrefixes) {
        for (const prefix of item.matchPrefixes) {
          if (activePath === prefix || activePath.startsWith(`${prefix}/`)) {
            const score = prefix.length;
            if (score > bestScore) {
              bestScore = score;
              bestHref = item.href;
            }
          }
        }
      }
    }
  }

  return bestHref;
}

export function Sidebar({
  user,
  agencyName,
  navGroups,
  settingsHref,
  currentPath,
  onLogout,
}: {
  user: {
    name: string;
    email: string;
    role: "super_admin" | "agency_admin" | "agent";
  };
  agencyName?: string;
  navGroups: NavGroup[];
  settingsHref?: string;
  currentPath?: string;
  onLogout: () => Promise<void> | void;
}) {
  const { view, setView, collapsed, toggleCollapsed, mobileOpen, setMobileOpen } = useDashboardView();
  const pathname = usePathname();
  const router = useRouter();
  const prefetchedHrefsRef = useRef<Set<string>>(new Set());
  const prefetchOnIntent = useCallback(
    (href: string) => {
      if (!href || href.startsWith("#") || href.startsWith("/api/") || href.includes("#")) return;
      if (prefetchedHrefsRef.current.has(href)) return;
      prefetchedHrefsRef.current.add(href);
      router.prefetch(href);
    },
    [router],
  );
  const activePath = currentPath || pathname || "";
  const bestActiveHref = useMemo(
    () => resolveBestActiveHref(navGroups, activePath),
    [navGroups, activePath],
  );
  const [toggledGroups, setToggledGroups] = useState<Record<string, boolean>>({});
  const isSuperAdmin = user.role === "super_admin";
  const identityName = isSuperAdmin ? "NammaBhoomi" : agencyName || "Agency Workspace";
  const identitySub = isSuperAdmin ? "Platform Admin" : user.role === "agency_admin" ? "Agency Admin" : "Agent";

  const renderNavItem = (item: NavItem, isNested = false) => {
    const isHash = item.href.startsWith("#");
    const targetId = isHash ? item.href.slice(1) : "";
    const active = isHash
      ? (!activePath || activePath === "/dashboard") && view === targetId
      : bestActiveHref === item.href;
    const linkClass = `${styles.navLink} ${isNested ? styles.navSubLink : ""} ${active ? styles.navLinkActive : ""}`;

    if (isHash) {
      return (
        <a
          key={`${item.label}-${item.href}`}
          href={item.href}
          data-tooltip={item.label}
          title={collapsed ? item.label : undefined}
          aria-current={active ? "page" : undefined}
          className={linkClass}
          onClick={(event) => {
            event.preventDefault();
            setView(targetId);
          }}
        >
          <UiIcon name={item.icon} size={isNested ? 15 : 17} />
          <span className={styles.navText}>{item.label}</span>
          {item.badge ? <span className={styles.navBadge}>{item.badge}</span> : null}
        </a>
      );
    }

    return (
      <Link
        key={`${item.label}-${item.href}`}
        href={item.href}
        prefetch={false}
        data-tooltip={item.label}
        title={collapsed ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        className={linkClass}
        onMouseEnter={() => prefetchOnIntent(item.href)}
        onFocus={() => prefetchOnIntent(item.href)}
        onClick={() => setMobileOpen(false)}
      >
        <UiIcon name={item.icon} size={isNested ? 15 : 17} />
        <span className={styles.navText}>{item.label}</span>
        {item.badge ? <span className={styles.navBadge}>{item.badge}</span> : null}
      </Link>
    );
  };

  return (
    <aside
      className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ""}`}
      aria-label="Dashboard navigation"
    >
      <div className={styles.sidebarHeader}>
        <Link className={styles.brandLink} href="/" title="NammaBhoomi Home" onClick={() => setMobileOpen(false)}>
          <BrandMark size={32} />
          <span className={styles.brandCopy}>
            <span className={styles.brandName}>{identityName}</span>
            <span className={styles.brandSub}>{identitySub}</span>
          </span>
        </Link>

        <button
          type="button"
          className={styles.mobileCloseBtn}
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
        >
          <UiIcon name="close" size={16} />
        </button>
      </div>

      <div className={styles.navScroll}>
        {navGroups.map((group) => {
          if (group.collapsible) {
            const hasActiveChild = group.items.some(
              (item) => bestActiveHref === item.href,
            );
            const isOpen =
              toggledGroups[group.label] ?? (group.defaultOpen || hasActiveChild);

            return (
              <div key={group.label} className={styles.navGroup}>
                <p className={styles.navGroupLabel}>{group.label}</p>
                <div className={styles.navDropdown}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    data-tooltip={group.dropdownLabel || group.label}
                    title={collapsed ? group.dropdownLabel || group.label : undefined}
                    className={`${styles.navDropdownTrigger} ${hasActiveChild ? styles.navDropdownTriggerActive : ""}`}
                    onClick={() => {
                      if (collapsed) {
                        toggleCollapsed();
                        setToggledGroups((prev) => ({ ...prev, [group.label]: true }));
                        return;
                      }
                      setToggledGroups((prev) => ({
                        ...prev,
                        [group.label]: !isOpen,
                      }));
                    }}
                  >
                    <UiIcon name={group.dropdownIcon || "whatsapp"} size={17} />
                    <span className={styles.navText}>
                      {group.dropdownLabel || group.label}
                    </span>
                    <span className={styles.navBadge}>{group.items.length}</span>
                    <UiIcon
                      name="chevronDown"
                      size={15}
                      className={`${styles.navChevron} ${isOpen ? styles.navChevronOpen : ""}`}
                    />
                  </button>
                  <nav
                    aria-label={`${group.dropdownLabel || group.label} pages`}
                    className={`${styles.navDropdownMenu} ${isOpen ? styles.navDropdownMenuOpen : ""}`}
                  >
                    <div className={styles.navDropdownInner}>
                      {group.items.map((item) => renderNavItem(item, true))}
                    </div>
                  </nav>
                </div>
              </div>
            );
          }

          return (
            <div key={group.label} className={styles.navGroup}>
              <p className={styles.navGroupLabel}>{group.label}</p>
              <nav aria-label={group.label} className={styles.navGroup}>
                {group.items.map((item) => renderNavItem(item, false))}
              </nav>
            </div>
          );
        })}
      </div>

      <div className={styles.sidebarFooter}>
        <div className={styles.profileCard}>
          <span className={styles.profileAvatar} aria-hidden="true">
            {user.name.trim().slice(0, 1).toUpperCase() || "U"}
          </span>
          <span className={styles.profileCopy}>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </span>
        </div>

        <div className={styles.footerActions}>
          {settingsHref && (
            settingsHref.startsWith("#") ? (
              <a
                href={settingsHref}
                className={styles.footerBtn}
                data-tooltip="Settings"
                title={collapsed ? "Settings" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  setView(settingsHref.slice(1));
                }}
              >
                <UiIcon name="settings" size={16} />
                <span className={styles.footerBtnText}>Settings</span>
              </a>
            ) : (
              <Link
                href={settingsHref}
                className={styles.footerBtn}
                data-tooltip="Settings"
                title={collapsed ? "Settings" : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <UiIcon name="settings" size={16} />
                <span className={styles.footerBtnText}>Settings</span>
              </Link>
            )
          )}

          <Link
            href="/"
            className={styles.footerBtn}
            data-tooltip="Public site"
            title={collapsed ? "Public site" : undefined}
            onClick={() => setMobileOpen(false)}
          >
            <UiIcon name="externalLink" size={16} />
            <span className={styles.footerBtnText}>Public site</span>
          </Link>

          <button
            type="button"
            className={`${styles.footerBtn} ${styles.desktopCollapseHide}`}
            data-tooltip={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            onClick={toggleCollapsed}
          >
            <UiIcon name={collapsed ? "expand" : "collapse"} size={16} />
            <span className={styles.footerBtnText}>{collapsed ? "Expand" : "Collapse"}</span>
          </button>

          <form action={onLogout}>
            <button
              type="submit"
              className={styles.footerBtn}
              data-tooltip="Sign out"
              title={collapsed ? "Sign out" : undefined}
            >
              <UiIcon name="logout" size={16} />
              <span className={styles.footerBtnText}>Sign out</span>
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
