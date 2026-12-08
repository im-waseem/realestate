"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { UiIcon } from "@/components/ui-icon";

import styles from "./workspace.module.css";

type ViewState = { view: string; setView: (view: string) => void; collapsed: boolean; toggleCollapsed: () => void };
const View = createContext<ViewState>({ view: "overview", setView: () => {}, collapsed: false, toggleCollapsed: () => {} });
const sections = new Set(["overview", "agencies", "agency-details", "inventory", "leads", "orders", "home-loans", "loans", "loan-settings", "analytics", "tools", "services", "guide", "team"]);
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

export function WorkspaceShell({ children, allowedViews, theme = "agency", defaultView = "overview" }: { children: ReactNode; allowedViews: string[]; theme?: "platform" | "agency"; defaultView?: string }) {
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
      // Ignore storage errors in restricted browser contexts.
    }
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  };
  useEffect(() => {
    if (window.location.hash) document.getElementById(view)?.focus({ preventScroll: true });
  }, [view]);
  return (
    <View.Provider value={{ view, setView, collapsed, toggleCollapsed }}>
      <div className={`dashboard-shell workspace-redesign ${styles.shell} ${theme === "platform" ? styles.platform : styles.agency} ${collapsed ? styles.collapsed : ""}`}>
        {children}
      </div>
    </View.Provider>
  );
}

export function WorkspaceSection({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  const { view } = useContext(View);
  return <section id={id} hidden={view !== id} tabIndex={-1} className={`workspace-view ${className}`} aria-label={id.replaceAll("-", " ")}>{children}</section>;
}

export function WorkspaceNavLink({ href, title, children }: { href: string; title?: string; children: ReactNode }) {
  const { view, setView } = useContext(View);
  const active = href === `#${view}`;
  return <a href={href} title={title} aria-current={active ? "page" : undefined} onClick={() => setView(href.slice(1))}>{children}</a>;
}

export function SidebarCollapseButton() {
  const { collapsed, toggleCollapsed } = useContext(View);
  return (
    <button
      type="button"
      className="dashboard-sidebar-collapse"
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
