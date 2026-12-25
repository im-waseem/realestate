import "server-only";
import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { currentUser, requireUser } from "@/lib/auth";
import type { User } from "@/lib/db";
import { DEMO_MODE } from "@/lib/demo/config";
import { hasAgencyFeature } from "@/lib/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export class AiServiceError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AiServiceError";
    this.status = status;
  }
}

async function fetchGlobalAiEnabled(): Promise<boolean> {
  if (DEMO_MODE) return false;
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("platform_settings")
      .select("value")
      .eq("key", "ai_platform_enabled")
      .maybeSingle();
    if (error || !data) return true;
    const enabled = (data.value as Record<string, unknown> | null)?.enabled;
    return enabled !== false;
  } catch {
    return true;
  }
}

const getCachedGlobalAiEnabled = unstable_cache(
  fetchGlobalAiEnabled,
  ["platform-settings:ai-enabled"],
  { revalidate: 30, tags: ["platform-settings"] },
);

export const isGlobalAiEnabled = cache(async function isGlobalAiEnabled(): Promise<boolean> {
  if (DEMO_MODE) return false;
  if (process.env.VITEST) return fetchGlobalAiEnabled();
  return getCachedGlobalAiEnabled();
});

export async function setGlobalAiEnabled(options: {
  user: User;
  enabled: boolean;
}): Promise<boolean> {
  if (options.user.role !== "super_admin") {
    throw new AiServiceError("Only platform administrators can change global AI availability.", 403);
  }
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("platform_settings").upsert({
    key: "ai_platform_enabled",
    value: { enabled: options.enabled },
    updated_by: options.user.id,
  });
  if (error) {
    throw new AiServiceError(`Unable to update global AI setting: ${error.message}`, 500);
  }
  if (!process.env.VITEST) {
    try {
      revalidateTag("platform-settings", "max");
    } catch {
      /* Ignore tag revalidation errors outside request runtime. */
    }
  }
  return options.enabled;
}

export async function requireAiDashboardAccess(): Promise<{
  user: User;
  agencyId: string;
}> {
  const user = await requireUser();
  if (user.role === "super_admin") {
    redirect("/dashboard/admin/ai");
  }
  if (!user.agency_id || user.agency_status !== "approved" || user.agency_is_active === false) {
    notFound();
  }
  if (!hasAgencyFeature(user, "ai_agents")) {
    notFound();
  }
  const globalEnabled = await isGlobalAiEnabled();
  if (!globalEnabled) {
    notFound();
  }
  return { user, agencyId: user.agency_id };
}

export async function requireAuthorizedAiUser(options: {
  requireAgencyAdmin?: boolean;
} = {}): Promise<{
  user: User;
  agencyId: string;
}> {
  if (DEMO_MODE) {
    throw new AiServiceError("AI Agent Studio is disabled in demo mode.", 403);
  }

  const user = await currentUser();
  if (!user) {
    throw new AiServiceError("Authentication is required.", 401);
  }

  if (user.role === "super_admin") {
    throw new AiServiceError("Select an agency workspace to manage agency AI agents.", 403);
  }

  if (!user.agency_id || user.agency_status !== "approved" || user.agency_is_active === false) {
    throw new AiServiceError("An approved, active agency workspace is required.", 403);
  }

  if (!hasAgencyFeature(user, "ai_agents")) {
    throw new AiServiceError("AI Agents feature is not enabled for your agency.", 403);
  }

  const globalEnabled = await isGlobalAiEnabled();
  if (!globalEnabled) {
    throw new AiServiceError("NammaBhoomi AI platform is temporarily paused by platform administration.", 403);
  }

  if (options.requireAgencyAdmin && user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can perform this action.", 403);
  }

  return { user, agencyId: user.agency_id };
}

export async function requireAiSuperAdmin(): Promise<User> {
  if (DEMO_MODE) {
    throw new AiServiceError("AI administration is disabled in demo mode.", 403);
  }
  const user = await currentUser();
  if (!user) {
    throw new AiServiceError("Authentication is required.", 401);
  }
  if (user.role !== "super_admin") {
    throw new AiServiceError("Only platform administrators can manage AI providers and models.", 403);
  }
  return user;
}
