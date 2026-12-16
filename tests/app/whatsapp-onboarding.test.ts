import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/db";
import { decryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import { resetWhatsAppRateLimitForTests } from "@/lib/whatsapp/onboarding";
import { POST as connectRoute } from "@/app/api/integrations/whatsapp/connect/route";
import { POST as completeSignupRoute } from "@/app/api/integrations/whatsapp/complete-signup/route";
import { GET as statusGetRoute, PATCH as statusPatchRoute } from "@/app/api/integrations/whatsapp/status/route";
import { POST as disconnectRoute } from "@/app/api/integrations/whatsapp/disconnect/route";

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
    for (const col of cols) {
      out[col] = row[col];
    }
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
        return {
          data: targets.map((row) => projectRow(row, selectCols)),
          error: null,
        };
      }

      return {
        data: filteredRows().map((row) => projectRow(row, selectCols)),
        error: null,
      };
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
      or(expr: string) {
        const clauses = expr.split(",").map((part) => {
          const [col, op, ...rest] = part.split(".");
          return { col: col!, op: op!, val: rest.join(".") };
        });
        predicates.push((row) =>
          clauses.some(({ col, op, val }) => {
            if (op === "eq") return String(row[col] ?? "") === val;
            return false;
          }),
        );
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
        if (!data[0]) {
          return { data: null, error: { message: `Row not found in ${tableName}` } };
        }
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

let activeAdminMock: ReturnType<typeof createStatefulMockAdmin>;
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => activeAdminMock.client,
}));

const BASE_ENV = { ...process.env };
const TEST_ENC_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const agencyAdminA: User = {
  id: "user-admin-a",
  name: "Aditi Rao",
  email: "aditi@agencya.in",
  role: "agency_admin",
  agency_id: "ag-a",
  agency_status: "approved",
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

const agencyAgentA: User = {
  id: "user-agent-a",
  name: "Kiran Agent",
  email: "kiran@agencya.in",
  role: "agent",
  agency_id: "ag-a",
  agency_status: "approved",
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

const agencyAdminB: User = {
  id: "user-admin-b",
  name: "Basavaraj B",
  email: "basavaraj@agencyb.in",
  role: "agency_admin",
  agency_id: "ag-b",
  agency_status: "approved",
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

function makeRequest(path: string, method: string, body?: unknown, origin = "http://localhost:3000") {
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      origin,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

function createMetaFetchMock() {
  const oauthRequestBodies: string[] = [];
  const subscribedCalls: Array<{ wabaId: string; method: string; auth: string }> = [];
  let forceTokenExpiredForPhone: string | null = null;

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || "GET").toUpperCase();
    const authHeader =
      typeof init?.headers === "object" && init.headers !== null && !Array.isArray(init.headers)
        ? String((init.headers as Record<string, string>).Authorization || "")
        : "";

    if (url.endsWith("/oauth/access_token")) {
      const bodyStr = String(init?.body || "");
      oauthRequestBodies.push(bodyStr);
      const params = new URLSearchParams(bodyStr);
      const code = params.get("code");
      if (code === "CODE_AGENCY_A_1") {
        return Response.json({ access_token: "EAA_TOKEN_A_PRIMARY", token_type: "bearer" });
      }
      if (code === "CODE_AGENCY_A_2") {
        return Response.json({ access_token: "EAA_TOKEN_A_SECOND", token_type: "bearer", expires_in: 5184000 });
      }
      if (code === "CODE_AGENCY_B_1") {
        return Response.json({ access_token: "EAA_TOKEN_B_PRIMARY", token_type: "bearer" });
      }
      return Response.json(
        { error: { message: "Invalid authorization code", code: 100 } },
        { status: 400 },
      );
    }

    if (url.includes("/debug_token")) {
      return Response.json({
        data: {
          is_valid: true,
          granular_scopes: [
            { scope: "whatsapp_business_management", target_ids: ["waba_A_111"] },
            { scope: "whatsapp_business_messaging", target_ids: ["waba_A_111"] },
          ],
        },
      });
    }

    if (url.includes("/waba_A_111?")) {
      if (authHeader !== "Bearer EAA_TOKEN_A_PRIMARY") {
        return Response.json({ error: { message: "Unauthorized", code: 190 } }, { status: 401 });
      }
      return Response.json({ id: "waba_A_111", name: "Agency A Properties", account_review_status: "APPROVED" });
    }
    if (url.includes("/waba_A_111/phone_numbers")) {
      return Response.json({
        data: [
          {
            id: "phone_A_111",
            display_phone_number: "+91 98450 11111",
            verified_name: "Bengaluru Homes",
            status: "CONNECTED",
            quality_rating: "GREEN",
            messaging_limit_tier: "TIER_1K",
          },
        ],
      });
    }

    if (url.includes("/waba_A2_333?")) {
      return Response.json({ id: "waba_A2_333", name: "Agency A Rentals", account_review_status: "APPROVED" });
    }
    if (url.includes("/waba_A2_333/phone_numbers")) {
      return Response.json({
        data: [
          {
            id: "phone_A2_333",
            display_phone_number: "+91 98450 33333",
            verified_name: "Bengaluru Rentals",
            status: "CONNECTED",
            quality_rating: "GREEN",
            messaging_limit_tier: "TIER_250",
          },
        ],
      });
    }

    if (url.includes("/waba_B_222?")) {
      if (authHeader !== "Bearer EAA_TOKEN_B_PRIMARY") {
        return Response.json({ error: { message: "Unauthorized", code: 190 } }, { status: 401 });
      }
      return Response.json({ id: "waba_B_222", name: "Agency B Realty", account_review_status: "APPROVED" });
    }
    if (url.includes("/waba_B_222/phone_numbers")) {
      return Response.json({
        data: [
          {
            id: "phone_B_222",
            display_phone_number: "+91 98450 22222",
            verified_name: "Mysuru Estates",
            status: "CONNECTED",
            quality_rating: "GREEN",
            messaging_limit_tier: "TIER_1K",
          },
        ],
      });
    }

    if (url.includes("/subscribed_apps")) {
      const match = url.match(/\/([^/]+)\/subscribed_apps/);
      const wabaId = match?.[1] || "";
      if (method === "POST" || method === "DELETE") {
        subscribedCalls.push({ wabaId, method, auth: authHeader });
        return Response.json({ success: true });
      }
      return Response.json({
        data: [{ whatsapp_business_api_data: { id: "998877665544", name: "NammaBhoomi" } }],
      });
    }

    if (url.includes("/phone_A_111?")) {
      if (forceTokenExpiredForPhone === "phone_A_111") {
        return Response.json(
          { error: { message: "Session has expired", code: 190 } },
          { status: 401 },
        );
      }
      return Response.json({
        id: "phone_A_111",
        display_phone_number: "+91 98450 11111",
        verified_name: "Bengaluru Homes",
        status: "CONNECTED",
        quality_rating: "GREEN",
        messaging_limit_tier: "TIER_1K",
      });
    }

    if (url.includes("/phone_B_222?")) {
      return Response.json({
        id: "phone_B_222",
        display_phone_number: "+91 98450 22222",
        verified_name: "Mysuru Estates",
        status: "CONNECTED",
        quality_rating: "GREEN",
        messaging_limit_tier: "TIER_1K",
      });
    }

    return Response.json({ error: { message: `Unhandled Meta endpoint: ${url}`, code: 100 } }, { status: 404 });
  });

  return {
    fetchMock,
    oauthRequestBodies,
    subscribedCalls,
    setForceTokenExpiredForPhone(phoneId: string | null) {
      forceTokenExpiredForPhone = phoneId;
    },
  };
}

describe("Multi-tenant Meta Embedded Signup v4 integration", () => {
  let metaMock: ReturnType<typeof createMetaFetchMock>;

  beforeEach(() => {
    resetWhatsAppRateLimitForTests();
    process.env = {
      ...BASE_ENV,
      NEXT_PUBLIC_DEMO_MODE: "false",
      META_APP_ID: "998877665544",
      META_APP_SECRET: "meta_app_secret_super_secure_value",
      META_CONFIG_ID: "112233445566",
      META_GRAPH_API_VERSION: "v21.0",
      META_WEBHOOK_VERIFY_TOKEN: "verify_token_nammabhoomi_123",
      META_WEBHOOK_APP_SECRET: "webhook_app_secret_super_secure",
      WHATSAPP_TOKEN_ENCRYPTION_KEY: TEST_ENC_KEY,
      APP_BASE_URL: "https://nammabhoomi.in",
    };

    activeAdminMock = createStatefulMockAdmin({
      platform_settings: [{ key: "whatsapp_enabled", value: { enabled: true } }],
      whatsapp_connections: [],
      whatsapp_campaigns: [],
      whatsapp_job_queue: [],
      whatsapp_audit_logs: [],
    });

    metaMock = createMetaFetchMock();
    vi.stubGlobal("fetch", metaMock.fetchMock);
  });

  afterEach(() => {
    process.env = BASE_ENV;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("enforces authentication, CSRF origin, feature flags, and agency_admin permissions", async () => {
    currentUserMock.mockResolvedValue(undefined);
    const unauthRes = await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}));
    expect(unauthRes.status).toBe(401);

    currentUserMock.mockResolvedValue(agencyAdminA);
    const badOriginRes = await connectRoute(
      makeRequest("/api/integrations/whatsapp/connect", "POST", {}, "https://evil.example"),
    );
    expect(badOriginRes.status).toBe(403);

    // Non-admin agent can read status (without tokens) but cannot trigger onboarding
    currentUserMock.mockResolvedValue(agencyAgentA);
    const agentConnect = await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}));
    expect(agentConnect.status).toBe(403);

    const agentStatus = await statusGetRoute(makeRequest("/api/integrations/whatsapp/status", "GET"));
    expect(agentStatus.status).toBe(200);
    const agentStatusJson = (await agentStatus.json()) as { canManage: boolean };
    expect(agentStatusJson.canManage).toBe(false);

    // Feature-disabled agency is rejected
    currentUserMock.mockResolvedValue({
      ...agencyAdminA,
      features: { ...agencyAdminA.features, whatsapp: false },
    });
    const disabledFeatureRes = await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}));
    expect(disabledFeatureRes.status).toBe(403);
  });

  it("allows two independent agencies to connect their own WABAs through the same Meta app with zero token exposure", async () => {
    // 1. Agency A initiates onboarding and completes signup
    currentUserMock.mockResolvedValue(agencyAdminA);
    const connectARes = await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}));
    expect(connectARes.status).toBe(200);
    const connectAJson = (await connectARes.json()) as {
      onboardingState: string;
      publicConfig: { ready: boolean; appId: string; configId: string; graphApiVersion: string };
    };
    expect(connectAJson.publicConfig).toEqual({
      ready: true,
      appId: "998877665544",
      configId: "112233445566",
      graphApiVersion: "v21.0",
    });

    const completeARes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: connectAJson.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_A_111",
        businessId: "biz_A_999",
        signupEvent: "FINISH",
      }),
    );
    expect(completeARes.status).toBe(200);
    const completeAText = await completeARes.text();
    expect(completeAText).not.toContain("EAA_TOKEN_A_PRIMARY");
    expect(completeAText).not.toContain("encrypted_access_token");
    const completeAJson = JSON.parse(completeAText) as {
      connection: { id: string; agency_id: string; is_primary: boolean; webhook_subscribed: boolean; waba_id: string };
    };
    expect(completeAJson.connection.agency_id).toBe("ag-a");
    expect(completeAJson.connection.is_primary).toBe(true);
    expect(completeAJson.connection.webhook_subscribed).toBe(true);

    // JS SDK code exchange must omit redirect_uri per Meta Embedded Signup v4
    expect(metaMock.oauthRequestBodies[0]).not.toContain("redirect_uri");
    expect(metaMock.subscribedCalls.some((c) => c.wabaId === "waba_A_111" && c.method === "POST")).toBe(true);

    // Verify stored token in DB is encrypted with agency + connection AAD binding
    const dbConnA = activeAdminMock.store.get("whatsapp_connections")?.find((r) => r.id === completeAJson.connection.id);
    expect(dbConnA).toBeDefined();
    expect(String(dbConnA?.encrypted_access_token)).toMatch(/^v1:/);
    expect(
      decryptWhatsAppToken(String(dbConnA?.encrypted_access_token), {
        aad: `ag-a:${completeAJson.connection.id}`,
      }),
    ).toBe("EAA_TOKEN_A_PRIMARY");

    // 2. Agency B connects its own WABA & phone through the exact same Meta app
    currentUserMock.mockResolvedValue(agencyAdminB);
    const connectBRes = await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}));
    expect(connectBRes.status).toBe(200);
    const connectBJson = (await connectBRes.json()) as { onboardingState: string };

    const completeBRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: connectBJson.onboardingState,
        code: "CODE_AGENCY_B_1",
        wabaId: "waba_B_222",
        phoneNumberId: "phone_B_222",
        businessId: "biz_B_888",
        signupEvent: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
      }),
    );
    expect(completeBRes.status).toBe(200);
    const completeBText = await completeBRes.text();
    expect(completeBText).not.toContain("EAA_TOKEN_B_PRIMARY");
    const completeBJson = JSON.parse(completeBText) as {
      connection: { id: string; agency_id: string; is_primary: boolean; waba_id: string };
    };
    expect(completeBJson.connection.agency_id).toBe("ag-b");
    expect(completeBJson.connection.is_primary).toBe(true);

    // Verify Agency A only sees Agency A, Agency B only sees Agency B
    const statusBRes = await statusGetRoute(makeRequest("/api/integrations/whatsapp/status", "GET"));
    const statusBText = await statusBRes.text();
    expect(statusBText).not.toContain("waba_A_111");
    expect(statusBText).not.toContain("EAA_TOKEN_B_PRIMARY");
    const statusBJson = JSON.parse(statusBText) as { connections: Array<{ waba_id: string }> };
    expect(statusBJson.connections.map((c) => c.waba_id)).toEqual(["waba_B_222"]);

    // 3. Agency A adds a second WABA + phone number and switches primary
    currentUserMock.mockResolvedValue(agencyAdminA);
    const connectA2Res = await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}));
    const connectA2Json = (await connectA2Res.json()) as { onboardingState: string };
    const completeA2Res = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: connectA2Json.onboardingState,
        code: "CODE_AGENCY_A_2",
        wabaId: "waba_A2_333",
        phoneNumberId: "phone_A2_333",
        signupEvent: "FINISH",
      }),
    );
    expect(completeA2Res.status).toBe(200);
    const completeA2Json = (await completeA2Res.json()) as { connection: { id: string; is_primary: boolean } };
    expect(completeA2Json.connection.is_primary).toBe(false);

    const setPrimaryRes = await statusPatchRoute(
      makeRequest("/api/integrations/whatsapp/status", "PATCH", { connectionId: completeA2Json.connection.id }),
    );
    expect(setPrimaryRes.status).toBe(200);
    const setPrimaryJson = (await setPrimaryRes.json()) as {
      connections: Array<{ id: string; is_primary: boolean }>;
    };
    expect(setPrimaryJson.connections.find((c) => c.id === completeA2Json.connection.id)?.is_primary).toBe(true);
    expect(setPrimaryJson.connections.find((c) => c.id === completeAJson.connection.id)?.is_primary).toBe(false);

    // Agency B remains primary on its own workspace untouched
    const dbConnB = activeAdminMock.store.get("whatsapp_connections")?.find((r) => r.id === completeBJson.connection.id);
    expect(dbConnB?.is_primary).toBe(true);
  });

  it("blocks cross-agency duplicate WABA/phone claims, state hijacking, and state replay", async () => {
    // Agency A connects WABA A & Phone A
    currentUserMock.mockResolvedValue(agencyAdminA);
    const cA = await (await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}))).json();
    await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: cA.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_A_111",
      }),
    );

    // Replay with exact same onboardingState fails cleanly
    const replayRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: cA.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_A_111",
      }),
    );
    expect(replayRes.status).toBe(409);

    // Agency B attempts to use Agency A's onboardingState -> blocked 403
    currentUserMock.mockResolvedValue(agencyAdminB);
    const hijackRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: cA.onboardingState,
        code: "CODE_AGENCY_B_1",
        wabaId: "waba_B_222",
        phoneNumberId: "phone_B_222",
      }),
    );
    expect(hijackRes.status).toBe(403);

    // Agency B legitimately starts onboarding but tries to claim Agency A's active WABA/Phone -> blocked 409
    const cB = await (await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}))).json();
    const duplicateRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: cB.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_A_111",
      }),
    );
    expect(duplicateRes.status).toBe(409);
    const dupJson = (await duplicateRes.json()) as { error: string };
    expect(dupJson.error).toContain("already connected to another agency");
    expect(dupJson.error).not.toContain("ag-a");
  });

  it("isolates disconnection, queued job cancellation, and live token health refresh per agency", async () => {
    // Connect both Agency A and Agency B
    currentUserMock.mockResolvedValue(agencyAdminA);
    const cA = await (await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}))).json();
    const connA = (
      await (
        await completeSignupRoute(
          makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
            onboardingState: cA.onboardingState,
            code: "CODE_AGENCY_A_1",
            wabaId: "waba_A_111",
            phoneNumberId: "phone_A_111",
          }),
        )
      ).json()
    ).connection as { id: string };

    currentUserMock.mockResolvedValue(agencyAdminB);
    const cB = await (await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}))).json();
    const connB = (
      await (
        await completeSignupRoute(
          makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
            onboardingState: cB.onboardingState,
            code: "CODE_AGENCY_B_1",
            wabaId: "waba_B_222",
            phoneNumberId: "phone_B_222",
          }),
        )
      ).json()
    ).connection as { id: string };

    // Seed queued jobs & campaigns for both A and B
    activeAdminMock.store.get("whatsapp_job_queue")!.push(
      { id: "job-a", agency_id: "ag-a", connection_id: connA.id, status: "queued", last_error: "" },
      { id: "job-b", agency_id: "ag-b", connection_id: connB.id, status: "queued", last_error: "" },
    );
    activeAdminMock.store.get("whatsapp_campaigns")!.push(
      { id: "camp-a", agency_id: "ag-a", connection_id: connA.id, campaign_status: "queued" },
      { id: "camp-b", agency_id: "ag-b", connection_id: connB.id, campaign_status: "queued" },
    );

    // Agency A tries to disconnect Agency B's connection -> 404, Agency B untouched
    currentUserMock.mockResolvedValue(agencyAdminA);
    const crossDisconnect = await disconnectRoute(
      makeRequest("/api/integrations/whatsapp/disconnect", "POST", { connectionId: connB.id }),
    );
    expect(crossDisconnect.status).toBe(404);

    // Live health refresh detects expired token for Agency A only
    metaMock.setForceTokenExpiredForPhone("phone_A_111");
    const refreshA = await statusGetRoute(makeRequest("/api/integrations/whatsapp/status?refresh=1", "GET"));
    expect(refreshA.status).toBe(200);
    const refreshAJson = (await refreshA.json()) as {
      connections: Array<{ connection_status: string }>;
    };
    expect(refreshAJson.connections[0]?.connection_status).toBe("token_expired");

    // Agency B remains healthy
    currentUserMock.mockResolvedValue(agencyAdminB);
    const refreshB = await statusGetRoute(makeRequest("/api/integrations/whatsapp/status?refresh=1", "GET"));
    const refreshBJson = (await refreshB.json()) as {
      connections: Array<{ connection_status: string; webhook_subscribed: boolean }>;
    };
    expect(refreshBJson.connections[0]?.connection_status).toBe("connected");
    expect(refreshBJson.connections[0]?.webhook_subscribed).toBe(true);

    // Agency A disconnects its connection; Agency B's jobs, campaigns, and token remain intact
    currentUserMock.mockResolvedValue(agencyAdminA);
    const disconnectARes = await disconnectRoute(
      makeRequest("/api/integrations/whatsapp/disconnect", "POST", { connectionId: connA.id }),
    );
    expect(disconnectARes.status).toBe(200);

    const dbConnA = activeAdminMock.store.get("whatsapp_connections")?.find((r) => r.id === connA.id);
    const dbConnB = activeAdminMock.store.get("whatsapp_connections")?.find((r) => r.id === connB.id);
    expect(dbConnA?.connection_status).toBe("disconnected");
    expect(dbConnA?.encrypted_access_token).toBe("");
    expect(dbConnB?.connection_status).toBe("connected");
    expect(String(dbConnB?.encrypted_access_token)).toMatch(/^v1:/);

    expect(activeAdminMock.store.get("whatsapp_job_queue")?.find((r) => r.id === "job-a")?.status).toBe("cancelled");
    expect(activeAdminMock.store.get("whatsapp_job_queue")?.find((r) => r.id === "job-b")?.status).toBe("queued");
    expect(activeAdminMock.store.get("whatsapp_campaigns")?.find((r) => r.id === "camp-a")?.campaign_status).toBe("paused");
    expect(activeAdminMock.store.get("whatsapp_campaigns")?.find((r) => r.id === "camp-b")?.campaign_status).toBe("queued");
  });

  it("rejects missing WABA or phone number IDs without creating a connection, while accepting coexistence FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING with valid IDs", async () => {
    currentUserMock.mockResolvedValue(agencyAdminA);
    const connectJson = (
      await (await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}))).json()
    ) as { onboardingState: string };

    const missingWabaRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: connectJson.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "",
        phoneNumberId: "phone_A_111",
        signupEvent: "FINISH",
      }),
    );
    expect(missingWabaRes.status).toBe(400);
    expect(activeAdminMock.store.get("whatsapp_connections")?.length ?? 0).toBe(0);

    const missingPhoneRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: connectJson.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "waba_A_111",
        phoneNumberId: "",
        signupEvent: "FINISH_ONLY_WABA",
      }),
    );
    expect(missingPhoneRes.status).toBe(400);
    expect(activeAdminMock.store.get("whatsapp_connections")?.length ?? 0).toBe(0);

    const coexistenceRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: connectJson.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_A_111",
        businessId: "biz_A_999",
        signupEvent: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
      }),
    );
    expect(coexistenceRes.status).toBe(200);
    const coexistenceJson = (await coexistenceRes.json()) as {
      connection: { waba_id: string; phone_number_id: string; agency_id: string };
    };
    expect(coexistenceJson.connection.agency_id).toBe("ag-a");
    expect(coexistenceJson.connection.waba_id).toBe("waba_A_111");
    expect(coexistenceJson.connection.phone_number_id).toBe("phone_A_111");
  });

  it("distinguishes missing code, rejected code exchange, and failed WABA/phone ownership checks in backend diagnostics", async () => {
    currentUserMock.mockResolvedValue(agencyAdminA);

    // 1. Missing authorization code
    const c1 = (await (await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}))).json()) as {
      onboardingState: string;
    };
    const missingCodeRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: c1.onboardingState,
        code: "",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_A_111",
      }),
    );
    expect(missingCodeRes.status).toBe(400);
    const missingCodeJson = (await missingCodeRes.json()) as { error: string };
    expect(missingCodeJson.error).toContain("did not return an authorization code");

    // 2. Backend received WABA ID, but Meta rejected authorization code exchange
    const invalidCodeRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: c1.onboardingState,
        code: "INVALID_CODE_99999999",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_A_111",
      }),
    );
    expect(invalidCodeRes.status).toBe(400);
    const invalidCodeJson = (await invalidCodeRes.json()) as { error: string };
    expect(invalidCodeJson.error).toContain("Meta rejected the authorization code exchange");
    expect(
      activeAdminMock.store
        .get("whatsapp_audit_logs")
        ?.some((r) => r.event_type === "whatsapp.code_exchange_failed"),
    ).toBe(true);

    // 3. Code exchange succeeded, but phone number verification against WABA failed
    const c2 = (await (await connectRoute(makeRequest("/api/integrations/whatsapp/connect", "POST", {}))).json()) as {
      onboardingState: string;
    };
    const ownershipFailRes = await completeSignupRoute(
      makeRequest("/api/integrations/whatsapp/complete-signup", "POST", {
        onboardingState: c2.onboardingState,
        code: "CODE_AGENCY_A_1",
        wabaId: "waba_A_111",
        phoneNumberId: "phone_WRONG_999",
      }),
    );
    expect(ownershipFailRes.status).toBe(403);
    const ownershipFailJson = (await ownershipFailRes.json()) as { error: string };
    expect(ownershipFailJson.error).toContain("ownership verification failed");
    expect(
      activeAdminMock.store
        .get("whatsapp_audit_logs")
        ?.some((r) => r.event_type === "whatsapp.ownership_verification_failed"),
    ).toBe(true);
  });
});
