import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AiServiceError } from "@/lib/ai/access";
import {
  fetchProviderModelCatalog,
  validateSafeProviderBaseUrl,
  type AiFetchLike,
  type DiscoveredProviderModel,
} from "@/lib/ai/providers/adapter";
import type {
  AiModel,
  AiModelWithProvider,
  AiProvider,
  AiProviderKey,
  AiProviderSafe,
} from "@/lib/ai/types";
import {
  decryptVersionedSecret,
  encryptVersionedSecret,
  type SecretKeyEnvConfig,
} from "@/lib/crypto/secrets";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const SAFE_AI_PROVIDER_COLUMNS = [
  "id",
  "provider_key",
  "display_name",
  "base_url",
  "key_version",
  "is_enabled",
  "config",
  "created_by",
  "updated_by",
  "created_at",
  "updated_at",
].join(",");

const AI_SECRET_KEY_CONFIG: SecretKeyEnvConfig = {
  primaryEnvVar: "AI_TOKEN_ENCRYPTION_KEY",
  rotatedJsonEnvVar: "AI_TOKEN_ENCRYPTION_KEYS_JSON",
  activeVersionEnvVar: "AI_TOKEN_ENCRYPTION_ACTIVE_VERSION",
  fallbackPrimaryEnvVar: "WHATSAPP_TOKEN_ENCRYPTION_KEY",
  missingKeyMessage: "Configure AI_TOKEN_ENCRYPTION_KEY (or WHATSAPP_TOKEN_ENCRYPTION_KEY) to encrypt AI provider keys.",
};

export function sanitizeAiProvider(row: Record<string, unknown>): AiProviderSafe {
  return {
    id: String(row.id),
    provider_key: String(row.provider_key) as AiProviderKey,
    display_name: String(row.display_name || ""),
    base_url: String(row.base_url || ""),
    key_version: String(row.key_version || "v1"),
    is_enabled: Boolean(row.is_enabled),
    config:
      row.config && typeof row.config === "object" && !Array.isArray(row.config)
        ? (row.config as Record<string, unknown>)
        : {},
    created_by: row.created_by ? String(row.created_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || ""),
  };
}

export const upsertAiProviderSchema = z.object({
  providerKey: z.enum(["openai", "anthropic", "gemini", "openrouter", "openai_compatible"]),
  displayName: z.string().trim().min(2).max(100),
  baseUrl: z.string().trim().max(500).optional().default(""),
  apiKey: z.string().trim().max(500).optional().default(""),
  isEnabled: z.boolean().default(false),
});

export const upsertAiModelSchema = z.object({
  id: z.string().uuid().optional(),
  providerId: z.string().uuid(),
  modelKey: z.string().trim().min(1).max(120),
  displayName: z.string().trim().min(1).max(120),
  contextWindow: z.number().int().min(1024).max(4_000_000).default(128000),
  maxOutputTokens: z.number().int().min(64).max(128_000).default(4096),
  inputCostPer1m: z.number().min(0).max(1000).default(0),
  outputCostPer1m: z.number().min(0).max(1000).default(0),
  creditsPer1kTokens: z.number().min(0).max(1000).default(1),
  isEnabled: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export async function listSafeAiProviders(options: {
  includeDisabled?: boolean;
} = {}): Promise<AiProviderSafe[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_providers")
    .select(SAFE_AI_PROVIDER_COLUMNS)
    .order("display_name");
  if (!options.includeDisabled) {
    query = query.eq("is_enabled", true);
  }
  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load AI providers: ${error.message}`, 500);
  }
  return ((data || []) as unknown as Record<string, unknown>[]).map(sanitizeAiProvider);
}

export async function listApprovedAiModels(options: {
  includeDisabled?: boolean;
} = {}): Promise<AiModelWithProvider[]> {
  const admin = createSupabaseAdminClient();
  const [modelsRes, providersRes] = await Promise.all([
    (() => {
      let q = admin.from("ai_models").select("*").order("is_default", { ascending: false }).order("display_name");
      if (!options.includeDisabled) q = q.eq("is_enabled", true);
      return q;
    })(),
    listSafeAiProviders({ includeDisabled: options.includeDisabled }),
  ]);

  if (modelsRes.error) {
    throw new AiServiceError(`Unable to load AI models: ${modelsRes.error.message}`, 500);
  }

  const providerById = new Map(providersRes.map((p) => [p.id, p]));
  const models = (modelsRes.data || []) as AiModel[];

  return models
    .map((model) => {
      const provider = providerById.get(model.provider_id) ?? null;
      return {
        ...model,
        provider: provider
          ? {
              id: provider.id,
              provider_key: provider.provider_key,
              display_name: provider.display_name,
              is_enabled: provider.is_enabled,
            }
          : null,
      };
    })
    .filter((item) => options.includeDisabled || (item.is_enabled && item.provider?.is_enabled));
}

export async function upsertAiProviderConfig(options: {
  user: User;
  rawBody: unknown;
}): Promise<AiProviderSafe> {
  if (options.user.role !== "super_admin") {
    throw new AiServiceError("Only platform administrators can configure AI providers.", 403);
  }
  const parsed = upsertAiProviderSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid AI provider configuration.", 400);
  }
  const input = parsed.data;
  const safeBaseUrl = input.baseUrl ? validateSafeProviderBaseUrl(input.baseUrl) : "";
  if (input.providerKey === "openai_compatible" && !safeBaseUrl) {
    throw new AiServiceError("Custom OpenAI-compatible providers require an HTTPS base URL.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("ai_providers")
    .select("id,encrypted_api_key,key_version")
    .eq("provider_key", input.providerKey)
    .maybeSingle();

  const providerId = existing?.id || randomUUID();
  let encryptedApiKey = existing?.encrypted_api_key || "";
  let keyVersion = existing?.key_version || "v1";

  if (input.apiKey) {
    const encrypted = encryptVersionedSecret(input.apiKey, AI_SECRET_KEY_CONFIG, {
      aad: `ai_provider:${providerId}`,
      emptyErrorMessage: "AI provider API key cannot be empty.",
    });
    encryptedApiKey = encrypted.ciphertext;
    keyVersion = encrypted.keyVersion;
  }

  if (input.isEnabled && !encryptedApiKey) {
    throw new AiServiceError("Provide an API key before enabling this AI provider.", 400);
  }

  const payload = {
    id: providerId,
    provider_key: input.providerKey,
    display_name: input.displayName,
    base_url: safeBaseUrl,
    encrypted_api_key: encryptedApiKey,
    key_version: keyVersion,
    is_enabled: input.isEnabled,
    updated_by: options.user.id,
    ...(existing ? {} : { created_by: options.user.id }),
  };

  const { data, error } = await admin
    .from("ai_providers")
    .upsert(payload, { onConflict: "provider_key" })
    .select(SAFE_AI_PROVIDER_COLUMNS)
    .single();

  if (error || !data) {
    throw new AiServiceError(`Unable to save AI provider: ${error?.message || "unknown"}`, 500);
  }
  return sanitizeAiProvider(data as unknown as Record<string, unknown>);
}

export async function upsertAiModelConfig(options: {
  user: User;
  rawBody: unknown;
}): Promise<AiModel> {
  if (options.user.role !== "super_admin") {
    throw new AiServiceError("Only platform administrators can configure AI models.", 403);
  }
  const parsed = upsertAiModelSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid AI model configuration.", 400);
  }
  const input = parsed.data;
  const admin = createSupabaseAdminClient();

  if (input.isDefault) {
    await admin.from("ai_models").update({ is_default: false }).eq("is_default", true);
  }

  const payload = {
    ...(input.id ? { id: input.id } : {}),
    provider_id: input.providerId,
    model_key: input.modelKey,
    display_name: input.displayName,
    context_window: input.contextWindow,
    max_output_tokens: input.maxOutputTokens,
    input_cost_per_1m: input.inputCostPer1m,
    output_cost_per_1m: input.outputCostPer1m,
    credits_per_1k_tokens: input.creditsPer1kTokens,
    is_enabled: input.isEnabled,
    is_default: input.isDefault,
  };

  const { data, error } = await admin
    .from("ai_models")
    .upsert(payload, { onConflict: "provider_id,model_key" })
    .select("*")
    .single();

  if (error || !data) {
    throw new AiServiceError(`Unable to save AI model: ${error?.message || "unknown"}`, 500);
  }
  return data as AiModel;
}

/**
 * Server-only helper to resolve an approved model and decrypt its provider API key.
 * Never returns credentials to any client response.
 */
export async function resolveApprovedModelAndKey(modelId: string | null): Promise<{
  model: AiModel;
  provider: AiProviderSafe;
  apiKey: string;
}> {
  const admin = createSupabaseAdminClient();
  let modelRow: AiModel | null = null;

  if (modelId) {
    const { data, error } = await admin
      .from("ai_models")
      .select("*")
      .eq("id", modelId)
      .eq("is_enabled", true)
      .maybeSingle();
    if (error) {
      throw new AiServiceError(`Unable to load AI model: ${error.message}`, 500);
    }
    modelRow = (data as AiModel | null) ?? null;
  }

  if (!modelRow) {
    const { data: defaultRow } = await admin
      .from("ai_models")
      .select("*")
      .eq("is_enabled", true)
      .eq("is_default", true)
      .maybeSingle();
    modelRow = (defaultRow as AiModel | null) ?? null;
  }

  if (!modelRow) {
    throw new AiServiceError(
      "No approved AI model is assigned or enabled. Ask your platform administrator to configure an AI model.",
      503,
    );
  }

  const { data: providerRow, error: providerError } = await admin
    .from("ai_providers")
    .select("*")
    .eq("id", modelRow.provider_id)
    .eq("is_enabled", true)
    .maybeSingle();

  if (providerError || !providerRow) {
    throw new AiServiceError("The AI provider for this model is not enabled.", 503);
  }

  const provider = providerRow as AiProvider;
  if (!provider.encrypted_api_key) {
    throw new AiServiceError(`API credentials for ${provider.display_name} are not configured.`, 503);
  }

  const apiKey = decryptVersionedSecret(provider.encrypted_api_key, AI_SECRET_KEY_CONFIG, {
    aad: `ai_provider:${provider.id}`,
  });

  return {
    model: modelRow,
    provider: sanitizeAiProvider(providerRow as unknown as Record<string, unknown>),
    apiKey,
  };
}

/**
 * Super-admin helper to fetch available models directly from a saved provider's API
 * using server-decrypted credentials (without exposing the API key to the browser).
 */
export async function discoverModelsForSavedProvider(options: {
  user: User;
  providerId: string;
  fetchImpl?: AiFetchLike;
}): Promise<DiscoveredProviderModel[]> {
  if (options.user.role !== "super_admin") {
    throw new AiServiceError("Only platform administrators can inspect provider model catalogs.", 403);
  }

  const admin = createSupabaseAdminClient();
  const { data: providerRow, error } = await admin
    .from("ai_providers")
    .select("*")
    .eq("id", options.providerId)
    .maybeSingle();

  if (error || !providerRow) {
    throw new AiServiceError("Selected AI provider was not found.", 404);
  }

  const provider = providerRow as AiProvider;
  if (!provider.encrypted_api_key) {
    throw new AiServiceError(
      `Save an API key for ${provider.display_name} before fetching its models.`,
      400,
    );
  }

  const apiKey = decryptVersionedSecret(provider.encrypted_api_key, AI_SECRET_KEY_CONFIG, {
    aad: `ai_provider:${provider.id}`,
  });

  return fetchProviderModelCatalog({
    providerKey: provider.provider_key,
    baseUrl: provider.base_url,
    apiKey,
    fetchImpl: options.fetchImpl,
  });
}
