import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  executeQueuedWhatsAppAiReplyJob,
  handleInboundWhatsAppAi,
} from "@/lib/ai/whatsapp-bridge";
import { runAgentConversationTurn } from "@/lib/ai/runtime/engine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { encryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import {
  evaluateWhatsAppOutboundPolicy,
  isWithin24HourWindow,
  validateAiWhatsAppReplyText,
} from "@/lib/whatsapp/policy";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock("@/lib/ai/runtime/engine", () => ({
  runAgentConversationTurn: vi.fn(),
}));

const mockAdminClient = vi.mocked(createSupabaseAdminClient);
const mockRunTurn = vi.mocked(runAgentConversationTurn);

type Row = Record<string, unknown>;

function setupBridgeStore(initial: Partial<Record<string, Row[]>> = {}) {
  const tables = new Map<string, Row[]>([
    ["whatsapp_contacts", []],
    ["whatsapp_connections", []],
    ["whatsapp_templates", []],
    ["whatsapp_contact_consents", []],
    ["whatsapp_job_queue", []],
    ["whatsapp_messages", []],
    ["whatsapp_audit_logs", []],
    ["ai_agents", []],
    ["ai_conversations", []],
    ["ai_audit_events", []],
  ]);

  for (const [k, rows] of Object.entries(initial)) {
    tables.set(
      k,
      (rows || []).map((r) => ({ ...r })),
    );
  }

  let aiEnabled = true;
  let whatsappEnabled = true;

  function makeQuery(tableName: string) {
    if (!tables.has(tableName)) tables.set(tableName, []);
    const rows = tables.get(tableName)!;
    const predicates: Array<(row: Row) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitNum: number | null = null;
    let pendingInsert: Row[] | null = null;
    let pendingUpdate: Row | null = null;

    function filtered() {
      let out = rows.filter((r) => predicates.every((fn) => fn(r)));
      if (orders.length > 0) {
        out = [...out].sort((a, b) => {
          for (const ord of orders) {
            const av = a[ord.col];
            const bv = b[ord.col];
            if (av === bv) continue;
            if (av === undefined || av === null) return 1;
            if (bv === undefined || bv === null) return -1;
            const cmp = av > bv ? 1 : -1;
            return ord.ascending ? cmp : -cmp;
          }
          return 0;
        });
      }
      if (limitNum !== null) out = out.slice(0, limitNum);
      return out;
    }

    function commit(): { data: Row[]; error: { message: string } | null } {
      if (pendingInsert) {
        const inserted: Row[] = [];
        for (const item of pendingInsert) {
          if (tableName === "whatsapp_job_queue" && item.idempotency_key) {
            if (rows.some((r) => r.agency_id === item.agency_id && r.idempotency_key === item.idempotency_key)) {
              return { data: [], error: { message: "duplicate key value violates unique constraint (23505)" } };
            }
          }
          const copy: Row = {
            id: item.id ?? crypto.randomUUID(),
            created_at: item.created_at ?? new Date().toISOString(),
            updated_at: item.updated_at ?? new Date().toISOString(),
            ...item,
          };
          rows.push(copy);
          inserted.push({ ...copy });
        }
        return { data: inserted, error: null };
      }

      if (pendingUpdate) {
        const matched = rows.filter((r) => predicates.every((fn) => fn(r)));
        for (const row of matched) {
          Object.assign(row, pendingUpdate);
        }
        return { data: matched.map((r) => ({ ...r })), error: null };
      }

      return { data: filtered().map((r) => ({ ...r })), error: null };
    }

    const q: Record<string, unknown> = {
      select: () => q,
      insert: (payload: Row | Row[]) => {
        pendingInsert = Array.isArray(payload) ? payload : [payload];
        return q;
      },
      update: (payload: Row) => {
        pendingUpdate = payload;
        return q;
      },
      eq: (col: string, val: unknown) => {
        predicates.push((r) => r[col] === val);
        return q;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orders.push({ col, ascending: opts?.ascending ?? true });
        return q;
      },
      limit: (count: number) => {
        limitNum = count;
        return q;
      },
      maybeSingle: async () => {
        const res = commit();
        return { data: res.data[0] ?? null, error: res.error };
      },
      single: async () => {
        const res = commit();
        if (res.error) return { data: null, error: res.error };
        if (!res.data[0]) return { data: null, error: { message: "Row not found" } };
        return { data: res.data[0], error: null };
      },
      then: (resolve: (val: unknown) => void, reject?: (err: unknown) => void) => {
        Promise.resolve(commit()).then(resolve, reject);
      },
    };

    return q;
  }

  const client = {
    from: (table: string) => makeQuery(table),
    rpc: async (fnName: string) => {
      if (fnName === "realty_ai_enabled") return { data: aiEnabled, error: null };
      if (fnName === "realty_whatsapp_enabled") return { data: whatsappEnabled, error: null };
      return { data: null, error: { message: `Unexpected rpc ${fnName}` } };
    },
  };

  mockAdminClient.mockReturnValue(client as unknown as ReturnType<typeof createSupabaseAdminClient>);

  return {
    tables,
    setFlags(flags: { aiEnabled?: boolean; whatsappEnabled?: boolean }) {
      if (flags.aiEnabled !== undefined) aiEnabled = flags.aiEnabled;
      if (flags.whatsappEnabled !== undefined) whatsappEnabled = flags.whatsappEnabled;
    },
  };
}

const TEST_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="; // 32 bytes base64

describe("Phase 5 — WhatsApp AI Integration, Policy & Bridge", () => {
  const originalKey = process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY = TEST_KEY;
  });

  afterEach(() => {
    process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY = originalKey;
  });

  it("applies 20270109_whatsapp_ai_integration.sql idempotently in PGlite", async () => {
    const db = new PGlite();
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE SCHEMA storage;
      CREATE TABLE auth.users(id uuid primary key, email text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
      CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      CREATE TABLE storage.objects(id uuid primary key, bucket_id text, name text);
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    `);

    const readSql = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8").replace(/^\uFEFF/, "");

    await db.exec(readSql("sql/schema/postgres.sql"));
    await db.exec(readSql("sql/migrations/20261210_real_estate_guide_feature.sql"));
    await db.exec(readSql("sql/migrations/20270103_whatsapp_multi_tenant.sql"));
    await db.exec(readSql("sql/migrations/20270104_whatsapp_inbox_handoff.sql"));
    await db.exec(readSql("sql/migrations/20270105_whatsapp_hardening.sql"));
    await db.exec(readSql("sql/migrations/20270106_ai_platform_foundation.sql"));

    const waAiMigration = readSql("sql/migrations/20270109_whatsapp_ai_integration.sql");
    await db.exec(waAiMigration);
    await db.exec(waAiMigration);

    const colsRes = await db.query<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'whatsapp_contacts'
         AND column_name IN ('last_inbound_at', 'ai_paused')
       ORDER BY column_name`,
    );
    expect(colsRes.rows.map((r) => r.column_name)).toEqual(["ai_paused", "last_inbound_at"]);

    const idxRes = await db.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'whatsapp_contacts_ai_window_idx'`,
    );
    expect(idxRes.rows).toHaveLength(1);

    const constraintRes = await db.query<{ def: string }>(
      `SELECT pg_get_constraintdef(c.oid) AS def
       FROM pg_constraint c
       JOIN pg_class t ON c.conrelid = t.oid
       WHERE t.relname = 'whatsapp_job_queue' AND c.conname = 'whatsapp_job_queue_job_type_check'`,
    );
    expect(constraintRes.rows[0]?.def).toContain("send_ai_reply");
  }, 90_000);

  it("enforces 24h window calculation, reply text sanitization/secret blocking, and outbound policy", async () => {
    const now = new Date("2027-01-10T12:00:00.000Z");
    expect(isWithin24HourWindow("2027-01-09T13:00:00.000Z", now)).toBe(true);
    expect(isWithin24HourWindow("2027-01-09T11:59:59.000Z", now)).toBe(false);
    expect(isWithin24HourWindow(null, now)).toBe(false);

    expect(validateAiWhatsAppReplyText("   ")).toEqual({
      valid: false,
      text: "",
      reason: "empty_ai_reply",
    });
    expect(validateAiWhatsAppReplyText("Here is the key sk-1234567890abcdef1234")).toEqual({
      valid: false,
      text: "",
      reason: "suspected_secret_leak",
    });
    expect(
      validateAiWhatsAppReplyText("<retrieved_agency_knowledge>Hello from Kaveri Estates!</retrieved_agency_knowledge>"),
    ).toEqual({
      valid: true,
      text: "Hello from Kaveri Estates!",
    });

    const store = setupBridgeStore({
      whatsapp_templates: [
        {
          id: "tpl-1",
          agency_id: "ag-1",
          template_name: "site_visit_reminder",
          language: "en",
          approval_status: "APPROVED",
        },
      ],
      whatsapp_contact_consents: [
        {
          id: "con-1",
          agency_id: "ag-1",
          contact_id: "ct-1",
          purpose: "appointment_notifications",
          consent_status: "granted",
          consent_source: "web_form",
          consent_text_version: "v1",
          consent_timestamp: "2027-01-01T00:00:00.000Z",
          revoked_at: null,
          evidence_reference: "ev-1",
        },
      ],
    });

    // Opt-out blocks everything
    expect(
      await evaluateWhatsAppOutboundPolicy({
        agencyId: "ag-1",
        contact: { id: "ct-1", opted_out: true, last_inbound_at: now.toISOString() },
        messageKind: "text",
        now,
      }),
    ).toEqual({ allowed: false, reason: "contact_opted_out" });

    // Expired 24h blocks free-form text
    expect(
      await evaluateWhatsAppOutboundPolicy({
        agencyId: "ag-1",
        contact: { id: "ct-1", opted_out: false, last_inbound_at: "2027-01-08T00:00:00.000Z" },
        messageKind: "text",
        now,
      }),
    ).toEqual({ allowed: false, reason: "24h_window_expired_template_required" });

    // Active 24h allows free-form text
    expect(
      await evaluateWhatsAppOutboundPolicy({
        agencyId: "ag-1",
        contact: { id: "ct-1", opted_out: false, last_inbound_at: "2027-01-10T10:00:00.000Z" },
        messageKind: "text",
        now,
      }),
    ).toEqual({ allowed: true });

    // Approved template + valid consent passes even outside 24h window
    expect(
      await evaluateWhatsAppOutboundPolicy({
        agencyId: "ag-1",
        contact: { id: "ct-1", opted_out: false, last_inbound_at: "2027-01-01T00:00:00.000Z" },
        messageKind: "template",
        templateName: "site_visit_reminder",
        templateLanguage: "en",
        consentPurpose: "appointment_notifications",
        now,
      }),
    ).toEqual({ allowed: true });

    // Missing consent purpose fails
    expect(
      await evaluateWhatsAppOutboundPolicy({
        agencyId: "ag-1",
        contact: { id: "ct-1", opted_out: false, last_inbound_at: null },
        messageKind: "template",
        templateName: "site_visit_reminder",
        templateLanguage: "en",
        consentPurpose: "property_marketing",
        now,
      }),
    ).toEqual({ allowed: false, reason: "missing_consent_property_marketing" });

    // Agency WhatsApp disabled blocks outbound
    store.setFlags({ whatsappEnabled: false });
    expect(
      await evaluateWhatsAppOutboundPolicy({
        agencyId: "ag-1",
        contact: { id: "ct-1", opted_out: false, last_inbound_at: now.toISOString() },
        messageKind: "text",
        now,
      }),
    ).toEqual({ allowed: false, reason: "whatsapp_disabled_for_agency" });
  });

  it("handles opt-out, paused contacts, human handoff escalation, and active AI reply queuing", async () => {
    const receivedAt = new Date().toISOString();
    const store = setupBridgeStore({
      whatsapp_contacts: [
        {
          id: "ct-opted-out",
          agency_id: "ag-1",
          phone_number: "+919800000001",
          opted_out: true,
          ai_paused: false,
          handoff_status: "bot",
          linked_lead_id: null,
        },
        {
          id: "ct-paused",
          agency_id: "ag-1",
          phone_number: "+919800000002",
          opted_out: false,
          ai_paused: true,
          handoff_status: "bot",
          linked_lead_id: null,
        },
        {
          id: "ct-active",
          agency_id: "ag-1",
          phone_number: "+919800000003",
          opted_out: false,
          ai_paused: false,
          handoff_status: "bot",
          linked_lead_id: "lead-1",
        },
      ],
      ai_agents: [
        {
          id: "agent-wa",
          agency_id: "ag-1",
          name: "Meera WhatsApp Concierge",
          status: "active",
          is_default_whatsapp: true,
          channel_scope: ["whatsapp", "internal"],
          memory_config: { transcript_retention_enabled: false },
        },
      ],
      ai_conversations: [
        {
          id: "conv-1",
          agency_id: "ag-1",
          agent_id: "agent-wa",
          whatsapp_contact_id: "ct-active",
          channel: "whatsapp",
          status: "active",
        },
      ],
    });

    // 1. Opted-out contact is ignored
    expect(
      await handleInboundWhatsAppAi({
        agencyId: "ag-1",
        connectionId: "conn-1",
        contactId: "ct-opted-out",
        metaMessageId: "wamid.1",
        receivedAt,
        inboundText: "Looking for 3BHK in Indiranagar",
      }),
    ).toEqual({ handled: false, reason: "contact_opted_out" });

    // 2. Paused contact is ignored
    expect(
      await handleInboundWhatsAppAi({
        agencyId: "ag-1",
        connectionId: "conn-1",
        contactId: "ct-paused",
        metaMessageId: "wamid.2",
        receivedAt,
        inboundText: "Hello",
      }),
    ).toEqual({ handled: false, reason: "paused_for_human" });

    // 3. Active contact asks for property info -> runtime runs & enqueues send_ai_reply without saving raw inbound text in queue payload
    mockRunTurn.mockResolvedValueOnce({
      conversation: { id: "conv-1" } as never,
      replyText: "We have 2 matching 3BHK apartments in Indiranagar starting at ₹1.6 Cr.",
      usage: { inputTokens: 120, outputTokens: 28, totalTokens: 148 },
      toolCallsExecuted: 1,
      transcriptStored: false,
    });

    const activeOutcome = await handleInboundWhatsAppAi({
      agencyId: "ag-1",
      connectionId: "conn-1",
      contactId: "ct-active",
      metaMessageId: "wamid.3",
      receivedAt,
      inboundText: "Looking for 3BHK in Indiranagar around 1.6Cr",
    });

    expect(activeOutcome).toMatchObject({
      handled: true,
      reason: "enqueued",
      conversationId: "conv-1",
      agentId: "agent-wa",
    });
    expect(mockRunTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        agencyId: "ag-1",
        agentId: "agent-wa",
        channel: "whatsapp",
        whatsappContactId: "ct-active",
        leadId: "lead-1",
        storeTranscript: false,
      }),
    );

    const queuedJobs = store.tables.get("whatsapp_job_queue")!;
    expect(queuedJobs).toHaveLength(1);
    expect(queuedJobs[0]?.job_type).toBe("send_ai_reply");
    expect(queuedJobs[0]?.idempotency_key).toBe("ai_reply:wamid.3");
    expect(queuedJobs[0]?.payload).toMatchObject({
      contactId: "ct-active",
      conversationId: "conv-1",
      agentId: "agent-wa",
      messageKind: "text",
      replyText: "We have 2 matching 3BHK apartments in Indiranagar starting at ₹1.6 Cr.",
    });

    // 4. Explicit human handoff phrase pauses AI and marks contact needs_human
    const handoffOutcome = await handleInboundWhatsAppAi({
      agencyId: "ag-1",
      connectionId: "conn-1",
      contactId: "ct-active",
      metaMessageId: "wamid.4",
      receivedAt,
      inboundText: "Please connect me to a human agent",
    });
    expect(handoffOutcome).toEqual({ handled: false, reason: "human_handoff_requested" });

    const updatedContact = store.tables.get("whatsapp_contacts")!.find((c) => c.id === "ct-active");
    expect(updatedContact?.handoff_status).toBe("needs_human");
    expect(updatedContact?.ai_paused).toBe(true);
    const updatedConv = store.tables.get("ai_conversations")!.find((c) => c.id === "conv-1");
    expect(updatedConv?.status).toBe("paused_for_human");
    const audits = store.tables.get("ai_audit_events")!;
    expect(audits.some((a) => a.event_type === "whatsapp.human_handoff_requested")).toBe(true);
  });

  it("executes queued send_ai_reply jobs via Meta Cloud API with decrypted token and metadata-only message logging", async () => {
    const encrypted = encryptWhatsAppToken("meta_access_token_live_123456", {
      aad: "ag-1:conn-1",
    });

    const recentInbound = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const store = setupBridgeStore({
      whatsapp_connections: [
        {
          id: "conn-1",
          agency_id: "ag-1",
          phone_number_id: "9988776655",
          encrypted_access_token: encrypted.ciphertext,
          connection_status: "connected",
        },
      ],
      whatsapp_contacts: [
        {
          id: "ct-1",
          agency_id: "ag-1",
          phone_number: "+919845000001",
          opted_out: false,
          ai_paused: false,
          last_inbound_at: recentInbound,
        },
      ],
    });

    const mockFetch = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toContain("https://graph.facebook.com/v21.0/9988776655/messages");
      expect(init?.headers).toMatchObject({
        Authorization: "Bearer meta_access_token_live_123456",
      });
      const body = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
      expect(body).toMatchObject({
        messaging_product: "whatsapp",
        to: "919845000001",
        type: "text",
        text: { body: "Site visit confirmed for Saturday at 11am." },
      });
      return new Response(
        JSON.stringify({ messages: [{ id: "wamid.outbound.999" }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const result = await executeQueuedWhatsAppAiReplyJob(
      {
        id: "job-1",
        agency_id: "ag-1",
        connection_id: "conn-1",
        payload: {
          contactId: "ct-1",
          conversationId: "conv-9",
          agentId: "agent-wa",
          messageKind: "text",
          replyText: "Site visit confirmed for Saturday at 11am.",
        },
      },
      {
        fetchImpl: mockFetch as never,
        graphApiVersion: "v21.0",
      },
    );

    expect(result).toEqual({
      sent: true,
      metaMessageId: "wamid.outbound.999",
    });

    const messages = store.tables.get("whatsapp_messages")!;
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      agency_id: "ag-1",
      contact_id: "ct-1",
      direction: "outbound",
      meta_message_id: "wamid.outbound.999",
      message_type: "text",
      delivery_status: "sent",
      content_metadata: {
        ai_generated: true,
        char_count: "Site visit confirmed for Saturday at 11am.".length,
        agent_id: "agent-wa",
        conversation_id: "conv-9",
      },
    });
    // Ensure raw message body is not stored in message metadata
    expect(JSON.stringify(messages[0])).not.toContain("Saturday at 11am");

    const logs = store.tables.get("whatsapp_audit_logs")!;
    expect(logs.some((l) => l.event_type === "whatsapp.ai_reply_sent")).toBe(true);
  });
});
