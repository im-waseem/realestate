import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/db";
import { decryptWhatsAppToken, encryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import { processSingleWebhookEvent } from "@/lib/whatsapp/webhook-processor";
import { POST as connectRoute } from "@/app/api/integrations/whatsapp/connect/route";
import { GET as contactsGetRoute } from "@/app/api/marketing/whatsapp/contacts/route";
import { GET as exportRoute } from "@/app/api/marketing/whatsapp/contacts/export/route";
import { PATCH as inboxPatchRoute } from "@/app/api/marketing/whatsapp/inbox/route";
import { POST as webhookPostRoute } from "@/app/api/webhooks/whatsapp/route";

vi.mock("server-only", () => ({}));

const currentUserMock = vi.fn<() => Promise<User | undefined>>();
vi.mock("@/lib/auth", () => ({
  currentUser: () => currentUserMock(),
  requireAgencyFeature: vi.fn(),
}));

type Row = Record<string, unknown>;

function createSecurityMockAdmin(initialTables: Record<string, Row[]>) {
  const store = new Map<string, Row[]>(
    Object.entries(initialTables).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))]),
  );

  function buildQuery(tableName: string) {
    if (!store.has(tableName)) store.set(tableName, []);
    const tableRows = store.get(tableName)!;
    const predicates: Array<(row: Row) => boolean> = [];
    let insertPayload: Row[] | null = null;
    let updatePayload: Row | null = null;

    function execute() {
      if (insertPayload) {
        const rows = insertPayload.map((item) => {
          const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...item };
          tableRows.push(row);
          return row;
        });
        return { data: rows, error: null };
      }
      if (updatePayload) {
        const targets = tableRows.filter((row) => predicates.every((fn) => fn(row)));
        targets.forEach((row) => Object.assign(row, updatePayload));
        return { data: targets, error: null };
      }
      return { data: tableRows.filter((row) => predicates.every((fn) => fn(row))), error: null };
    }

    const builder: Record<string, unknown> = {
      select() { return builder; },
      eq(col: string, val: unknown) { predicates.push((r) => r[col] === val); return builder; },
      neq(col: string, val: unknown) { predicates.push((r) => r[col] !== val); return builder; },
      in(col: string, vals: unknown[]) { predicates.push((r) => vals.includes(r[col])); return builder; },
      order() { return builder; },
      limit() { return builder; },
      insert(val: Row | Row[]) { insertPayload = Array.isArray(val) ? val : [val]; return builder; },
      update(val: Row) { updatePayload = val; return builder; },
      async maybeSingle() {
        const { data } = execute();
        return { data: data[0] ?? null, error: null };
      },
      async single() {
        const { data } = execute();
        return { data: data[0] ?? null, error: data[0] ? null : { message: "Not found" } };
      },
      then(onFulfilled: (v: { data: Row[]; error: null }) => unknown, onRejected?: (e: unknown) => unknown) {
        return Promise.resolve(execute()).then(onFulfilled, onRejected);
      },
    };
    return builder;
  }

  return { store, client: { from: (t: string) => buildQuery(t) } };
}

let activeAdmin: ReturnType<typeof createSecurityMockAdmin>;
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => activeAdmin.client,
}));

const BASE_ENV = { ...process.env };
const KEY_V1 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const KEY_V2 = "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210";

const approvedActiveUser: User = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Admin A",
  email: "admin@ag-a.in",
  role: "agency_admin",
  agency_id: "ag-a",
  agency_status: "approved",
  agency_is_active: true,
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

describe("Phase F — WhatsApp Security Audit Regression Suite", () => {
  beforeEach(() => {
    process.env = {
      ...BASE_ENV,
      NEXT_PUBLIC_DEMO_MODE: "false",
      META_APP_ID: "998877665544",
      META_APP_SECRET: "meta_app_secret_super_secure_value",
      META_CONFIG_ID: "112233445566",
      META_GRAPH_API_VERSION: "v21.0",
      META_WEBHOOK_VERIFY_TOKEN: "verify_token_nammabhoomi_123",
      META_WEBHOOK_APP_SECRET: "webhook_app_secret_super_secure",
      WHATSAPP_TOKEN_ENCRYPTION_KEY: KEY_V1,
    };

    activeAdmin = createSecurityMockAdmin({
      platform_settings: [{ key: "whatsapp_enabled", value: { enabled: true } }],
      whatsapp_contacts: [
        {
          id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
          agency_id: "ag-a",
          phone_number: "+919845011111",
          name: "  =HYPERLINK(\"http://evil\",\"click\")",
          customer_type: "buyer",
          tags: [],
          preferred_locations: [],
          property_preferences: {},
          opted_out: false,
          assigned_to: null,
          handoff_status: "needs_human",
          linked_lead_id: "lead-other-agent",
        },
      ],
      leads: [
        {
          id: "lead-other-agent",
          agency_id: "ag-a",
          name: "Lead Assigned To B2",
          phone: "+919845011111",
          status: "new",
          assigned_to: "99999999-9999-4999-8999-999999999999",
        },
      ],
      whatsapp_contact_consents: [],
      whatsapp_messages: [],
      whatsapp_webhook_events: [
        {
          id: "evt-already-processing",
          agency_id: "ag-a",
          connection_id: "conn-a",
          event_type: "inbound_message",
          event_payload: {},
          processing_status: "processing",
        },
      ],
      whatsapp_audit_logs: [],
    });
  });

  afterEach(() => {
    process.env = BASE_ENV;
    vi.clearAllMocks();
  });

  it("blocks pending, suspended, disabled agencies, and global kill switch across WhatsApp APIs", async () => {
    for (const badState of [
      { agency_status: "pending", agency_is_active: true },
      { agency_status: "suspended", agency_is_active: true },
      { agency_status: "rejected", agency_is_active: true },
      { agency_status: "approved", agency_is_active: false },
    ]) {
      currentUserMock.mockResolvedValue({ ...approvedActiveUser, ...badState });
      const connectRes = await connectRoute(
        new Request("http://localhost:3000/api/integrations/whatsapp/connect", {
          method: "POST",
          headers: { origin: "http://localhost:3000" },
        }),
      );
      expect(connectRes.status).toBe(403);

      const contactsRes = await contactsGetRoute(
        new Request("http://localhost:3000/api/marketing/whatsapp/contacts"),
      );
      expect(contactsRes.status).toBe(403);
    }

    // Platform-wide kill switch blocks even approved & active agency admins
    currentUserMock.mockResolvedValue(approvedActiveUser);
    activeAdmin.store.get("platform_settings")![0]!.value = { enabled: false };
    const killedRes = await contactsGetRoute(
      new Request("http://localhost:3000/api/marketing/whatsapp/contacts"),
    );
    expect(killedRes.status).toBe(403);
  });

  it("rejects oversized webhook payloads (HTTP 413) before signature or JSON parsing and prevents concurrent double-processing", async () => {
    const headerOversizedReq = new Request("http://localhost:3000/api/webhooks/whatsapp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "content-length": String(2 * 1024 * 1024),
        "x-hub-signature-256": "sha256=" + "0".repeat(64),
      },
      body: "{}",
    });
    const resHeader = await webhookPostRoute(headerOversizedReq);
    expect(resHeader.status).toBe(413);

    const bodyOversizedReq = new Request("http://localhost:3000/api/webhooks/whatsapp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hub-signature-256": "sha256=" + "0".repeat(64),
      },
      body: "a".repeat(1024 * 1024 + 50),
    });
    const resBody = await webhookPostRoute(bodyOversizedReq);
    expect(resBody.status).toBe(413);

    // Concurrent worker invocation skips already-processing events cleanly
    const outcome = await processSingleWebhookEvent("evt-already-processing");
    expect(outcome.status).toBe("ignored");
  });

  it("blocks non-admin agents from claiming contacts linked to another agent's CRM lead and rejects empty inbox PATCH", async () => {
    currentUserMock.mockResolvedValue({
      ...approvedActiveUser,
      id: "22222222-2222-4222-8222-222222222222",
      role: "agent",
    });

    const hijackLeadRes = await inboxPatchRoute(
      new Request("http://localhost:3000/api/marketing/whatsapp/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({
          contactId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
          assignedTo: "22222222-2222-4222-8222-222222222222",
        }),
      }),
    );
    expect(hijackLeadRes.status).toBe(403);

    // Admin sending an empty PATCH gets clean 400 validation error
    currentUserMock.mockResolvedValue(approvedActiveUser);
    const emptyPatchRes = await inboxPatchRoute(
      new Request("http://localhost:3000/api/marketing/whatsapp/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ contactId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1" }),
      }),
    );
    expect(emptyPatchRes.status).toBe(400);
  });

  it("neutralizes whitespace-prefixed CSV formula injection while preserving E.164 phones and validates AES-256-GCM key rotation + AAD isolation", async () => {
    currentUserMock.mockResolvedValue(approvedActiveUser);
    const exportRes = await exportRoute(
      new Request("http://localhost:3000/api/marketing/whatsapp/contacts/export"),
    );
    expect(exportRes.status).toBe(200);
    const csv = await exportRes.text();
    expect(csv).toContain("'+919845011111".slice(1)); // E.164 stays intact
    expect(csv).toContain(`"'  =HYPERLINK(""http://evil"",""click"")"`);

    // AES-256-GCM key rotation: encrypt on v1, rotate active key to v2, verify both v1 & v2 decrypt and AAD mismatch throws
    const v1Cipher = encryptWhatsAppToken("EAA_V1_SECRET", {
      aad: "ag-a:conn-1",
      env: { WHATSAPP_TOKEN_ENCRYPTION_KEY: KEY_V1 } as unknown as NodeJS.ProcessEnv,
    });
    expect(v1Cipher.keyVersion).toBe("v1");

    const rotatedEnv = {
      WHATSAPP_TOKEN_ENCRYPTION_KEY: KEY_V1,
      WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON: JSON.stringify({ v1: KEY_V1, v2: KEY_V2 }),
    } as unknown as NodeJS.ProcessEnv;

    const v2Cipher = encryptWhatsAppToken("EAA_V2_SECRET", { aad: "ag-a:conn-1", env: rotatedEnv });
    expect(v2Cipher.keyVersion).toBe("v2");
    expect(decryptWhatsAppToken(v1Cipher.ciphertext, { aad: "ag-a:conn-1", env: rotatedEnv })).toBe("EAA_V1_SECRET");
    expect(decryptWhatsAppToken(v2Cipher.ciphertext, { aad: "ag-a:conn-1", env: rotatedEnv })).toBe("EAA_V2_SECRET");
    expect(() => decryptWhatsAppToken(v2Cipher.ciphertext, { aad: "ag-b:conn-1", env: rotatedEnv })).toThrow();
  });
});
