import "server-only";
import { z } from "zod";
import { AiServiceError } from "@/lib/ai/access";
import {
  AGENT_AVATAR_PRESETS,
  AGENT_LANGUAGE_OPTIONS,
  AGENT_PERSONALITY_PRESETS,
  DEFAULT_AGENT_MEMORY_CONFIG,
  type AiAgent,
  type AiAgentMemoryConfig,
  type AiAgentStatus,
  type AiConversationChannel,
} from "@/lib/ai/types";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const VALID_AVATARS = new Set<string>(AGENT_AVATAR_PRESETS.map((a) => a.id));
const VALID_PERSONALITIES = new Set<string>(AGENT_PERSONALITY_PRESETS.map((p) => p.id));
const VALID_LANGUAGES = new Set<string>(AGENT_LANGUAGE_OPTIONS.map((l) => l.code));

export const agentMemoryConfigSchema = z.object({
  agency_memory_enabled: z.boolean().default(true),
  customer_memory_enabled: z.boolean().default(true),
  transcript_retention_enabled: z.boolean().default(false),
  retention_days: z.number().int().min(1).max(365).default(30),
});

export const createAgentSchema = z.object({
  name: z.string().trim().min(2, "Agent name must be at least 2 characters.").max(80),
  avatar: z
    .string()
    .trim()
    .refine((v) => VALID_AVATARS.has(v), "Select a valid agent avatar.")
    .default("compass"),
  personality: z
    .string()
    .trim()
    .refine((v) => VALID_PERSONALITIES.has(v), "Select a valid personality preset.")
    .default("warm_professional"),
  systemInstructions: z.string().trim().max(8000).default(""),
  languagePreferences: z
    .array(z.string().trim().refine((v) => VALID_LANGUAGES.has(v), "Unsupported language code."))
    .min(1, "Select at least one language.")
    .max(6)
    .default(["en"]),
  modelId: z.string().uuid().nullable().optional().default(null),
  channelScope: z
    .array(z.enum(["studio", "whatsapp", "routine"]))
    .min(1, "Select at least one channel.")
    .default(["studio"]),
  memoryConfig: agentMemoryConfigSchema.optional().default(DEFAULT_AGENT_MEMORY_CONFIG),
  temperature: z.number().min(0).max(2).default(0.4),
  maxTokens: z.number().int().min(64).max(16384).default(1024),
  status: z.enum(["draft", "active", "paused"]).default("paused"),
  isDefaultWhatsapp: z.boolean().default(false),
});

export const updateAgentSchema = createAgentSchema.partial().extend({
  status: z.enum(["draft", "active", "paused", "archived"]).optional(),
});

async function assertModelEnabledIfProvided(modelId: string | null | undefined) {
  if (!modelId) return;
  const admin = createSupabaseAdminClient();
  const { data: model, error } = await admin
    .from("ai_models")
    .select("id,provider_id,is_enabled")
    .eq("id", modelId)
    .maybeSingle();

  if (error || !model || !model.is_enabled) {
    throw new AiServiceError("Selected AI model is not enabled or available.", 400);
  }

  const { data: provider } = await admin
    .from("ai_providers")
    .select("id,is_enabled")
    .eq("id", model.provider_id)
    .maybeSingle();

  if (!provider || !provider.is_enabled) {
    throw new AiServiceError("The AI provider for the selected model is disabled.", 400);
  }
}

export async function listAgencyAgents(options: {
  agencyId: string;
  includeArchived?: boolean;
}): Promise<AiAgent[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_agents")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("updated_at", { ascending: false });

  if (!options.includeArchived) {
    query = query.neq("status", "archived");
  }

  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load AI agents: ${error.message}`, 500);
  }
  return (data || []) as AiAgent[];
}

export async function getAgencyAgent(options: {
  agencyId: string;
  agentId: string;
}): Promise<AiAgent> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_agents")
    .select("*")
    .eq("id", options.agentId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (error) {
    throw new AiServiceError(`Unable to load AI agent: ${error.message}`, 500);
  }
  if (!data) {
    throw new AiServiceError("AI agent not found in your agency.", 404);
  }
  return data as AiAgent;
}

export async function createAgencyAgent(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<AiAgent> {
  if (options.user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can create AI agents.", 403);
  }
  const parsed = createAgentSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid AI agent configuration.", 400);
  }
  const input = parsed.data;
  await assertModelEnabledIfProvided(input.modelId);

  const admin = createSupabaseAdminClient();
  if (input.isDefaultWhatsapp) {
    await admin
      .from("ai_agents")
      .update({ is_default_whatsapp: false })
      .eq("agency_id", options.agencyId)
      .eq("is_default_whatsapp", true);
  }

  const { data, error } = await admin
    .from("ai_agents")
    .insert({
      agency_id: options.agencyId,
      name: input.name,
      avatar: input.avatar,
      personality: input.personality,
      system_instructions: input.systemInstructions,
      language_preferences: [...new Set(input.languagePreferences)],
      model_id: input.modelId ?? null,
      channel_scope: [...new Set(input.channelScope)] as AiConversationChannel[],
      memory_config: input.memoryConfig as AiAgentMemoryConfig,
      temperature: input.temperature,
      max_tokens: input.maxTokens,
      status: input.status,
      is_default_whatsapp: input.isDefaultWhatsapp,
      created_by: options.user.id,
      updated_by: options.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new AiServiceError(`Unable to create AI agent: ${error?.message || "unknown"}`, 500);
  }

  return data as AiAgent;
}

export async function updateAgencyAgent(options: {
  user: User;
  agencyId: string;
  agentId: string;
  rawBody: unknown;
}): Promise<AiAgent> {
  if (options.user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can update AI agents.", 403);
  }
  const parsed = updateAgentSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid AI agent update.", 400);
  }
  const input = parsed.data;
  if (Object.keys(input).length === 0) {
    throw new AiServiceError("Provide at least one agent field to update.", 400);
  }

  const existing = await getAgencyAgent({ agencyId: options.agencyId, agentId: options.agentId });
  if (input.modelId !== undefined) {
    await assertModelEnabledIfProvided(input.modelId);
  }

  const admin = createSupabaseAdminClient();
  if (input.isDefaultWhatsapp === true) {
    await admin
      .from("ai_agents")
      .update({ is_default_whatsapp: false })
      .eq("agency_id", options.agencyId)
      .eq("is_default_whatsapp", true)
      .neq("id", existing.id);
  }

  const patch: Partial<AiAgent> = {
    updated_by: options.user.id,
  };
  if (input.name !== undefined) patch.name = input.name;
  if (input.avatar !== undefined) patch.avatar = input.avatar;
  if (input.personality !== undefined) patch.personality = input.personality;
  if (input.systemInstructions !== undefined) patch.system_instructions = input.systemInstructions;
  if (input.languagePreferences !== undefined) {
    patch.language_preferences = [...new Set(input.languagePreferences)];
  }
  if (input.modelId !== undefined) patch.model_id = input.modelId;
  if (input.channelScope !== undefined) {
    patch.channel_scope = [...new Set(input.channelScope)] as AiConversationChannel[];
  }
  if (input.memoryConfig !== undefined) patch.memory_config = input.memoryConfig;
  if (input.temperature !== undefined) patch.temperature = input.temperature;
  if (input.maxTokens !== undefined) patch.max_tokens = input.maxTokens;
  if (input.status !== undefined) {
    patch.status = input.status as AiAgentStatus;
    if (input.status === "archived") {
      patch.is_default_whatsapp = false;
    }
  }
  if (input.isDefaultWhatsapp !== undefined && patch.status !== "archived") {
    patch.is_default_whatsapp = input.isDefaultWhatsapp;
  }

  const { data, error } = await admin
    .from("ai_agents")
    .update(patch)
    .eq("id", existing.id)
    .eq("agency_id", options.agencyId)
    .select("*")
    .single();

  if (error || !data) {
    throw new AiServiceError(`Unable to update AI agent: ${error?.message || "unknown"}`, 500);
  }

  return data as AiAgent;
}
