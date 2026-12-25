"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import styles from "./AppShell.module.css";
import { SectionSkeleton } from "./shared/Skeleton";
import { Sidebar, type NavGroup } from "./Sidebar";
import { Topbar } from "./Topbar";

export type DashboardViewContextValue = {
  view: string;
  setView: (view: string) => void;
  visitedViews: Set<string>;
  collapsed: boolean;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
};

const VALID_SECTIONS = new Set([
  "overview",
  "agencies",
  "agency-details",
  "inventory",
  "leads",
  "orders",
  "analytics",
  "tools",
  "services",
  "guide",
  "team",
]);

const SECTION_TITLES: Record<string, string> = {
  overview: "Overview",
  agencies: "Agencies",
  "agency-details": "Agency Settings",
  inventory: "Properties",
  leads: "Enquiries",
  orders: "Deals & Commission",
  analytics: "Analytics & Support",
  tools: "Finance Tools",
  services: "Service Providers",
  guide: "Real Estate Guide",
  team: "Team",
};

const ViewContext = createContext<DashboardViewContextValue>({
  view: "overview",
  setView: () => {},
  visitedViews: new Set(["overview"]),
  collapsed: false,
  toggleCollapsed: () => {},
  mobileOpen: false,
  setMobileOpen: () => {},
});

const COLLAPSE_KEY = "nammabhoomi-sidebar-collapsed";
const COLLAPSE_EVENT = "nammabhoomi-sidebar-collapse";

function readView(fallback: string) {
  if (typeof window === "undefined") return fallback;
  const hash = window.location.hash.slice(1);
  return VALID_SECTIONS.has(hash) ? hash : fallback;
}

function subscribeHash(callback: () => void) {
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

export function useDashboardView() {
  return useContext(ViewContext);
}

export interface AppShellProps {
  children: ReactNode;
  allowedViews: string[];
  defaultView?: string;
  loadedView?: string;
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
  staticTitle?: string;
}

export function AppShell({
  children,
  allowedViews,
  defaultView = "overview",
  loadedView,
  user,
  agencyName,
  navGroups,
  settingsHref,
  currentPath,
  onLogout,
  staticTitle,
}: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const hashView = useSyncExternalStore(
    subscribeHash,
    () => readView(defaultView),
    () => defaultView,
  );
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [visitedViews, setVisitedViews] = useState<Set<string>>(() => new Set([defaultView]));

  const view = allowedViews.length
    ? allowedViews.includes(hashView)
      ? hashView
      : defaultView
    : defaultView;

  const isWaitingForSection = Boolean(
    loadedView && allowedViews.length > 0 && view !== loadedView,
  );

  const navigateToSectionQuery = useCallback(
    (nextView: string, mode: "push" | "replace" = "replace") => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      params.delete("toast");
      if (nextView === "overview") {
        params.delete("view");
      } else {
        params.set("view", nextView);
      }
      const qs = params.toString();
      const target = `${pathname || "/dashboard"}${qs ? `?${qs}` : ""}#${nextView}`;
      if (mode === "push") {
        router.push(target, { scroll: false });
      } else {
        router.replace(target, { scroll: false });
      }
    },
    [pathname, router],
  );

  const markVisited = useCallback((nextView: string) => {
    setVisitedViews((prev) => {
      if (prev.has(nextView)) return prev;
      const next = new Set(prev);
      next.add(nextView);
      return next;
    });
  }, []);

  const setView = useCallback((nextView: string) => {
    setMobileOpen(false);
    markVisited(nextView);
    if (typeof window !== "undefined") {
      if (window.location.hash.slice(1) !== nextView) {
        window.location.hash = nextView;
      }
      if (loadedView && nextView !== loadedView) {
        navigateToSectionQuery(nextView, "replace");
      }
    }
  }, [loadedView, markVisited, navigateToSectionQuery]);

  useEffect(() => {
    if (isWaitingForSection) {
      navigateToSectionQuery(view, "replace");
    }
  }, [isWaitingForSection, navigateToSectionQuery, view]);

  useEffect(() => {
    const onHash = () => {
      const next = readView(defaultView);
      markVisited(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [defaultView, markVisited]);

  const toggleCollapsed = useCallback(() => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "0" : "1");
    } catch {
      // Ignore storage errors in restricted browser contexts.
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const contextValue = useMemo(
    () => ({
      view,
      setView,
      visitedViews,
      collapsed,
      toggleCollapsed,
      mobileOpen,
      setMobileOpen,
    }),
    [view, setView, visitedViews, collapsed, toggleCollapsed, mobileOpen],
  );

  const activeTitle = staticTitle || SECTION_TITLES[view] || "Overview";

  return (
    <ViewContext.Provider value={contextValue}>
      <div className={`${styles.nbDashboardTheme} ${collapsed ? styles.collapsed : ""}`}>
        <div className={styles.ambientLayer} aria-hidden="true">
          <div className={styles.ambientOrb} />
          <div className={styles.ambientGrid} />
        </div>

        {mobileOpen && (
          <div
            className={styles.mobileBackdrop}
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <Sidebar
          user={user}
          agencyName={agencyName}
          navGroups={navGroups}
          settingsHref={settingsHref}
          currentPath={currentPath}
          onLogout={onLogout}
        />

        <div className={styles.mainColumn}>
          <Topbar
            title={activeTitle}
            user={user}
            agencyName={agencyName}
            settingsHref={settingsHref}
            onLogout={onLogout}
          />
          <main className={styles.contentArea}>
            {isWaitingForSection ? <SectionSkeleton /> : children}
          </main>
        </div>
      </div>
    </ViewContext.Provider>
  );
}

export function DashboardSection({
  id,
  children,
  className = "",
  deferMount = false,
}: {
  id: string;
  children: ReactNode;
  className?: string;
  deferMount?: boolean;
}) {
  const { view, visitedViews } = useContext(ViewContext);
  const active = view === id;
  const shouldRender = !deferMount || active || visitedViews.has(id);

  return (
    <section
      id={id}
      hidden={!active}
      tabIndex={-1}
      className={`${styles.sectionView} ${className}`.trim()}
      aria-label={id.replaceAll("-", " ")}
    >
      {shouldRender ? children : null}
    </section>
  );
}
