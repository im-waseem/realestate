import { DEMO_MODE } from "@/lib/demo/config";
import { createLocalStorageAdapter } from "./local-storage-adapter";
import { DEMO_AUTH_ACTIVITY_STORAGE_KEY, DEMO_SESSION_STORAGE_KEY } from "@/lib/demo/config";
import type { DemoRole } from "@/lib/demo-auth";

export function createBrowserRepository() {
  if (!DEMO_MODE) throw new Error("Browser local storage repositories are enabled only in demo mode.");
  return createLocalStorageAdapter();
}

export function storeDemoSession(expiresAt: number, role: DemoRole = "agency_admin") {
  if (typeof window === "undefined") return false;
  try { window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify({ authenticated: true, expiresAt, role })); return true; }
  catch { return false; }
}

export function clearDemoSession() {
  if (typeof window === "undefined") return false;
  try { window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY); return true; }
  catch { return false; }
}

export function isDemoSessionValid() {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return false;
    const session = JSON.parse(raw) as { authenticated?: unknown; expiresAt?: unknown };
    return session.authenticated === true
      && typeof session.expiresAt === "number"
      && session.expiresAt > Date.now();
  } catch {
    return false;
  }
}

export function getDemoSessionRole(): DemoRole {
  if (typeof window === "undefined") return "agency_admin";
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return "agency_admin";
    const session = JSON.parse(raw) as { role?: unknown; expiresAt?: unknown };
    return session.expiresAt && typeof session.expiresAt === "number" && session.expiresAt > Date.now() && session.role === "super_admin"
      ? "super_admin"
      : "agency_admin";
  } catch { return "agency_admin"; }
}

type DemoAuthActivity = {
  version: 1;
  requests: Array<{ agency: string; owner: string; email: string; phone: string; city: string; reraNumber: string; message: string; createdAt: string }>;
  passwordResets: Array<{ email: string; createdAt: string }>;
};

function loadDemoAuthActivity(): DemoAuthActivity {
  if (typeof window === "undefined") throw new Error("Demo auth storage is available in the browser only.");
  const raw = window.localStorage.getItem(DEMO_AUTH_ACTIVITY_STORAGE_KEY);
  if (!raw) return { version: 1, requests: [], passwordResets: [] };
  const stored = JSON.parse(raw) as Partial<DemoAuthActivity>;
  return stored.version === 1
    ? { version: 1, requests: stored.requests || [], passwordResets: stored.passwordResets || [] }
    : { version: 1, requests: [], passwordResets: [] };
}

export function storeDemoAccessRequest(request: Omit<DemoAuthActivity["requests"][number], "createdAt">) {
  if (typeof window === "undefined") return false;
  try {
    const data = loadDemoAuthActivity();
    data.requests.unshift({ ...request, createdAt: new Date().toISOString() });
    window.localStorage.setItem(DEMO_AUTH_ACTIVITY_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch { return false; }
}

export function storeDemoPasswordResetRequest(email: string) {
  if (typeof window === "undefined") return false;
  try {
    const data = loadDemoAuthActivity();
    data.passwordResets.unshift({ email, createdAt: new Date().toISOString() });
    window.localStorage.setItem(DEMO_AUTH_ACTIVITY_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch { return false; }
}
