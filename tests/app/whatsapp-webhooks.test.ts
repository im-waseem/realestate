import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detectWhatsAppOptOut } from "@/lib/whatsapp/opt-out";
import { processPersistedWebhookEvents, processSingleWebhookEvent } from "@/lib/whatsapp/webhook-processor";
import { GET as webhookGetRoute, POST as webhookPostRoute } from "@/app/api/webhooks/whatsapp/route";

vi.mock("server-only", () => ({}));

const afterCallbacks: Array<() => unknown> = [];
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: vi.fn((cb: () => unknown) => {
      afterCallbacks.push(cb);
    }),
  };
});

type Row = Record<string, unknown>;

function createWebhookMockAdmin(initialTables: Record<string, Row[]>) {
  const store = new Map<string, Row[]>(
    Object.entries(initialTables).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))]),
  );

  function projectRow(row: Row, selectCols?: string) {
    if (!selectCols || selectCols.trim() === "*") return { ...row };
    const cols = selectCols.split(",").map((c) => c.trim()).filter(Boolean);
    const out: Row = {};
    for (const col of cols) out[col] = row[col];
    return out;
  }

  function buildQuery(tableName: string) {
    if (!store.has(tableName)) store.set(tableName, []);
    const tableRows = store.get(tableName)!;

    const predicates: Array<(row: Row) => boolean> = [];
    const orders: Array<{ column: string; ascending: boolean }> = [];
    let limitCount: number | null = null;
    let selectCols: string | undefined;
    let insertPayload: Row[] | null = null;
    let updatePayload: Row | null = null;

    function filteredRows() {
      let result = tableRows.filter((row) => predicates.every((fn) => fn(row)));
      if (orders.length) {
        result = [...result].sort((a, b) => {
          for (const ord of orders) {
            const av = a[ord.column];
            const bv = b[ord.column];
            if (av === bv) continue;
            if (av === undefined || av === null) return 1;
            if (bv === undefined || bv === null) return -1;
            const cmp = av > bv ? 1 : -1;
            return ord.ascending ? cmp : -cmp;
          }
          return 0;
        });
      }
      if (limitCount !== null) result = result.slice(0, limitCount);
      return result;
    }

    function execute(): { data: Row[]; error: { message: string } | null } {
      if (insertPayload) {
        const inserted: Row[] = [];
        for (const item of insertPayload) {
          if (tableName === "whatsapp_webhook_events" && item.dedup_key) {
            if (tableRows.some((r) => r.dedup_key === item.dedup_key)) {
              return { data: [], error: { message: "duplicate key value violates unique constraint (23505)" } };
            }
          }
          if (tableName === "whatsapp_messages" && item.meta_message_id) {
            if (tableRows.some((r) => r.connection_id === item.connection_id && r.meta_message_id === item.meta_message_id)) {
              return { data: [], error: { message: "duplicate key value violates unique constraint (23505)" } };
            }
          }
          if (tableName === "whatsapp_contacts") {
            if (tableRows.some((r) => r.agency_id === item.agency_id && r.phone_number === item.phone_number)) {
              return { data: [], error: { message: "duplicate key value violates unique constraint (23505)" } };
            }
          }
          const row: Row = {
            id: item.id ?? crypto.randomUUID(),
            created_at: item.created_at ?? new Date().toISOString(),
            updated_at: item.updated_at ?? new Date().toISOString(),
            opted_out: item.opted_out ?? false,
            retry_count: item.retry_count ?? 0,
            attempts: item.attempts ?? 0,
            max_attempts: item.max_attempts ?? 5,
            ...item,
          };
          tableRows.push(row);
          inserted.push(projectRow(row, selectCols));
        }
        return { data: inserted, error: null };
      }

      if (updatePayload) {
        const targets = tableRows.filter((row) => predicates.every((fn) => fn(row)));
        for (const target of targets) {
          Object.assign(target, updatePayload, { updated_at: new Date().toISOString() });
        }
        return { data: targets.map((row) => projectRow(row, selectCols)), error: null };
      }

      return { data: filteredRows().map((row) => projectRow(row, selectCols)), error: null };
    }

    const builder: Record<string, unknown> = {
      select(cols?: string) {
        selectCols = cols;
        return builder;
      },
      eq(column: string, value: unknown) {
        predicates.push((row) => row[column] === value);
        return builder;
      },
      neq(column: string, value: unknown) {
        predicates.push((row) => row[column] !== value);
        return builder;
      },
      in(column: string, values: unknown[]) {
        predicates.push((row) => values.includes(row[column]));
        return builder;
      },
      order(column: string, opts?: { ascending?: boolean }) {
        orders.push({ column, ascending: opts?.ascending ?? true });
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      insert(value: Row | Row[]) {
        insertPayload = Array.isArray(value) ? value : [value];
        return builder;
      },
      update(values: Row) {
        updatePayload = values;
        return builder;
      },
      async maybeSingle() {
        const { data, error } = execute();
        return { data: data[0] ?? null, error };
      },
      async single() {
        const { data, error } = execute();
        if (error) return { data: null, error };
        if (!data[0]) return { data: null, error: { message: `Row not found in ${tableName}` } };
        return { data: data[0], error: null };
      },
      then(onFulfilled: (v: { data: Row[]; error: { message: string } | null }) => unknown, onRejected?: (e: unknown) => unknown) {
        return Promise.resolve(execute()).then(onFulfilled, onRejected);
      },
    };
    return builder;
  }

  return {
    store,
    client: {
      from: (table: string) => buildQuery(table),
    },
  };
}

let activeMock: ReturnType<typeof createWebhookMockAdmin>;
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => activeMock.client,
}));

const BASE_ENV = { ...process.env };
const TEST_VERIFY_TOKEN = "nammabhoomi_verify_secret_99";
const TEST_WEBHOOK_SECRET = "meta_webhook_hmac_secret_12345";

function signPayload(rawBody: string, secret = TEST_WEBHOOK_SECRET): string {
  const digest = createHmac("sha256", secret).update(Buffer.from(rawBody, "utf8")).digest("hex");
  return `sha256=${digest}`;
}

function makeSignedPostRequest(payload: unknown, secret = TEST_WEBHOOK_SECRET, overrideSignature?: string) {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  const sig = overrideSignature ?? signPayload(raw, secret);
  return new Request("http://localhost:3000/api/webhooks/whatsapp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-hub-signature-256": sig,
    },
    body: raw,
  });
}

async function flushAfterCallbacks() {
  while (afterCallbacks.length > 0) {
    const fn = afterCallbacks.shift()!;
    await fn();
  }
}

describe("Multi-tenant WhatsApp Webhooks (Phase D)", () => {
  beforeEach(() => {
    afterCallbacks.length = 0;
    process.env = {
      ...BASE_ENV,
      META_WEBHOOK_VERIFY_TOKEN: TEST_VERIFY_TOKEN,
      META_WEBHOOK_APP_SECRET: TEST_WEBHOOK_SECRET,
      META_APP_SECRET: TEST_WEBHOOK_SECRET,
    };

    activeMock = createWebhookMockAdmin({
      whatsapp_connections: [
        {
          id: "conn-a",
          agency_id: "ag-a",
          waba_id: "waba_A_111",
          phone_number_id: "phone_A_111",
          display_phone_number: "+91 98450 11111",
          verified_name: "Bengaluru Homes",
          connection_status: "connected",
          quality_rating: "green",
          messaging_limit_tier: "TIER_1K",
          is_primary: true,
        },
        {
          id: "conn-b",
          agency_id: "ag-b",
          waba_id: "waba_B_222",
          phone_number_id: "phone_B_222",
          display_phone_number: "+91 98450 22222",
          verified_name: "Mysuru Estates",
          connection_status: "connected",
          quality_rating: "green",
          messaging_limit_tier: "TIER_1K",
          is_primary: true,
        },
      ],
      whatsapp_contacts: [
        {
          id: "contact-a-1",
          agency_id: "ag-a",
          phone_number: "+919845099999",
          name: "Priya Buyer",
          opted_out: false,
        },
        {
          id: "contact-b-1",
          agency_id: "ag-b",
          phone_number: "+919845099999",
          name: "Priya Agency B",
          opted_out: false,
        },
      ],
      whatsapp_contact_consents: [
        {
          id: "consent-a-1",
          agency_id: "ag-a",
          contact_id: "contact-a-1",
          channel: "whatsapp",
          purpose: "property_marketing",
          consent_status: "granted",
        },
        {
          id: "consent-b-1",
          agency_id: "ag-b",
          contact_id: "contact-b-1",
          channel: "whatsapp",
          purpose: "property_marketing",
          consent_status: "granted",
        },
      ],
      whatsapp_templates: [
        {
          id: "tpl-a-1",
          agency_id: "ag-a",
          connection_id: "conn-a",
          meta_template_id: "9001",
          template_name: "whitefield_launch",
          language: "en",
          approval_status: "PENDING",
          rejection_reason: "",
        },
      ],
      whatsapp_campaigns: [
        { id: "camp-a-1", agency_id: "ag-a", connection_id: "conn-a", campaign_status: "queued" },
        { id: "camp-b-1", agency_id: "ag-b", connection_id: "conn-b", campaign_status: "queued" },
      ],
      whatsapp_campaign_recipients: [
        {
          id: "rec-a-1",
          agency_id: "ag-a",
          campaign_id: "camp-a-1",
          contact_id: "contact-a-1",
          recipient_status: "sent",
          meta_message_id: "wamid.OUT_A_1",
        },
        {
          id: "rec-a-pending",
          agency_id: "ag-a",
          campaign_id: "camp-a-1",
          contact_id: "contact-a-1",
          recipient_status: "queued",
          meta_message_id: null,
        },
        {
          id: "rec-b-1",
          agency_id: "ag-b",
          campaign_id: "camp-b-1",
          contact_id: "contact-b-1",
          recipient_status: "sent",
          meta_message_id: "wamid.OUT_B_1",
        },
      ],
      whatsapp_messages: [
        {
          id: "msg-out-a-1",
          agency_id: "ag-a",
          connection_id: "conn-a",
          contact_id: "contact-a-1",
          direction: "outbound",
          meta_message_id: "wamid.OUT_A_1",
          message_type: "template",
          delivery_status: "sent",
        },
        {
          id: "msg-out-b-1",
          agency_id: "ag-b",
          connection_id: "conn-b",
          contact_id: "contact-b-1",
          direction: "outbound",
          meta_message_id: "wamid.OUT_B_1",
          message_type: "template",
          delivery_status: "sent",
        },
      ],
      whatsapp_automation_rules: [
        {
          id: "rule-a-optout",
          agency_id: "ag-a",
          trigger_type: "customer_opt_out",
          enabled: true,
          rule_configuration: { phrases: ["stop property alerts now"] },
        },
      ],
      whatsapp_webhook_events: [],
      whatsapp_job_queue: [],
      whatsapp_audit_logs: [],
    });
  });

  afterEach(() => {
    process.env = BASE_ENV;
    vi.clearAllMocks();
  });

  it("handles GET webhook verification challenge with timing-safe token check", async () => {
    const validRes = await webhookGetRoute(
      new Request(
        `http://localhost:3000/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=1158201444`,
      ),
    );
    expect(validRes.status).toBe(200);
    expect(await validRes.text()).toBe("1158201444");

    const badTokenRes = await webhookGetRoute(
      new Request(
        "http://localhost:3000/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong_token&hub.challenge=1158201444",
      ),
    );
    expect(badTokenRes.status).toBe(403);

    const badModeRes = await webhookGetRoute(
      new Request(
        `http://localhost:3000/api/webhooks/whatsapp?hub.mode=unsubscribe&hub.verify_token=${TEST_VERIFY_TOKEN}&hub.challenge=1158201444`,
      ),
    );
    expect(badModeRes.status).toBe(403);
  });

  it("rejects invalid signatures and malformed payloads without persisting events", async () => {
    const validBody = {
      object: "whatsapp_business_account",
      entry: [],
    };
    const badSigRes = await webhookPostRoute(
      makeSignedPostRequest(validBody, "wrong_secret"),
    );
    expect(badSigRes.status).toBe(401);

    const missingSigRes = await webhookPostRoute(
      makeSignedPostRequest(validBody, TEST_WEBHOOK_SECRET, ""),
    );
    expect(missingSigRes.status).toBe(401);

    const malformedJsonRes = await webhookPostRoute(makeSignedPostRequest("{not-json"));
    expect(malformedJsonRes.status).toBe(400);

    const invalidEnvelopeRes = await webhookPostRoute(
      makeSignedPostRequest({ object: "page", entry: [{ id: "123", changes: [] }] }),
    );
    expect(invalidEnvelopeRes.status).toBe(400);

    expect(activeMock.store.get("whatsapp_webhook_events")).toHaveLength(0);
  });

  it("routes Agency A and Agency B webhooks independently, ignores spoofed agency_id, quarantines unknown targets, and minimizes content", async () => {
    const payload = {
      object: "whatsapp_business_account",
      agency_id: "ag-b", // Spoofed agency_id in payload MUST be ignored
      entry: [
        {
          id: "waba_A_111",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: { phone_number_id: "phone_A_111", display_phone_number: "+91 98450 11111" },
                contacts: [{ wa_id: "919845088888", profile: { name: "Karthik A" } }],
                messages: [
                  {
                    id: "wamid.IN_A_1",
                    from: "919845088888",
                    timestamp: "1749416383",
                    type: "text",
                    text: { body: "Sensitive private message should never be persisted in DB" },
                  },
                ],
              },
            },
          ],
        },
        {
          id: "waba_B_222",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: { phone_number_id: "phone_B_222", display_phone_number: "+91 98450 22222" },
                messages: [
                  {
                    id: "wamid.IN_B_1",
                    from: "919845077777",
                    timestamp: "1749416390",
                    type: "image",
                    image: { id: "media-b-1", mime_type: "image/jpeg" },
                  },
                ],
              },
            },
          ],
        },
        {
          id: "waba_UNKNOWN_999",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: { phone_number_id: "phone_UNKNOWN_999" },
                messages: [
                  { id: "wamid.IN_UNK_1", from: "919800000001", timestamp: "1749416399", type: "text", text: { body: "hi" } },
                ],
              },
            },
          ],
        },
      ],
    };

    const res = await webhookPostRoute(makeSignedPostRequest(payload));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { enqueued: number; ignoredUnknown: number; duplicates: number };
    expect(json.enqueued).toBe(2);
    expect(json.ignoredUnknown).toBe(1);
    expect(json.duplicates).toBe(0);

    // Duplicate delivery of identical payload is deduplicated without enqueueing again
    const dupRes = await webhookPostRoute(makeSignedPostRequest(payload));
    const dupJson = (await dupRes.json()) as { enqueued: number; duplicates: number };
    expect(dupJson.enqueued).toBe(0);
    expect(dupJson.duplicates).toBe(3);

    await flushAfterCallbacks();

    const events = activeMock.store.get("whatsapp_webhook_events")!;
    expect(events).toHaveLength(3);
    const unknownEvent = events.find((e) => e.phone_number_id === "phone_UNKNOWN_999");
    expect(unknownEvent?.agency_id).toBeNull();
    expect(unknownEvent?.connection_id).toBeNull();
    expect(unknownEvent?.processing_status).toBe("ignored");

    // Verify zero sensitive chat text persisted anywhere
    const serializedDb = JSON.stringify(Array.from(activeMock.store.entries()));
    expect(serializedDb).not.toContain("Sensitive private message");

    const inboundA = activeMock.store
      .get("whatsapp_messages")!
      .find((m) => m.meta_message_id === "wamid.IN_A_1");
    expect(inboundA?.agency_id).toBe("ag-a");
    expect(inboundA?.connection_id).toBe("conn-a");
    expect((inboundA?.content_metadata as Record<string, unknown>).char_count).toBe(57);

    const inboundB = activeMock.store
      .get("whatsapp_messages")!
      .find((m) => m.meta_message_id === "wamid.IN_B_1");
    expect(inboundB?.agency_id).toBe("ag-b");
    expect((inboundB?.content_metadata as Record<string, unknown>).media_mime_type).toBe("image/jpeg");

    // Unknown phone never creates contacts or queue jobs
    expect(activeMock.store.get("whatsapp_job_queue")).toHaveLength(2);
    expect(activeMock.store.get("whatsapp_job_queue")!.every((j) => j.status === "completed")).toBe(true);
  });

  it("updates delivered, read, failed statuses monotonically and isolates agencies", async () => {
    const statusPayload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "waba_A_111",
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: "phone_A_111" },
                statuses: [
                  { id: "wamid.OUT_A_1", status: "read", timestamp: "1749417000" },
                  // Older out-of-order delivered event must NOT downgrade read -> delivered
                  { id: "wamid.OUT_A_1", status: "delivered", timestamp: "1749416900" },
                ],
              },
            },
          ],
        },
        {
          id: "waba_B_222",
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: "phone_B_222" },
                statuses: [
                  {
                    id: "wamid.OUT_B_1",
                    status: "failed",
                    timestamp: "1749417010",
                    errors: [{ code: 131026, message: "Message undeliverable" }],
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const res = await webhookPostRoute(makeSignedPostRequest(statusPayload));
    expect(res.status).toBe(200);
    await flushAfterCallbacks();

    const msgA = activeMock.store.get("whatsapp_messages")!.find((m) => m.meta_message_id === "wamid.OUT_A_1");
    const recA = activeMock.store.get("whatsapp_campaign_recipients")!.find((r) => r.id === "rec-a-1");
    expect(msgA?.delivery_status).toBe("read");
    expect(recA?.recipient_status).toBe("read");

    const msgB = activeMock.store.get("whatsapp_messages")!.find((m) => m.meta_message_id === "wamid.OUT_B_1");
    const recB = activeMock.store.get("whatsapp_campaign_recipients")!.find((r) => r.id === "rec-b-1");
    expect(msgB?.delivery_status).toBe("failed");
    expect(msgB?.error_code).toBe("131026");
    expect(recB?.recipient_status).toBe("failed");
    expect(recB?.error_message).toContain("undeliverable");
  });

  it("handles STOP, UNSUBSCRIBE, extensible opt-out rules, and isolates consent suppression per agency", async () => {
    // Extensible classifier check (custom detector + regional Kannada phrase)
    expect(detectWhatsAppOptOut({ textBody: "stop property alerts now", customPhrases: ["stop property alerts now"] }).matched).toBe(true);
    expect(detectWhatsAppOptOut({ textBody: "ನಿಲ್ಲಿಸಿ" }).matched).toBe(true);
    expect(
      detectWhatsAppOptOut({
        textBody: "custom_ml_optout_signal",
        extraDetectors: [(text) => (text === "custom_ml_optout_signal" ? { matched: true, detector: "custom_classifier", reason: "ml_intent" } : null)],
      }).matched,
    ).toBe(true);

    // Contact sends STOP to Agency A only
    const optOutPayload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "waba_A_111",
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: "phone_A_111" },
                messages: [
                  {
                    id: "wamid.IN_STOP_A",
                    from: "919845099999",
                    timestamp: "1749418000",
                    type: "text",
                    text: { body: "UNSUBSCRIBE" },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const res = await webhookPostRoute(makeSignedPostRequest(optOutPayload));
    expect(res.status).toBe(200);
    await flushAfterCallbacks();

    const contactA = activeMock.store.get("whatsapp_contacts")!.find((c) => c.id === "contact-a-1");
    const contactB = activeMock.store.get("whatsapp_contacts")!.find((c) => c.id === "contact-b-1");
    expect(contactA?.opted_out).toBe(true);
    expect(contactB?.opted_out).toBe(false);

    const consentA = activeMock.store.get("whatsapp_contact_consents")!.filter((c) => c.agency_id === "ag-a");
    expect(consentA.every((c) => c.consent_status === "revoked")).toBe(true);
    expect(consentA.some((c) => c.consent_source === "whatsapp_stop")).toBe(true);

    // Agency B consent for the same customer phone number stays granted!
    const consentB = activeMock.store.get("whatsapp_contact_consents")!.find((c) => c.id === "consent-b-1");
    expect(consentB?.consent_status).toBe("granted");

    // Queued campaign recipient in Agency A is skipped
    const recPendingA = activeMock.store.get("whatsapp_campaign_recipients")!.find((r) => r.id === "rec-a-pending");
    expect(recPendingA?.recipient_status).toBe("skipped");
  });

  it("processes template status, phone quality, account permission revocation, and failure retry state", async () => {
    const lifecyclePayload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "waba_A_111",
          time: 1749419000,
          changes: [
            {
              field: "message_template_status_update",
              value: {
                event: "APPROVED",
                message_template_id: 9001,
                message_template_name: "whitefield_launch",
                message_template_language: "en",
              },
            },
            {
              field: "phone_number_quality_update",
              value: {
                display_phone_number: "+91 98450 11111",
                event: "QUALITY_UPDATE",
                current_limit: "TIER_10K",
                quality_rating: "YELLOW",
              },
            },
            {
              field: "account_update",
              value: {
                event: "ACCOUNT_DISABLED",
                reason: "POLICY_VIOLATION",
              },
            },
          ],
        },
      ],
    };

    const res = await webhookPostRoute(makeSignedPostRequest(lifecyclePayload));
    expect(res.status).toBe(200);
    await flushAfterCallbacks();

    const tplA = activeMock.store.get("whatsapp_templates")!.find((t) => t.id === "tpl-a-1");
    expect(tplA?.approval_status).toBe("APPROVED");

    const connA = activeMock.store.get("whatsapp_connections")!.find((c) => c.id === "conn-a");
    expect(connA?.quality_rating).toBe("yellow");
    expect(connA?.messaging_limit_tier).toBe("TIER_10K");
    expect(connA?.connection_status).toBe("permission_revoked");

    // Agency A campaigns paused; Agency B campaigns & connection untouched
    expect(activeMock.store.get("whatsapp_campaigns")!.find((c) => c.id === "camp-a-1")?.campaign_status).toBe("paused");
    expect(activeMock.store.get("whatsapp_campaigns")!.find((c) => c.id === "camp-b-1")?.campaign_status).toBe("queued");
    expect(activeMock.store.get("whatsapp_connections")!.find((c) => c.id === "conn-b")?.connection_status).toBe("connected");

    // Failed event retry handling moves queue job to failed -> dead_letter cleanly
    const failingEventId = "evt-fail-1";
    activeMock.store.get("whatsapp_webhook_events")!.push({
      id: failingEventId,
      dedup_key: "fail-dedup-1",
      agency_id: "ag-a",
      connection_id: "conn-a",
      event_type: "inbound_message",
      event_payload: {
        meta_message_id: "wamid.FAIL_1",
        sender_raw: "919845099999",
        message_type: "text",
      },
      processing_status: "pending",
      retry_count: 0,
    });
    activeMock.store.get("whatsapp_job_queue")!.push({
      id: "job-fail-1",
      agency_id: "ag-a",
      connection_id: "conn-a",
      job_type: "process_webhook_event",
      idempotency_key: `webhook_job:${failingEventId}`,
      status: "queued",
      attempts: 4,
      max_attempts: 5,
    });

    const originalFrom = activeMock.client.from.bind(activeMock.client);
    const spy = vi.spyOn(activeMock.client, "from").mockImplementation((table: string) => {
      if (table === "whatsapp_contacts") {
        throw new Error("Simulated transient DB failure");
      }
      return originalFrom(table);
    });
    const failedOutcome = await processSingleWebhookEvent(failingEventId);
    expect(failedOutcome.status).toBe("failed");

    // Reset event to pending and drive through processPersistedWebhookEvents retry state at max_attempts -> dead_letter
    const evtRow = activeMock.store.get("whatsapp_webhook_events")!.find((e) => e.id === failingEventId)!;
    evtRow.processing_status = "pending";
    const batchFail = await processPersistedWebhookEvents([failingEventId]);
    spy.mockRestore();
    expect(batchFail.failed).toBe(1);
    const jobRow = activeMock.store.get("whatsapp_job_queue")!.find((j) => j.id === "job-fail-1");
    expect(jobRow?.status).toBe("dead_letter");
  });
});
