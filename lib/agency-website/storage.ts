import "server-only";
import { normalizeWebsiteConfig } from "@/lib/agency-website/templates";
import type { AgencyWebsiteConfig } from "@/lib/agency-website/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const WEBSITE_CONFIG_MEMORY_TITLE = "__nammabhoomi_website_config__";

export interface AgencyMetaInput {
  name?: string;
  description?: string;
  city?: string;
  state?: string;
}

export async function loadAgencyWebsiteConfig(
  agencyId: string,
  agencyMeta: AgencyMetaInput,
  legacyFeatures?: Record<string, unknown> | null,
): Promise<AgencyWebsiteConfig> {
  try {
    const admin = createSupabaseAdminClient();
    const { data: row } = await admin
      .from("ai_agency_memory")
      .select("content")
      .eq("agency_id", agencyId)
      .eq("title", WEBSITE_CONFIG_MEMORY_TITLE)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (row && typeof row.content === "string" && row.content.trim()) {
      const parsed = JSON.parse(row.content) as unknown;
      return normalizeWebsiteConfig(parsed, agencyMeta);
    }
  } catch {
    // Fallback cleanly to legacy feature config or defaults
  }

  return normalizeWebsiteConfig(legacyFeatures?.website_config, agencyMeta);
}

export async function saveAgencyWebsiteConfig(options: {
  agencyId: string;
  agencyMeta: AgencyMetaInput;
  config: Partial<AgencyWebsiteConfig>;
  logoUrl?: string;
  actorId?: string | null;
}): Promise<AgencyWebsiteConfig> {
  const admin = createSupabaseAdminClient();
  const normalizedConfig = normalizeWebsiteConfig(options.config, options.agencyMeta);
  const serialized = JSON.stringify(normalizedConfig);
  const now = new Date().toISOString();

  const { data: existing } = await admin
    .from("ai_agency_memory")
    .select("id")
    .eq("agency_id", options.agencyId)
    .eq("title", WEBSITE_CONFIG_MEMORY_TITLE)
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await admin
      .from("ai_agency_memory")
      .update({
        content: serialized,
        is_active: false,
        tags: ["website_config"],
        updated_at: now,
      })
      .eq("id", existing.id)
      .eq("agency_id", options.agencyId);
    if (error) {
      throw new Error(`Unable to update website configuration: ${error.message}`);
    }
  } else {
    const { error } = await admin.from("ai_agency_memory").insert({
      agency_id: options.agencyId,
      memory_type: "agency_info",
      title: WEBSITE_CONFIG_MEMORY_TITLE,
      content: serialized,
      tags: ["website_config"],
      confidence: 1,
      is_active: false,
      created_by: options.actorId ?? null,
      updated_at: now,
    });
    if (error) {
      throw new Error(`Unable to store website configuration: ${error.message}`);
    }
  }

  if (typeof options.logoUrl === "string") {
    const { error: logoError } = await admin
      .from("agencies")
      .update({ logo_url: options.logoUrl || "" })
      .eq("id", options.agencyId);
    if (logoError) {
      throw new Error(`Unable to update agency logo: ${logoError.message}`);
    }
  }

  return normalizedConfig;
}
