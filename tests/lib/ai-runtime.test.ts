import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAiProviderAdapter, fetchProviderModelCatalog, sanitizeProviderError, validateSafeProviderBaseUrl } from "@/lib/ai/providers/adapter";
import { buildAgentSystemPrompt } from "@/lib/ai/runtime/prompt-builder";
import { runAgentConversationTurn } from "@/lib/ai/runtime/engine";
import { createAgencyAgent } from "@/lib/ai/agents";
import { decryptVersionedSecret, encryptVersionedSecret, type SecretKeyEnvConfig } from "@/lib/crypto/secrets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { User } from "@/lib/db";

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

const mockAdminClient = vi.mocked(createSupabaseAdminClient);

const adminUser: User = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Aditi Admin",
  email: "aditi@agencya.in",
  role: "agency_admin",
  agency_id: "ag-a",
  agency_status: "approved",
  agency_is_active: true,
  features: {
    home_loans: false,
    loans: false,
    tools: false,
    real_estate_guide: false,
    whatsapp: false,
    ai_agents: true,
  },
};

describe("Phase 2 — AI Provider Adapter, Secret Crypto & Native Runtime", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("encrypts and decrypts secrets with AAD binding and fails on cross-tenant AAD mismatch", () => {
    const cfg: SecretKeyEnvConfig = { primaryEnvVar: "AI_TOKEN_ENCRYPTION_KEY" };
    const env = { AI_TOKEN_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" };

    const encrypted = encryptVersionedSecret("sk-live-secret-12345678", cfg, {
      aad: "ai_provider:prov-1",
      env,
    });
    expect(encrypted.ciphertext.startsWith("v1:")).toBe(true);
    expect(
      decryptVersionedSecret(encrypted.ciphertext, cfg, { aad: "ai_provider:prov-1", env }),
    ).toBe("sk-live-secret-12345678");

    expect(() =>
      decryptVersionedSecret(encrypted.ciphertext, cfg, { aad: "ai_provider:prov-2", env }),
    ).toThrow();
  });

  it("blocks private/loopback URLs and redacts API keys in provider errors", () => {
    expect(() => validateSafeProviderBaseUrl("http://api.example.com/v1")).toThrow(/HTTPS/i);
    expect(() => validateSafeProviderBaseUrl("https://169.254.169.254/latest")).toThrow(/Private/i);
    expect(() => validateSafeProviderBaseUrl("https://127.0.0.1/v1")).toThrow(/Private/i);
    expect(validateSafeProviderBaseUrl("https://api.example.com/v1/")).toBe("https://api.example.com/v1");

    expect(sanitizeProviderError("Incorrect key sk-proj-abcdef1234567890", "fallback")).toBe(
      "Incorrect key [redacted-key]",
    );
  });

  it("adapts OpenAI, Anthropic, and Gemini responses uniformly via injected fetch", async () => {
    const openaiAdapter = createAiProviderAdapter({
      providerKey: "openai",
      apiKey: "sk-test-1234567890",
      fetchImpl: vi.fn(async () =>
        new Response(
          JSON.stringify({
            model: "gpt-4o-mini",
            choices: [{ message: { content: "Namaste! How can I help with Bengaluru properties?" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 20, completion_tokens: 12, total_tokens: 32 },
          }),
          { status: 200 },
        ),
      ),
    });
    const res1 = await openaiAdapter.complete({
      modelKey: "gpt-4o-mini",
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Hi" }],
      temperature: 0.4,
      maxTokens: 256,
    });
    expect(res1.content).toContain("Namaste");
    expect(res1.usage.total_tokens).toBe(32);

    const anthropicAdapter = createAiProviderAdapter({
      providerKey: "anthropic",
      apiKey: "sk-ant-1234567890",
      fetchImpl: vi.fn(async () =>
        new Response(
          JSON.stringify({
            model: "claude-3-5-sonnet",
            content: [{ type: "text", text: "We have 3BHK options in Indiranagar." }],
            stop_reason: "end_turn",
            usage: { input_tokens: 18, output_tokens: 9 },
          }),
          { status: 200 },
        ),
      ),
    });
    const res2 = await anthropicAdapter.complete({
      modelKey: "claude-3-5-sonnet",
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Hi" }],
      temperature: 0.4,
      maxTokens: 256,
    });
    expect(res2.usage.total_tokens).toBe(27);

    const geminiAdapter = createAiProviderAdapter({
      providerKey: "gemini",
      apiKey: "AIzaTestKey1234567890",
      fetchImpl: vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Sure, let's schedule a site visit." }] }, finishReason: "STOP" }],
            usageMetadata: { promptTokenCount: 14, candidatesTokenCount: 8, totalTokenCount: 22 },
          }),
          { status: 200 },
        ),
      ),
    });
    const res3 = await geminiAdapter.complete({
      modelKey: "gemini-2.5-flash",
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Hi" }],
      temperature: 0.4,
      maxTokens: 256,
    });
    expect(res3.content).toContain("site visit");
    expect(res3.usage.total_tokens).toBe(22);

    const openRouterFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe("https://openrouter.ai/api/v1/chat/completions");
      expect(init?.headers).toMatchObject({
        Authorization: "Bearer sk-or-v1-test-1234567890",
        "X-Title": "NammaBhoomi",
      });
      return new Response(
        JSON.stringify({
          model: "openai/gpt-4o-mini",
          choices: [{ message: { content: "OpenRouter response ready." }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 6, total_tokens: 16 },
        }),
        { status: 200 },
      );
    });
    const openRouterAdapter = createAiProviderAdapter({
      providerKey: "openrouter",
      apiKey: "sk-or-v1-test-1234567890",
      fetchImpl: openRouterFetch as never,
    });
    const res4 = await openRouterAdapter.complete({
      modelKey: "openai/gpt-4o-mini",
      systemPrompt: "Sys",
      messages: [{ role: "user", content: "Hi" }],
      temperature: 0.4,
      maxTokens: 256,
    });
    expect(res4.content).toContain("OpenRouter response ready.");
    expect(res4.usage.total_tokens).toBe(16);
  });

  it("fetches live model catalogs for OpenRouter, Gemini, and Anthropic with pricing/limit parsing", async () => {
    const orModels = await fetchProviderModelCatalog({
      providerKey: "openrouter",
      apiKey: "sk-or-v1-test-1234567890",
      fetchImpl: vi.fn(async (url) => {
        expect(String(url)).toBe("https://openrouter.ai/api/v1/models");
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "openai/gpt-4o-mini",
                name: "OpenAI: GPT-4o Mini",
                context_length: 128000,
                top_provider: { max_completion_tokens: 16384 },
                pricing: { prompt: "0.00000015", completion: "0.0000006" },
              },
            ],
          }),
          { status: 200 },
        );
      }),
    });
    expect(orModels).toEqual([
      {
        modelKey: "openai/gpt-4o-mini",
        displayName: "OpenAI: GPT-4o Mini",
        contextWindow: 128000,
        maxOutputTokens: 16384,
        inputCostPer1m: 0.15,
        outputCostPer1m: 0.6,
      },
    ]);

    const gemModels = await fetchProviderModelCatalog({
      providerKey: "gemini",
      apiKey: "AIzaTestKey1234567890",
      fetchImpl: vi.fn(async () =>
        new Response(
          JSON.stringify({
            models: [
              {
                name: "models/gemini-2.5-flash",
                displayName: "Gemini 2.5 Flash",
                supportedGenerationMethods: ["generateContent"],
                inputTokenLimit: 1000000,
                outputTokenLimit: 65536,
              },
              {
                name: "models/embedding-001",
                displayName: "Embedding Only",
                supportedGenerationMethods: ["embedContent"],
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    });
    expect(gemModels).toEqual([
      {
        modelKey: "gemini-2.5-flash",
        displayName: "Gemini 2.5 Flash",
        contextWindow: 1000000,
        maxOutputTokens: 65536,
      },
    ]);

    const antModels = await fetchProviderModelCatalog({
      providerKey: "anthropic",
      apiKey: "sk-ant-1234567890",
      fetchImpl: vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [{ id: "claude-sonnet-4-20250514", display_name: "Claude Sonnet 4" }],
          }),
          { status: 200 },
        ),
      ),
    });
    expect(antModels).toEqual([
      { modelKey: "claude-sonnet-4-20250514", displayName: "Claude Sonnet 4" },
    ]);
  });

  it("includes explicit prompt-injection security delimiters in system prompts", () => {
    const prompt = buildAgentSystemPrompt(
      {
        name: "Bhoomi Concierge",
        personality: "warm_professional",
        system_instructions: "Always verify buyer budget before recommending listings.",
        language_preferences: ["en", "kn"],
      },
      {
        agencyName: "Kaveri Estates",
        agencyCity: "Bengaluru",
        channel: "studio",
        agencyKnowledgeContext: "Office hours: 9am-7pm IST",
      },
    );

    expect(prompt).toContain("Kaveri Estates");
    expect(prompt).toContain("SECURITY AND GOVERNANCE BOUNDARIES");
    expect(prompt).toContain("<retrieved_agency_knowledge>");
    expect(prompt).toContain("Kannada");
  });

  it("creates an agent and runs a persistent conversation turn via the decoupled runtime", async () => {
    const tables = new Map<string, Array<Record<string, unknown>>>([
      ["agencies", [{ id: "ag-a", name: "Kaveri Estates", city: "Bengaluru" }]],
      [
        "ai_models",
        [
          {
            id: "33333333-3333-4333-8333-333333333333",
            provider_id: "44444444-4444-4444-8444-444444444444",
            model_key: "gpt-4o-mini",
            display_name: "GPT-4o Mini",
            is_enabled: true,
            max_output_tokens: 4096,
          },
        ],
      ],
      ["ai_providers", [{ id: "44444444-4444-4444-8444-444444444444", is_enabled: true }]],
      ["ai_agents", []],
      ["ai_conversations", []],
      ["ai_messages", []],
      ["ai_skills", []],
      ["ai_agent_skills", []],
      ["ai_tool_executions", []],
      ["ai_audit_events", []],
    ]);

    function makeQuery(tableName: string) {
      const rows = tables.get(tableName) || [];
      const eqFilters: Array<[string, unknown]> = [];
      let pendingInsert: Record<string, unknown> | null = null;
      let pendingUpdate: Record<string, unknown> | null = null;

      const apply = () => rows.filter((r) => eqFilters.every(([k, v]) => r[k] === v));
      const builder = {
        select: () => builder,
        eq: (k: string, v: unknown) => {
          eqFilters.push([k, v]);
          return builder;
        },
        neq: () => builder,
        order: () => builder,
        limit: () => builder,
        insert: (val: Record<string, unknown>) => {
          pendingInsert = {
            id: val.id || `id-${rows.length + 1}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...val,
          };
          rows.push(pendingInsert);
          return builder;
        },
        update: (patch: Record<string, unknown>) => {
          pendingUpdate = patch;
          for (const row of apply()) Object.assign(row, patch);
          return builder;
        },
        maybeSingle: async () => ({
          data: pendingInsert ?? apply()[0] ?? null,
          error: null,
        }),
        single: async () => ({
          data: pendingInsert ?? (pendingUpdate ? apply()[0] : apply()[0]) ?? null,
          error: null,
        }),
        then: (onFulfilled: (v: { data: unknown[]; error: null }) => unknown) =>
          Promise.resolve({ data: apply(), error: null }).then(onFulfilled),
      };
      return builder;
    }

    mockAdminClient.mockReturnValue({
      from: (table: string) => makeQuery(table),
      rpc: async (name: string) => {
        if (name === "realty_ai_enabled") return { data: true, error: null };
        return { data: null, error: new Error(`Unknown RPC ${name}`) };
      },
    } as never);

    const agent = await createAgencyAgent({
      user: adminUser,
      agencyId: "ag-a",
      rawBody: {
        name: "Indiranagar Advisor",
        avatar: "compass",
        personality: "warm_professional",
        systemInstructions: "Qualify budget and bedrooms politely.",
        languagePreferences: ["en", "kn"],
        modelId: "33333333-3333-4333-8333-333333333333",
        status: "active",
      },
    });

    expect(agent.agency_id).toBe("ag-a");
    expect(agent.name).toBe("Indiranagar Advisor");

    const turn = await runAgentConversationTurn({
      agencyId: "ag-a",
      agentId: agent.id,
      userMessage: "Looking for 3BHK in Indiranagar",
      channel: "studio",
      actorUser: adminUser,
      adapterOverride: {
        providerKey: "openai",
        complete: async () => ({
          content: "Could you share your preferred budget range for Indiranagar?",
          modelKey: "gpt-4o-mini",
          usage: { prompt_tokens: 45, completion_tokens: 14, total_tokens: 59 },
          latencyMs: 12,
          finishReason: "stop",
        }),
      },
    });

    expect(turn.replyText).toContain("budget range");
    expect(turn.usage.total_tokens).toBe(59);
    expect(tables.get("ai_messages")?.length).toBe(2);
  });
});
