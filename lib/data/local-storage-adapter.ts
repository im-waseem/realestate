import { createDemoSeed } from "@/lib/demo/seed";
import type { DemoEnquiry, DemoLoan, DemoOrder, DemoProperty, DemoServiceProvider, DemoTeamMember, DemoWorkspaceData } from "@/lib/demo/types";
import type { CrudRepository, DemoBrowserRepository } from "./contracts";
import { DEMO_AUTH_ACTIVITY_STORAGE_KEY } from "@/lib/demo/config";

export const DEMO_WORKSPACE_STORAGE_KEY = "namma_boomi_demo_v2_workspace";

function load(): DemoWorkspaceData {
  if (typeof window === "undefined") throw new Error("The demo data store is available in the browser only.");
  try {
    const raw = window.localStorage.getItem(DEMO_WORKSPACE_STORAGE_KEY);
    if (raw) {
      const stored = JSON.parse(raw) as DemoWorkspaceData;
      if (stored.version === 1 && stored.expiresAt > Date.now()) {
        const defaults = createDemoSeed();
        const upgraded: DemoWorkspaceData = {
          ...defaults,
          ...stored,
          orders: stored.orders || defaults.orders,
          loans: stored.loans || defaults.loans,
          serviceProviders: stored.serviceProviders || defaults.serviceProviders,
        };
        window.localStorage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(upgraded));
        return upgraded;
      }
    }
  } catch {
    // Invalid JSON or blocked storage restores a clean sample workspace.
  }
  const seeded = createDemoSeed();
  try { window.localStorage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(seeded)); }
  catch { /* The seed can still be previewed if the browser denies writes. */ }
  return seeded;
}

function save(data: DemoWorkspaceData) {
  if (typeof window === "undefined") throw new Error("The demo data store is available in the browser only.");
  try { window.localStorage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(data)); }
  catch { throw new Error("Browser storage is full or unavailable. Remove a photo or reset demo data."); }
}

export function clearDemoWorkspaceStorage() {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
    window.localStorage.removeItem(DEMO_AUTH_ACTIVITY_STORAGE_KEY);
    return true;
  }
  catch { return false; }
}

function collection<T extends { id: string }>(
  key: "properties" | "team" | "enquiries" | "orders" | "loans" | "serviceProviders",
): CrudRepository<T> {
  return {
    async list() { return [...load()[key]] as unknown as T[]; },
    async create(value) {
      const data = load();
      const record = { ...value, id: value.id || crypto.randomUUID() } as T;
      save({ ...data, [key]: [record, ...data[key]] });
      return record;
    },
    async update(id, value) {
      const data = load();
      const rows = data[key] as unknown as T[];
      const existing = rows.find((row) => row.id === id);
      if (!existing) return undefined;
      const record = { ...existing, ...value, id } as T;
      save({ ...data, [key]: rows.map((row) => row.id === id ? record : row) });
      return record;
    },
    async delete(id) {
      const data = load();
      save({ ...data, [key]: (data[key] as unknown as T[]).filter((row) => row.id !== id) });
    },
  };
}

export function createLocalStorageAdapter(): DemoBrowserRepository {
  return {
    async loadWorkspace() { return load(); },
    async saveWorkspace(value) { save(value); },
    properties: collection<DemoProperty>("properties"),
    agencyProfile: {
      async get() { return load().agency; },
      async update(value) {
        const data = load();
        const agency = { ...data.agency, ...value, id: data.agency.id };
        save({ ...data, agency });
        return agency;
      },
    },
    teamMembers: collection<DemoTeamMember>("team"),
    enquiries: collection<DemoEnquiry>("enquiries"),
    orders: collection<DemoOrder>("orders"),
    loans: collection<DemoLoan>("loans"),
    serviceProviders: collection<DemoServiceProvider>("serviceProviders"),
  };
}
