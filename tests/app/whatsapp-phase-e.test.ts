import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/db";
import { encryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import {
  GET as contactsGetRoute,
  PATCH as contactsPatchRoute,
  POST as contactsPostRoute,
} from "@/app/api/marketing/whatsapp/contacts/route";
import { POST as importRoute } from "@/app/api/marketing/whatsapp/contacts/import/route";
import { GET as exportRoute } from "@/app/api/marketing/whatsapp/contacts/export/route";
import { POST as consentRoute } from "@/app/api/marketing/whatsapp/contacts/consent/route";
import { GET as templatesGetRoute, POST as templatesPostRoute } from "@/app/api/marketing/whatsapp/templates/route";
import { GET as inboxGetRoute, PATCH as inboxPatchRoute } from "@/app/api/marketing/whatsapp/inbox/route";

vi.mock("server-only", () => ({}));

const currentUserMock = vi.fn<() => Promise<User | undefined>>();
vi.mock("@/lib/auth", () => ({
  currentUser: () => currentUserMock(),
}));

type Row = Record<string, unknown>;

function createStatefulMockAdmin(initialTables: Record<string, Row[]>) {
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

    function execute(): { data: Row[]; error: null } {
      if (insertPayload) {
        const inserted = insertPayload.map((item) => {
          const row: Row = {
            id: item.id ?? crypto.randomUUID(),
            created_at: item.created_at ?? new Date().toISOString(),
            updated_at: item.updated_at ?? new Date().toISOString(),
            tags: [],
            preferred_locations: [],
            property_preferences: {},
            budget_min: null,
            budget_max: null,
            opted_out: false,
            opted_out_at: null,
            linked_lead_id: null,
            assigned_to: null,
            handoff_status: "none",
            handoff_requested_at: null,
            handoff_resolved_at: null,
            ...item,
          };
          tableRows.push(row);
          return projectRow(row, selectCols);
        });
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
        const { data } = execute();
        return { data: data[0] ?? null, error: null };
      },
      async single() {
        const { data } = execute();
        if (!data[0]) return { data: null, error: { message: `Row not found in ${tableName}` } };
        return { data: data[0], error: null };
      },
      then(onFulfilled: (v: { data: Row[]; error: null }) => unknown, onRejected?: (e: unknown) => unknown) {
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

let activeAdmin: ReturnType<typeof createStatefulMockAdmin>;
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => activeAdmin.client,
}));

const BASE_ENV = { ...process.env };
const TEST_ENC_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const adminA: User = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Aditi Admin A",
  email: "aditi@agencya.in",
  role: "agency_admin",
  agency_id: "ag-a",
  agency_status: "approved",
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

const agentA: User = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Kiran Agent A",
  email: "kiran@agencya.in",
  role: "agent",
  agency_id: "ag-a",
  agency_status: "approved",
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

const agentA2Id = "33333333-3333-4333-8333-333333333333";

const adminB: User = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Basavaraj Admin B",
  email: "basavaraj@agencyb.in",
  role: "agency_admin",
  agency_id: "ag-b",
  agency_status: "approved",
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

const CONN_A1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const CONN_A2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const CONN_B1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";

function req(path: string, method: string, body?: unknown) {
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      origin: "http://localhost:3000",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Phase E — Multi-tenant WhatsApp Contacts, Consent, Templates & Inbox", () => {
  beforeEach(() => {
    process.env = {
      ...BASE_ENV,
      NEXT_PUBLIC_DEMO_MODE: "false",
      META_APP_ID: "998877665544",
      META_APP_SECRET: "meta_app_secret_super_secure_value",
      META_CONFIG_ID: "112233445566",
      META_GRAPH_API_VERSION: "v21.0",
      META_WEBHOOK_VERIFY_TOKEN: "verify_token_nammabhoomi_123",
      WHATSAPP_TOKEN_ENCRYPTION_KEY: TEST_ENC_KEY,
      APP_BASE_URL: "https://nammabhoomi.in",
    };

    const encA1 = encryptWhatsAppToken("EAA_SECRET_TOKEN_A1", { aad: `ag-a:${CONN_A1}` }).ciphertext;
    const encA2 = encryptWhatsAppToken("EAA_SECRET_TOKEN_A2", { aad: `ag-a:${CONN_A2}` }).ciphertext;
    const encB1 = encryptWhatsAppToken("EAA_SECRET_TOKEN_B1", { aad: `ag-b:${CONN_B1}` }).ciphertext;

    activeAdmin = createStatefulMockAdmin({
      platform_settings: [{ key: "whatsapp_enabled", value: { enabled: true } }],
      profiles: [
        { id: adminA.id, name: adminA.name, role: "agency_admin", agency_id: "ag-a", is_active: true },
        { id: agentA.id, name: agentA.name, role: "agent", agency_id: "ag-a", is_active: true },
        { id: agentA2Id, name: "Meera Agent A2", role: "agent", agency_id: "ag-a", is_active: true },
        { id: adminB.id, name: adminB.name, role: "agency_admin", agency_id: "ag-b", is_active: true },
      ],
      leads: [
        {
          id: "lead-a-1",
          agency_id: "ag-a",
          name: "Rohan CRM A",
          phone: "09845011223",
          intent: "buy",
          status: "new",
          requirements: "3BHK Whitefield",
          assigned_to: agentA.id,
        },
        {
          id: "lead-b-1",
          agency_id: "ag-b",
          name: "Suresh CRM B",
          phone: "+91 98450 99001",
          intent: "rent",
          status: "contacted",
          requirements: "Office Mysuru",
          assigned_to: adminB.id,
        },
      ],
      whatsapp_connections: [
        {
          id: CONN_A1,
          agency_id: "ag-a",
          is_primary: true,
          waba_id: "waba_A_1",
          phone_number_id: "phone_A_1",
          display_phone_number: "+91 98450 11111",
          verified_name: "Bengaluru Sales",
          connection_status: "connected",
          encrypted_access_token: encA1,
        },
        {
          id: CONN_A2,
          agency_id: "ag-a",
          is_primary: false,
          waba_id: "waba_A_2",
          phone_number_id: "phone_A_2",
          display_phone_number: "+91 98450 22222",
          verified_name: "Bengaluru Rentals",
          connection_status: "connected",
          encrypted_access_token: encA2,
        },
        {
          id: CONN_B1,
          agency_id: "ag-b",
          is_primary: true,
          waba_id: "waba_B_1",
          phone_number_id: "phone_B_1",
          display_phone_number: "+91 98450 33333",
          verified_name: "Mysuru Realty",
          connection_status: "connected",
          encrypted_access_token: encB1,
        },
      ],
      whatsapp_contacts: [],
      whatsapp_contact_consents: [],
      whatsapp_campaign_recipients: [],
      whatsapp_templates: [],
      whatsapp_messages: [],
      whatsapp_audit_logs: [],
    });
  });

  afterEach(() => {
    process.env = BASE_ENV;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("enforces contact isolation, CRM lead reuse, CSV no-auto-consent import, segmentation, opt-out suppression, and CSV export isolation", async () => {
    // 1. Agency A adds a contact matching CRM lead phone 09845011223 -> normalized +919845011223 & linked to lead-a-1
    currentUserMock.mockResolvedValue(adminA);
    const createARes = await contactsPostRoute(
      req("/api/marketing/whatsapp/contacts", "POST", {
        name: "Rohan Buyer",
        phone: "09845011223",
        customer_type: "buyer",
        tags: ["vip"],
        preferred_locations: ["Whitefield"],
        budget_min: 7000000,
        budget_max: 11000000,
        property_type: "Apartment",
        bedrooms: 3,
      }),
    );
    expect(createARes.status).toBe(200);
    const contactA = (await createARes.json()).contact as { id: string; phone_number: string; linked_lead_id: string };
    expect(contactA.phone_number).toBe("+919845011223");
    expect(contactA.linked_lead_id).toBe("lead-a-1");

    // Duplicate phone in same agency returns 409
    const dupARes = await contactsPostRoute(
      req("/api/marketing/whatsapp/contacts", "POST", {
        name: "Duplicate Rohan",
        phone: "+91 98450 11223",
        customer_type: "buyer",
      }),
    );
    expect(dupARes.status).toBe(409);

    // 2. CSV import preview & commit imports valid new rows, skips duplicate, AND creates ZERO consent rows
    const csv = [
      "name,phone,customer_type,preferred_locations,budget_min,budget_max,property_type,bedrooms,consent",
      "Ananya CSV,+91 98450 55555,buyer,Indiranagar,5000000,9000000,Apartment,2,YES",
      "Rohan Duplicate,9845011223,buyer,Whitefield,,,,",
      "Bad Phone,123,tenant,,,,,",
    ].join("\n");

    const previewRes = await importRoute(
      req("/api/marketing/whatsapp/contacts/import", "POST", { mode: "preview", csvText: csv }),
    );
    expect(previewRes.status).toBe(200);
    const previewJson = await previewRes.json();
    expect(previewJson.summary).toEqual({
      totalRows: 3,
      validCount: 1,
      duplicateCount: 1,
      invalidCount: 1,
      consentGrantedCount: 0,
    });

    const commitRes = await importRoute(
      req("/api/marketing/whatsapp/contacts/import", "POST", { mode: "commit", csvText: csv }),
    );
    expect(commitRes.status).toBe(200);
    expect(activeAdmin.store.get("whatsapp_contact_consents")).toHaveLength(0);

    // 3. Grant explicit marketing consent ONLY to Rohan (Ananya CSV remains ineligible)
    const missingEvidence = await consentRoute(
      req("/api/marketing/whatsapp/contacts/consent", "POST", {
        contactId: contactA.id,
        purpose: "property_marketing",
        action: "grant",
        consentSource: "web_form",
        evidenceReference: "",
      }),
    );
    expect(missingEvidence.status).toBe(400);

    const grantRes = await consentRoute(
      req("/api/marketing/whatsapp/contacts/consent", "POST", {
        contactId: contactA.id,
        purpose: "property_marketing",
        action: "grant",
        consentSource: "web_form",
        consentTextVersion: "v2",
        evidenceReference: "Enquiry form #lead-a-1",
      }),
    );
    expect(grantRes.status).toBe(200);

    // Audience segmentation returns ONLY Rohan (eligible + property_marketing granted)
    const segmentRes = await contactsGetRoute(
      req(
        "/api/marketing/whatsapp/contacts?segment=1&consentPurpose=property_marketing&customerType=buyer",
        "GET",
      ),
    );
    const segmentJson = await segmentRes.json();
    expect(segmentJson.matchedAttributeCount).toBe(2); // Rohan + Ananya CSV
    expect(segmentJson.eligibleCount).toBe(1); // Only Rohan
    expect(segmentJson.excludedMissingConsentCount).toBe(1);

    // 4. Agency B creates its own contact (even with same phone!) & cannot access or mutate Agency A contacts
    currentUserMock.mockResolvedValue(adminB);
    const createBRes = await contactsPostRoute(
      req("/api/marketing/whatsapp/contacts", "POST", {
        name: "B Secret Client",
        phone: "+91 98450 11223",
        customer_type: "landlord",
      }),
    );
    expect(createBRes.status).toBe(200);

    const crossEditRes = await contactsPatchRoute(
      req("/api/marketing/whatsapp/contacts", "PATCH", {
        id: contactA.id,
        name: "Hijack",
        phone: "+91 98450 11223",
        customer_type: "buyer",
      }),
    );
    expect(crossEditRes.status).toBe(404);

    const crossConsentRes = await consentRoute(
      req("/api/marketing/whatsapp/contacts/consent", "POST", {
        contactId: contactA.id,
        purpose: "property_marketing",
        action: "grant",
        consentSource: "admin_recorded",
        evidenceReference: "tamper",
      }),
    );
    expect(crossConsentRes.status).toBe(404);

    // Agency B CSV export must NEVER contain Agency A contacts
    const exportBRes = await exportRoute(req("/api/marketing/whatsapp/contacts/export", "GET"));
    expect(exportBRes.status).toBe(200);
    const csvB = await exportBRes.text();
    expect(csvB).toContain("B Secret Client");
    expect(csvB).not.toContain("Ananya CSV");
    expect(csvB).not.toContain("Rohan Buyer");

    // 5. Revoking Agency A consent immediately suppresses & excludes Rohan from segments without touching Agency B
    currentUserMock.mockResolvedValue(adminA);
    activeAdmin.store.get("whatsapp_campaign_recipients")!.push({
      id: "rec-a-1",
      agency_id: "ag-a",
      campaign_id: "camp-1",
      contact_id: contactA.id,
      recipient_status: "queued",
    });

    const revokeRes = await consentRoute(
      req("/api/marketing/whatsapp/contacts/consent", "POST", {
        contactId: contactA.id,
        purpose: "property_marketing",
        action: "revoke",
        evidenceReference: "Requested STOP via dashboard",
      }),
    );
    expect(revokeRes.status).toBe(200);

    const segAfterRevoke = await (
      await contactsGetRoute(
        req("/api/marketing/whatsapp/contacts?segment=1&consentPurpose=property_marketing", "GET"),
      )
    ).json();
    expect(segAfterRevoke.eligibleCount).toBe(0);
    expect(segAfterRevoke.excludedOptedOutCount).toBe(1);
    expect(activeAdmin.store.get("whatsapp_campaign_recipients")![0]?.recipient_status).toBe("skipped");

    // Verify re-granting after STOP requires explicit reoptInConfirmed flag
    const regrantWithoutConfirm = await consentRoute(
      req("/api/marketing/whatsapp/contacts/consent", "POST", {
        contactId: contactA.id,
        purpose: "property_marketing",
        action: "grant",
        consentSource: "whatsapp_opt_in",
        evidenceReference: "Customer replied OPTIN",
      }),
    );
    expect(regrantWithoutConfirm.status).toBe(409);
  });

  it("isolates Meta template sync and submission per agency and connection, and never falsely marks pending templates as approved", async () => {
    const metaFetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || "GET").toUpperCase();
      const auth =
        typeof init?.headers === "object" && init.headers !== null && !Array.isArray(init.headers)
          ? String((init.headers as Record<string, string>).Authorization || "")
          : "";

      if (url.includes("/waba_A_1/message_templates") && method === "GET") {
        expect(auth).toBe("Bearer EAA_SECRET_TOKEN_A1");
        return Response.json({
          data: [
            {
              id: "tpl_meta_a1",
              name: "whitefield_launch",
              category: "MARKETING",
              language: "en_IN",
              status: "APPROVED",
              components: [{ type: "BODY", text: "Hi {{1}}, new flat in {{2}}." }],
            },
            {
              id: "tpl_meta_a2",
              name: "rejected_offer",
              category: "MARKETING",
              language: "en_US",
              status: "REJECTED",
              rejected_reason: "PROMOTIONAL_LANGUAGE",
              components: [{ type: "BODY", text: "Buy now!" }],
            },
          ],
        });
      }

      if (url.includes("/waba_A_2/message_templates") && method === "POST") {
        expect(auth).toBe("Bearer EAA_SECRET_TOKEN_A2");
        return Response.json({ id: "tpl_meta_sub_1", status: "PENDING", category: "UTILITY" });
      }

      if (url.includes("/waba_B_1/message_templates") && method === "GET") {
        expect(auth).toBe("Bearer EAA_SECRET_TOKEN_B1");
        return Response.json({
          data: [
            {
              id: "tpl_meta_b1",
              name: "mysuru_plot_alert",
              category: "MARKETING",
              language: "kn",
              status: "APPROVED",
              components: [{ type: "BODY", text: "ನಮಸ್ಕಾರ {{1}}" }],
            },
          ],
        });
      }

      return Response.json({ error: { message: "Unexpected Graph URL", code: 100 } }, { status: 400 });
    });
    vi.stubGlobal("fetch", metaFetchMock);

    // Non-admin agent cannot sync or submit templates
    currentUserMock.mockResolvedValue(agentA);
    const agentSyncRes = await templatesPostRoute(
      req("/api/marketing/whatsapp/templates", "POST", { action: "sync", connectionId: CONN_A1 }),
    );
    expect(agentSyncRes.status).toBe(403);

    // Agency A syncs Connection A1 and submits template on Connection A2
    currentUserMock.mockResolvedValue(adminA);
    const syncA1Res = await templatesPostRoute(
      req("/api/marketing/whatsapp/templates", "POST", { action: "sync", connectionId: CONN_A1 }),
    );
    expect(syncA1Res.status).toBe(200);
    const syncA1Text = await syncA1Res.text();
    expect(syncA1Text).not.toContain("EAA_SECRET_TOKEN_A1");
    expect(syncA1Text).not.toContain("encrypted_access_token");

    const submitA2Res = await templatesPostRoute(
      req("/api/marketing/whatsapp/templates", "POST", {
        action: "submit",
        connectionId: CONN_A2,
        templateName: "site_visit_reminder",
        category: "UTILITY",
        language: "en_IN",
        bodyText: "Reminder for {{1}} site visit tomorrow.",
        bodyExamples: ["Ananya"],
      }),
    );
    expect(submitA2Res.status).toBe(200);
    const submitA2Json = await submitA2Res.json();
    expect(submitA2Json.template.approval_status).toBe("PENDING");

    // Agency A cannot sync or submit against Agency B's connection
    const crossSyncRes = await templatesPostRoute(
      req("/api/marketing/whatsapp/templates", "POST", { action: "sync", connectionId: CONN_B1 }),
    );
    expect(crossSyncRes.status).toBe(404);

    // Agency B syncs Connection B1 and only sees Agency B templates
    currentUserMock.mockResolvedValue(adminB);
    await templatesPostRoute(
      req("/api/marketing/whatsapp/templates", "POST", { action: "sync", connectionId: CONN_B1 }),
    );
    const listBRes = await templatesGetRoute(req("/api/marketing/whatsapp/templates", "GET"));
    const listBText = await listBRes.text();
    expect(listBText).toContain("mysuru_plot_alert");
    expect(listBText).not.toContain("whitefield_launch");
    expect(listBText).not.toContain("EAA_SECRET_TOKEN_B1");
  });

  it("enforces privacy-aware inbox isolation, CRM agent handoff permissions, and cross-agency assignee blocking", async () => {
    const contactAId = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
    const contactBId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";

    activeAdmin.store.get("whatsapp_contacts")!.push(
      {
        id: contactAId,
        agency_id: "ag-a",
        phone_number: "+919845077001",
        name: "Divya A",
        customer_type: "buyer",
        preferred_locations: ["Yelahanka"],
        handoff_status: "needs_human",
        assigned_to: null,
        linked_lead_id: null,
        opted_out: false,
      },
      {
        id: contactBId,
        agency_id: "ag-b",
        phone_number: "+919845077002",
        name: "Vikram B",
        customer_type: "tenant",
        preferred_locations: ["Mysuru"],
        handoff_status: "needs_human",
        assigned_to: null,
        linked_lead_id: null,
        opted_out: false,
      },
    );

    activeAdmin.store.get("whatsapp_messages")!.push(
      {
        id: "msg-in-a",
        agency_id: "ag-a",
        connection_id: CONN_A1,
        contact_id: contactAId,
        direction: "inbound",
        message_type: "text",
        template_name: "",
        content_metadata: { has_text: true, char_count: 34, opt_out_detected: false },
        delivery_status: "received",
        received_at: new Date().toISOString(),
      },
      {
        id: "msg-in-b",
        agency_id: "ag-b",
        connection_id: CONN_B1,
        contact_id: contactBId,
        direction: "inbound",
        message_type: "text",
        template_name: "",
        content_metadata: { has_text: true, char_count: 19, opt_out_detected: false },
        delivery_status: "received",
        received_at: new Date().toISOString(),
      },
    );

    // Agency B cannot list or inspect Agency A conversations
    currentUserMock.mockResolvedValue(adminB);
    const inboxBRes = await inboxGetRoute(req("/api/marketing/whatsapp/inbox", "GET"));
    const inboxBText = await inboxBRes.text();
    expect(inboxBText).toContain("Vikram B");
    expect(inboxBText).not.toContain("Divya A");

    const crossDetail = await inboxGetRoute(
      req(`/api/marketing/whatsapp/inbox?contactId=${contactAId}`, "GET"),
    );
    expect(crossDetail.status).toBe(404);

    // Agent A cannot assign a conversation to someone else (agentA2Id) or an Agency B staff member (adminB.id)
    currentUserMock.mockResolvedValue(agentA);
    const assignOtherAgent = await inboxPatchRoute(
      req("/api/marketing/whatsapp/inbox", "PATCH", {
        contactId: contactAId,
        assignedTo: agentA2Id,
      }),
    );
    expect(assignOtherAgent.status).toBe(403);

    // Agent A CAN claim unassigned conversation and create linked CRM lead
    const claimRes = await inboxPatchRoute(
      req("/api/marketing/whatsapp/inbox", "PATCH", {
        contactId: contactAId,
        assignedTo: agentA.id,
        createLeadIfMissing: true,
      }),
    );
    expect(claimRes.status).toBe(200);
    const claimJson = await claimRes.json();
    expect(claimJson.contact.assigned_to).toBe(agentA.id);
    expect(claimJson.contact.handoff_status).toBe("assigned");
    expect(claimJson.contact.linked_lead_id).toBeTruthy();

    // Admin A cannot assign an Agency B staff UUID (403)
    currentUserMock.mockResolvedValue(adminA);
    const crossAssign = await inboxPatchRoute(
      req("/api/marketing/whatsapp/inbox", "PATCH", {
        contactId: contactAId,
        assignedTo: adminB.id,
      }),
    );
    expect(crossAssign.status).toBe(403);

    // Admin A CAN reassign to Agent A2 and mark human handoff resolved
    const reassignRes = await inboxPatchRoute(
      req("/api/marketing/whatsapp/inbox", "PATCH", {
        contactId: contactAId,
        assignedTo: agentA2Id,
        handoffStatus: "resolved",
      }),
    );
    expect(reassignRes.status).toBe(200);
    const reassignJson = await reassignRes.json();
    expect(reassignJson.contact.assigned_to).toBe(agentA2Id);
    expect(reassignJson.contact.handoff_status).toBe("resolved");
  });
});
