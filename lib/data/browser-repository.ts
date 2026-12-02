import { DEMO_MODE } from "@/lib/demo/config";
import { createLocalStorageAdapter } from "./local-storage-adapter";
import { DEMO_SESSION_STORAGE_KEY } from "@/lib/demo/config";

export function createBrowserRepository() {
  if (!DEMO_MODE) throw new Error("Browser local storage repositories are enabled only in demo mode.");
  return createLocalStorageAdapter();
}

export function storeDemoSession(expiresAt: number) {
  if (typeof window === "undefined") return false;
  try { window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify({ authenticated: true, expiresAt })); return true; }
  catch { return false; }
}

export function clearDemoSession() {
  if (typeof window === "undefined") return false;
  try { window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY); return true; }
  catch { return false; }
}
