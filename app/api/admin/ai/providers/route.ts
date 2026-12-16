import { z } from "zod";
import {
  AiServiceError,
  isGlobalAiEnabled,
  requireAiSuperAdmin,
  setGlobalAiEnabled,
} from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import {
  discoverModelsForSavedProvider,
  listApprovedAiModels,
  listSafeAiProviders,
  upsertAiModelConfig,
  upsertAiProviderConfig,
} from "@/lib/ai/providers/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_global"),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("upsert_provider"),
    providerKey: z.enum(["openai", "anthropic", "gemini", "openrouter", "openai_compatible"]),
    displayName: z.string(),
    baseUrl: z.string().optional().default(""),
    apiKey: z.string().optional().default(""),
    isEnabled: z.boolean(),
  }),
  z.object({
    action: z.literal("fetch_provider_models"),
    providerId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("upsert_model"),
    id: z.string().uuid().optional(),
    providerId: z.string().uuid(),
    modelKey: z.string(),
    displayName: z.string(),
    contextWindow: z.number().optional(),
    maxOutputTokens: z.number().optional(),
    inputCostPer1m: z.number().optional(),
    outputCostPer1m: z.number().optional(),
    creditsPer1kTokens: z.number().optional(),
    isEnabled: z.boolean(),
    isDefault: z.boolean().optional().default(false),
  }),
]);

export async function GET() {
  try {
    await requireAiSuperAdmin();
    const [globalEnabled, providers, models] = await Promise.all([
      isGlobalAiEnabled(),
      listSafeAiProviders({ includeDisabled: true }),
      listApprovedAiModels({ includeDisabled: true }),
    ]);
    return Response.json(
      { globalEnabled, providers, models },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI platform configuration.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const user = await requireAiSuperAdmin();
    const rawBody = await parseAiJsonBody(request);
    const parsed = adminActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid AI admin payload.", 400);
    }

    if (parsed.data.action === "toggle_global") {
      const globalEnabled = await setGlobalAiEnabled({
        user,
        enabled: parsed.data.enabled,
      });
      return Response.json({ globalEnabled }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    if (parsed.data.action === "upsert_provider") {
      const provider = await upsertAiProviderConfig({ user, rawBody: parsed.data });
      return Response.json({ provider }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    if (parsed.data.action === "fetch_provider_models") {
      const discoveredModels = await discoverModelsForSavedProvider({
        user,
        providerId: parsed.data.providerId,
      });
      return Response.json(
        { discoveredModels },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    const model = await upsertAiModelConfig({ user, rawBody: parsed.data });
    return Response.json({ model }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to update AI platform configuration.");
  }
}
