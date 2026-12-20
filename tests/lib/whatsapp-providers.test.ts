import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeQueuedWhatsAppAiReplyJob } from "@/lib/ai/whatsapp-bridge";
import { decryptWhatsAppToken, encryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import { disconnectWhatsAppConnection } from "@/lib/whatsapp/onboarding";
import { listWhatsAppProvidersCatalog } from "@/lib/whatsapp/providers/catalog";
import { connectWhatsAppProviderAccount } from "@/lib/whatsapp/providers/connections";
import { interaktProviderAdapter } from "@/lib/whatsapp/providers/interakt";
import { aisensyProviderAdapter } from "@/lib/whatsapp/providers/aisensy";
import { gallaboxProviderAdapter } from "@/lib/whatsapp/providers/gallabox";
import { gupshupProviderAdapter } from "@/lib/whatsapp/providers/gupshup";
import { assertSafeProviderHttpsUrl } from "@/lib/whatsapp/providers/helpers";
import { msg91ProviderAdapter } from "@/lib/whatsapp/providers/msg91";
import { watiProviderAdapter } from "@/lib/whatsapp/providers/wati";
import {
  decryptConnectionProviderCredentials,
  getWhatsAppProviderAdapter,
} from "@/lib/whatsapp/providers/registry";
import { WhatsAppProviderError } from "@/lib/whatsapp/providers/types";
import { ingestProviderWebhookCandidates } from "@/lib/whatsapp/webhooks";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { WhatsAppConnection, WhatsAppContact } from "@/lib/whatsapp/types";
import type { User } from "@/lib/db";

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

const mockCreateAdmin = vi.mocked(createSupabaseAdminClient);

const TEST_ENV = {
  ...process.env,
  WHATSAPP_TOKEN_ENCRYPTION_KEY:
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
};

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
    whatsapp: true,
    ai_agents: true,
  },
};

describe("Easy WhatsApp Provider Connections (Phase 1 — Unified Adapter + Interakt)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY = TEST_ENV.WHATSAPP_TOKEN_ENCRYPTION_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes accurate capability metadata for all 7 providers and rejects unknown providers", () => {
    const catalog = listWhatsAppProvidersCatalog();
    expect(catalog.map((c) => c.id)).toEqual([
      "meta_cloud",
      "interakt",
      "wati",
      "aisensy",
      "gupshup",
      "msg91",
      "gallabox",
    ]);

    const interakt = catalog.find((p) => p.id === "interakt");
    const wati = catalog.find((p) => p.id === "wati");
    const aisensy = catalog.find((p) => p.id === "aisensy");
    const gupshup = catalog.find((p) => p.id === "gupshup");

    expect(interakt?.supportTier).toBe("supported");
    expect(interakt?.capabilities.textMessaging).toBe(true);
    expect(interakt?.capabilities.templateSync).toBe(false);
    expect(interakt?.capabilities.webhookSignatureVerification).toBe(true);

    expect(wati?.supportTier).toBe("supported");
    expect(wati?.capabilities.templateSync).toBe(true);

    expect(aisensy?.supportTier).toBe("supported");
    expect(aisensy?.capabilities.textMessaging).toBe(false);

    expect(gupshup?.capabilities.templateSync).toBe(true);

    for (const id of ["meta_cloud", "interakt", "wati", "aisensy", "gupshup", "msg91", "gallabox"] as const) {
      expect(getWhatsAppProviderAdapter(id).id).toBe(id);
    }
    expect(() => getWhatsAppProviderAdapter("unknown_bsp" as never)).toThrow(WhatsAppProviderError);
  });

  it("encrypts/decrypts provider API keys & webhook secrets bound to tenant AAD", () => {
    const encKey = encryptWhatsAppToken("interakt_live_secret_12345678", { aad: "ag-a:conn-1" });
    const encWh = encryptWhatsAppToken("wh_secret_987654321", { aad: "ag-a:conn-1" });

    const creds = decryptConnectionProviderCredentials({
      id: "conn-1",
      agency_id: "ag-a",
      provider: "interakt",
      encrypted_access_token: encKey.ciphertext,
      encrypted_webhook_secret: encWh.ciphertext,
      provider_account_id: "kaveri-desk",
      provider_config: {},
    });

    expect(creds.apiKey).toBe("interakt_live_secret_12345678");
    expect(creds.webhookSecret).toBe("wh_secret_987654321");

    // Cross-tenant AAD tamper fails cryptographic tag check
    expect(() =>
      decryptWhatsAppToken(encKey.ciphertext, { aad: "ag-b:conn-1" }),
    ).toThrow();
  });

  it("tests Interakt credentials cleanly and rejects invalid keys with redacted errors", async () => {
    const unauthorizedFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ result: false, message: "Invalid Basic secret_abc123456 token" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });

    await expect(
      interaktProviderAdapter.testConnection({
        credentials: { apiKey: "bad_secret_123456" },
        fetchImpl: unauthorizedFetch,
      }),
    ).rejects.toThrow(/Invalid Interakt Secret API Key/);

    const validFetch: typeof fetch = async (input, init) => {
      expect(String(input)).toContain("https://api.interakt.ai/v1/public/apis/users/");
      expect((init?.headers as Record<string, string>).Authorization).toBe("Basic valid_key_987654321");
      return new Response(JSON.stringify({ result: true, data: { customers: [] } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const okResult = await interaktProviderAdapter.testConnection({
      credentials: { apiKey: "valid_key_987654321", providerAccountId: "kaveri" },
      fetchImpl: validFetch,
    });
    expect(okResult.ok).toBe(true);
  });

  it("verifies Interakt HMAC-SHA256 webhook signatures, normalizes inbound + opt-out + DLR statuses, and deduplicates replays", async () => {
    const secret = "interakt_webhook_secret_key";
    const inboundPayload = {
      version: "1.0",
      timestamp: "2026-12-16T12:00:00Z",
      type: "message_received",
      data: {
        customer: {
          channel_phone_number: "919845011223",
          traits: { name: "Ramesh Iyer", whatsapp_opted_in: true },
        },
        message: {
          id: "intk-msg-001",
          message_content_type: "Text",
          message: "Looking for 3BHK near Whitefield",
          received_at_utc: "2026-12-16T12:00:00Z",
        },
      },
    };
    const rawBody = Buffer.from(JSON.stringify(inboundPayload), "utf8");
    const sig = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;

    expect(
      interaktProviderAdapter.verifyWebhookSignature({ rawBody, signatureHeader: sig, webhookSecret: secret }),
    ).toBe(true);
    expect(
      interaktProviderAdapter.verifyWebhookSignature({
        rawBody,
        signatureHeader: "sha256=" + "0".repeat(64),
        webhookSecret: secret,
      }),
    ).toBe(false);

    const inboundCandidates = interaktProviderAdapter.parseWebhookPayload({ payload: inboundPayload });
    expect(inboundCandidates).toHaveLength(1);
    expect(inboundCandidates[0]?.eventType).toBe("inbound_message");
    expect(inboundCandidates[0]?.ephemeralInboundText).toBe("Looking for 3BHK near Whitefield");
    const minimized = inboundCandidates[0]!.buildEventPayload([]);
    expect(minimized.sender_raw).toBe("919845011223");
    expect(minimized.opt_out_detected).toBe(false);
    // Raw message text must NEVER be persisted inside content_metadata
    expect(JSON.stringify(minimized.content_metadata)).not.toContain("Whitefield");

    // Opt-out via STOP keyword and via Interakt whatsapp_opted_in: false trait
    const optOutPayload = {
      type: "message_received",
      data: {
        customer: { channel_phone_number: "+919845011223", traits: { whatsapp_opted_in: false } },
        message: { id: "intk-msg-002", message_content_type: "Text", message: "STOP" },
      },
    };
    const optOutCandidate = interaktProviderAdapter.parseWebhookPayload({ payload: optOutPayload })[0]!;
    expect(optOutCandidate.buildEventPayload([]).opt_out_detected).toBe(true);

    // Delivery receipt normalization
    const deliveredPayload = {
      type: "message_api_delivered",
      data: {
        customer: { channel_phone_number: "+919845011223" },
        message: { id: "intk-out-55", delivered_at_utc: "2026-12-16T12:05:00Z" },
      },
    };
    const deliveredCandidate = interaktProviderAdapter.parseWebhookPayload({ payload: deliveredPayload })[0]!;
    expect(deliveredCandidate.eventType).toBe("message_status");
    expect(deliveredCandidate.buildEventPayload([]).status).toBe("delivered");

    // Deduplication test through ingestProviderWebhookCandidates
    const seenDedup = new Set<string>();
    const enqueuedJobs: unknown[] = [];
    mockCreateAdmin.mockReturnValue({
      rpc: async () => ({ data: true, error: null }),
      from: (table: string) => {
        if (table === "whatsapp_webhook_events") {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                maybeSingle: async () => ({
                  data: seenDedup.has(val) ? { id: "evt-existing" } : null,
                  error: null,
                }),
              }),
            }),
            insert: (row: { dedup_key: string }) => {
              seenDedup.add(row.dedup_key);
              return {
                select: () => ({
                  single: async () => ({ data: { id: `evt-${seenDedup.size}` }, error: null }),
                }),
              };
            },
          };
        }
        if (table === "whatsapp_job_queue") {
          return {
            insert: async (job: unknown) => {
              enqueuedJobs.push(job);
              return { error: null };
            },
          };
        }
        if (table === "whatsapp_automation_rules") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as never);

    const firstIngest = await ingestProviderWebhookCandidates({
      connection: {
        id: "conn-intk-1",
        agency_id: "ag-a",
        waba_id: "interakt:kaveri",
        phone_number_id: "interakt:919845011223",
        connection_status: "connected",
      },
      candidates: inboundCandidates,
    });
    expect(firstIngest.enqueued).toBe(1);
    expect(enqueuedJobs).toHaveLength(1);

    const replayIngest = await ingestProviderWebhookCandidates({
      connection: {
        id: "conn-intk-1",
        agency_id: "ag-a",
        waba_id: "interakt:kaveri",
        phone_number_id: "interakt:919845011223",
        connection_status: "connected",
      },
      candidates: inboundCandidates,
    });
    expect(replayIngest.duplicates).toBe(1);
    expect(replayIngest.enqueued).toBe(0);
  });

  it("blocks cross-agency duplicate phone ownership when connecting an Interakt account", async () => {
    const auditInserts: Array<{ event_type: string }> = [];
    mockCreateAdmin.mockReturnValue({
      rpc: async () => ({ data: true, error: null }),
      from: (table: string) => {
        if (table === "whatsapp_connections") {
          return {
            select: () => ({
              neq: () => ({
                or: async () => ({
                  data: [
                    {
                      id: "conn-other",
                      agency_id: "ag-other",
                      provider: "meta_cloud",
                      phone_number_id: "998877",
                      display_phone_number: "+919845011223",
                      connection_status: "connected",
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "whatsapp_audit_logs") {
          return {
            insert: async (row: { event_type: string }) => {
              auditInserts.push(row);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as never);

    const okFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ result: true }), { status: 200 });

    await expect(
      connectWhatsAppProviderAccount({
        user: adminUser,
        agencyId: "ag-a",
        rawBody: {
          provider: "interakt",
          displayPhoneNumber: "+91 98450 11223",
          apiKey: "valid_key_12345678",
          webhookSecret: "wh_secret_12345678",
        },
        fetchImpl: okFetch,
      }),
    ).rejects.toThrow(/already connected to another NammaBhoomi agency/);

    expect(auditInserts[0]?.event_type).toBe("whatsapp.duplicate_ownership_blocked");
  });

  it("sends queued AI WhatsApp replies via Interakt without requiring Meta Developer env vars", async () => {
    const connId = "conn-interakt-1";
    const encApi = encryptWhatsAppToken("interakt_secret_abc12345", { aad: `ag-a:${connId}` });

    const connRow: WhatsAppConnection = {
      id: connId,
      agency_id: "ag-a",
      provider: "interakt",
      is_primary: true,
      meta_business_id: "",
      waba_id: "interakt:kaveri",
      phone_number_id: "interakt:919845011223",
      display_phone_number: "+919845011223",
      verified_name: "Kaveri Realty",
      encrypted_access_token: encApi.ciphertext,
      token_key_version: "v1",
      token_expires_at: null,
      connection_status: "connected",
      phone_number_status: "connected",
      quality_rating: "green",
      messaging_limit_tier: "Interakt Public API",
      webhook_subscribed: true,
      last_sync_at: null,
      last_error: "",
      connected_by: null,
      disconnected_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      disconnected_at: null,
    };

    const contactRow: WhatsAppContact = {
      id: "contact-1",
      agency_id: "ag-a",
      phone_number: "+919900112233",
      name: "Meera Nair",
      source: "inbound_whatsapp",
      tags: [],
      customer_type: "buyer",
      preferred_locations: [],
      budget_min: null,
      budget_max: null,
      property_preferences: {},
      opted_out: false,
      opted_out_at: null,
      linked_lead_id: null,
      assigned_to: null,
      handoff_status: "none",
      handoff_requested_at: null,
      handoff_resolved_at: null,
      last_inbound_at: new Date().toISOString(),
      ai_paused: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const msgInserts: Array<{ content_metadata: Record<string, unknown>; meta_message_id: string }> = [];

    mockCreateAdmin.mockReturnValue({
      rpc: async () => ({ data: true, error: null }),
      from: (table: string) => {
        if (table === "whatsapp_connections") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: connRow, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "whatsapp_contacts") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: contactRow, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "whatsapp_messages") {
          return {
            insert: async (row: { content_metadata: Record<string, unknown>; meta_message_id: string }) => {
              msgInserts.push(row);
              return { error: null };
            },
          };
        }
        if (table === "whatsapp_audit_logs") {
          return {
            insert: async () => ({ error: null }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as never);

    const sentPayloads: Array<{ url: string; body: Record<string, unknown> }> = [];
    const interaktFetch: typeof fetch = async (url, init) => {
      sentPayloads.push({
        url: String(url),
        body: JSON.parse(String(init?.body || "{}")) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ result: true, id: "intk-sent-888" }), { status: 201 });
    };

    // Intentionally clear Meta env vars to prove Interakt works without Meta Developer setup
    const prevMetaAppId = process.env.META_APP_ID;
    delete process.env.META_APP_ID;
    try {
      const outcome = await executeQueuedWhatsAppAiReplyJob(
        {
          id: "job-1",
          agency_id: "ag-a",
          connection_id: connId,
          payload: {
            contactId: contactRow.id,
            conversationId: "conv-1",
            agentId: "agent-1",
            messageKind: "text",
            replyText: "Hello Meera! We have 3BHK villas available in Whitefield.",
          },
        },
        { fetchImpl: interaktFetch },
      );

      expect(outcome.sent).toBe(true);
      expect(outcome.metaMessageId).toBe("intk-sent-888");
      expect(sentPayloads[0]?.url).toBe("https://api.interakt.ai/v1/public/message/");
      expect(sentPayloads[0]?.body.type).toBe("Text");
      expect(sentPayloads[0]?.body.fullPhoneNumber).toBe("+919900112233");
      expect(msgInserts[0]?.content_metadata.provider).toBe("interakt");
    } finally {
      if (prevMetaAppId !== undefined) process.env.META_APP_ID = prevMetaAppId;
    }
  });

  it("clears both API token and webhook secret cleanly when disconnecting a BSP connection", async () => {
    const updatedPayloads: Array<Record<string, unknown>> = [];
    const connId = "22222222-2222-4222-8222-222222222222";
    mockCreateAdmin.mockReturnValue({
      rpc: async () => ({ data: true, error: null }),
      from: (table: string) => {
        if (table === "whatsapp_connections") {
          return {
            select: (cols: string) => {
              if (cols.includes("encrypted_access_token")) {
                return {
                  eq: () => ({
                    eq: () => ({
                      maybeSingle: async () => ({
                        data: {
                          id: connId,
                          agency_id: "ag-a",
                          provider: "interakt",
                          waba_id: "interakt:kaveri",
                          phone_number_id: "interakt:919845011223",
                          encrypted_access_token: "enc",
                          connection_status: "connected",
                        },
                        error: null,
                      }),
                    }),
                  }),
                };
              }
              return {
                eq: () => ({
                  neq: () => ({
                    order: async () => ({ data: [], error: null }),
                  }),
                  order: () => ({
                    order: async () => ({ data: [], error: null }),
                  }),
                }),
              };
            },
            update: (patch: Record<string, unknown>) => {
              updatedPayloads.push(patch);
              return {
                eq: () => ({
                  eq: async () => ({ error: null }),
                }),
              };
            },
          };
        }
        if (table === "whatsapp_campaigns" || table === "whatsapp_job_queue") {
          return {
            update: () => ({
              eq: () => ({
                eq: () => ({
                  eq: async () => ({ error: null }),
                  in: async () => ({ error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "whatsapp_audit_logs") {
          return {
            insert: async () => ({ error: null }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as never);

    const res = await disconnectWhatsAppConnection({
      user: adminUser,
      agencyId: "ag-a",
      rawBody: { connectionId: connId },
    });

    expect(res.disconnectedId).toBe(connId);
    expect(updatedPayloads[0]?.encrypted_access_token).toBe("");
    expect(updatedPayloads[0]?.encrypted_webhook_secret).toBe("");
    expect(updatedPayloads[0]?.connection_status).toBe("disconnected");
  });

  it("blocks private/localhost provider base URLs against SSRF", () => {
    expect(() => assertSafeProviderHttpsUrl("http://live-mt-server.wati.io/123", "wati")).toThrow(
      WhatsAppProviderError,
    );
    expect(() => assertSafeProviderHttpsUrl("https://localhost:8080/api", "wati")).toThrow(
      WhatsAppProviderError,
    );
    expect(() => assertSafeProviderHttpsUrl("https://169.254.169.254/latest", "wati")).toThrow(
      WhatsAppProviderError,
    );
    expect(assertSafeProviderHttpsUrl("https://live-mt-server.wati.io/12345/", "wati")).toBe(
      "https://live-mt-server.wati.io/12345",
    );
  });

  it("supports WATI testConnection, template sync, session/template messaging, and v2 webhooks", async () => {
    const baseConn: WhatsAppConnection = {
      id: "conn-wati-1",
      agency_id: "ag-a",
      provider: "wati",
      is_primary: true,
      meta_business_id: "",
      waba_id: "wati:123",
      phone_number_id: "wati:919845011223",
      display_phone_number: "+919845011223",
      verified_name: "WATI Desk",
      encrypted_access_token: "",
      token_key_version: "v1",
      token_expires_at: null,
      connection_status: "connected",
      phone_number_status: "connected",
      quality_rating: "green",
      messaging_limit_tier: "WATI API",
      webhook_subscribed: true,
      last_sync_at: null,
      last_error: "",
      connected_by: null,
      disconnected_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      disconnected_at: null,
    };

    const calls: string[] = [];
    const watiFetch: typeof fetch = async (url) => {
      calls.push(String(url));
      if (String(url).includes("getMessageTemplates")) {
        return new Response(
          JSON.stringify({
            result: true,
            messageTemplates: [
              {
                id: "tpl-wati-1",
                elementName: "visit_confirmed",
                category: "UTILITY",
                language: { value: "en" },
                status: "APPROVED",
                body: "Hi {{1}}, confirmed!",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (String(url).includes("sendSessionMessage")) {
        return new Response(
          JSON.stringify({ result: true, message: { whatsappMessageId: "wamid.wati.1" } }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ result: true, receivers: [{ localMessageId: "wati-tpl-loc-1" }] }),
        { status: 200 },
      );
    };

    const creds = { apiKey: "wati_bearer_token_123456", apiBaseUrl: "https://live-mt-server.wati.io/12345" };
    const testRes = await watiProviderAdapter.testConnection({ credentials: creds, fetchImpl: watiFetch });
    expect(testRes.ok).toBe(true);

    const templates = await watiProviderAdapter.fetchTemplates!({
      connection: baseConn,
      credentials: creds,
      fetchImpl: watiFetch,
    });
    expect(templates).toHaveLength(1);
    expect(templates[0]?.templateName).toBe("visit_confirmed");

    const textRes = await watiProviderAdapter.sendTextMessage({
      connection: baseConn,
      credentials: creds,
      toPhone: "+919900112233",
      text: "Hello from WATI",
      fetchImpl: watiFetch,
    });
    expect(textRes.providerMessageId).toBe("wamid.wati.1");

    const tplRes = await watiProviderAdapter.sendTemplateMessage({
      connection: baseConn,
      credentials: creds,
      toPhone: "+919900112233",
      templateName: "visit_confirmed",
      languageCode: "en",
      components: [{ type: "body", parameters: [{ type: "text", text: "Asha" }] }],
      fetchImpl: watiFetch,
    });
    expect(tplRes.providerMessageId).toBe("wati-tpl-loc-1");

    const delivered = watiProviderAdapter.parseWebhookPayload({
      payload: {
        eventType: "sentMessageDELIVERED_v2",
        whatsappMessageId: "wamid.wati.1",
        waId: "919900112233",
        timestamp: "1765791330",
      },
    });
    expect(delivered[0]?.eventType).toBe("message_status");
    expect(delivered[0]?.buildEventPayload([]).status).toBe("delivered");
  });

  it("supports AiSensy campaign messaging, rejects free-form text honestly, and parses Meta-shaped webhooks", async () => {
    await expect(
      aisensyProviderAdapter.sendTextMessage({} as never),
    ).rejects.toThrow(/API Campaigns only/);

    const aisensyFetch: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      expect(body.campaignName).toBe("new_project_launch");
      expect(body.destination).toBe("+919845011223");
      return new Response(JSON.stringify({ submitted_message_id: "ais-sub-1" }), { status: 200 });
    };

    const sent = await aisensyProviderAdapter.sendTemplateMessage({
      connection: {} as never,
      credentials: { apiKey: "aisensy_project_key_123456" },
      toPhone: "+919845011223",
      templateName: "new_project_launch",
      languageCode: "en",
      fetchImpl: aisensyFetch,
    });
    expect(sent.providerMessageId).toBe("ais-sub-1");

    const webhookEvents = aisensyProviderAdapter.parseWebhookPayload({
      payload: {
        object: "whatsapp_business_account",
        entry: [
          {
            id: "waba-ais",
            changes: [
              {
                field: "messages",
                value: {
                  contacts: [{ profile: { name: "Kiran" } }],
                  messages: [
                    {
                      id: "wamid.ais.1",
                      from: "919845011223",
                      type: "text",
                      text: { body: "STOP" },
                      timestamp: "1710000000",
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    });
    expect(webhookEvents).toHaveLength(1);
    expect(webhookEvents[0]?.buildEventPayload([]).opt_out_detected).toBe(true);
  });

  it("supports Gupshup v1 messaging, template listing, and v2 webhooks", async () => {
    const conn: Partial<WhatsAppConnection> = {
      display_phone_number: "+919845011223",
      provider_account_id: "NammaBhoomiWA",
    };
    const gupshupFetch: typeof fetch = async (url, init) => {
      if (String(url).includes("/template/list") || String(url).endsWith("/template")) {
        return new Response(
          JSON.stringify({
            status: "success",
            templates: [{ id: "g-tpl-1", elementName: "site_visit", category: "UTILITY", status: "APPROVED" }],
          }),
          { status: 200 },
        );
      }
      expect((init?.headers as Record<string, string>)["Content-Type"]).toBe(
        "application/x-www-form-urlencoded",
      );
      return new Response(JSON.stringify({ status: "submitted", messageId: "gs-msg-101" }), { status: 202 });
    };

    const creds = { apiKey: "gupshup_key_123456", providerAccountId: "NammaBhoomiWA" };
    const textRes = await gupshupProviderAdapter.sendTextMessage({
      connection: conn as WhatsAppConnection,
      credentials: creds,
      toPhone: "+919900112233",
      text: "Hello from Gupshup",
      fetchImpl: gupshupFetch,
    });
    expect(textRes.providerMessageId).toBe("gs-msg-101");

    const tpls = await gupshupProviderAdapter.fetchTemplates!({
      connection: conn as WhatsAppConnection,
      credentials: creds,
      fetchImpl: gupshupFetch,
    });
    expect(tpls).toHaveLength(1);

    const parsedV2 = gupshupProviderAdapter.parseWebhookPayload({
      payload: {
        app: "NammaBhoomiWA",
        timestamp: 1700000005000,
        version: 2,
        type: "message-event",
        payload: { id: "g-1", gsId: "gs-msg-101", type: "read", destination: "919900112233" },
      },
    });
    expect(parsedV2[0]?.buildEventPayload([]).status).toBe("read");
  });

  it("supports MSG91 v5 outbound messaging and DLR/inbound webhook normalization", async () => {
    const conn: Partial<WhatsAppConnection> = { display_phone_number: "+919845011223" };
    const msg91Fetch: typeof fetch = async (url, init) => {
      expect((init?.headers as Record<string, string>).authkey).toBe("msg91_authkey_123456");
      expect(String(url)).toContain("control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message");
      return new Response(JSON.stringify({ status: "success", request_id: "m91-req-1" }), { status: 200 });
    };

    const sent = await msg91ProviderAdapter.sendTextMessage({
      connection: conn as WhatsAppConnection,
      credentials: { apiKey: "msg91_authkey_123456" },
      toPhone: "+919900112233",
      text: "Site visit at 4 PM",
      fetchImpl: msg91Fetch,
    });
    expect(sent.providerMessageId).toBe("m91-req-1");

    const dlr = msg91ProviderAdapter.parseWebhookPayload({
      payload: {
        event: "Outbound Report Received",
        data: { message_id: "m91-req-1", status: "Delivered", timestamp: "2026-12-16T10:30:00Z" },
      },
    });
    expect(dlr[0]?.buildEventPayload([]).status).toBe("delivered");
  });

  it("encrypts/decrypts dual Gallabox credentials (apiKey + apiSecret) cleanly and sends/parses webhooks", async () => {
    const encDual = encryptWhatsAppToken(
      JSON.stringify({ apiKey: "gbox_key_123456", apiSecret: "gbox_sec_987654" }),
      { aad: "ag-a:conn-gbox" },
    );

    const creds = decryptConnectionProviderCredentials({
      id: "conn-gbox",
      agency_id: "ag-a",
      provider: "gallabox",
      encrypted_access_token: encDual.ciphertext,
      encrypted_webhook_secret: "",
      provider_account_id: "680b64f96a0f98eaa05eaf40",
      provider_config: {},
    });
    expect(creds.apiKey).toBe("gbox_key_123456");
    expect(creds.apiSecret).toBe("gbox_sec_987654");

    const gboxFetch: typeof fetch = async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers.apiKey).toBe("gbox_key_123456");
      expect(headers.apiSecret).toBe("gbox_sec_987654");
      return new Response(JSON.stringify({ id: "gbox-msg-1" }), { status: 202 });
    };

    const res = await gallaboxProviderAdapter.sendTemplateMessage({
      connection: { provider_account_id: "680b64f96a0f98eaa05eaf40" } as WhatsAppConnection,
      credentials: creds,
      toPhone: "+919900112233",
      templateName: "brochure_follow_up",
      languageCode: "en",
      fetchImpl: gboxFetch,
    });
    expect(res.providerMessageId).toBe("gbox-msg-1");

    const inbound = gallaboxProviderAdapter.parseWebhookPayload({
      payload: {
        id: "evt-gb-1",
        type: "message.received",
        created: 1718371200,
        data: {
          contact: { name: "Sneha", phone: "919900112233" },
          message: { wa_message_id: "wamid.gb.1", type: "text", text: { body: "Send floor plan" } },
        },
      },
    });
    expect(inbound[0]?.ephemeralInboundText).toBe("Send floor plan");
    expect(inbound[0]?.buildEventPayload([]).sender_profile_name).toBe("Sneha");
  });
});
