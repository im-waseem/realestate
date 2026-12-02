import { DEMO_CREDENTIALS } from "@/lib/demo/config";

export type DemoRole = "agency_admin" | "super_admin";

export function getDemoRole(email: string, password: string): DemoRole | undefined {
  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail === DEMO_CREDENTIALS.agencyAdmin.email && password === DEMO_CREDENTIALS.agencyAdmin.password) return "agency_admin";
  if (normalizedEmail === DEMO_CREDENTIALS.superAdmin.email && password === DEMO_CREDENTIALS.superAdmin.password) return "super_admin";
  return undefined;
}

export function isDemoCredentials(email: string, password: string) {
  return getDemoRole(email, password) !== undefined;
}
