import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/db";
import {
  buildEmbeddedSignupEventKey,
  buildSafeSignupDiagnostic,
  isTrustedMetaOrigin,
  MISSING_FINISH_EVENT_ERROR,
  MISSING_WABA_ON_FINISH_ERROR,
  parseEmbeddedSignupMessage,
} from "@/lib/whatsapp/embedded-signup-events";

const { currentUserMock } = vi.hoisted(() => ({
  currentUserMock: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({
  currentUser: currentUserMock,
  requireAgencyFeature: vi.fn(),
}));

const store = new Map<string, Array<Record<string, unknown>>>([
  ["platform_settings", [{ key: "whatsapp_enabled", value: { enabled: true } }]],
  ["whatsapp_connections", []],
  ["whatsapp_audit_logs", []],
]);

function makeAdminMock() {
  return {
    from: (table: string) => {
      if (!store.has(table)) store.set(table, []);
      const rows = store.get(table)!;
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          filters.push((r) => r[col] === val);
          return chain;
        },
        maybeSingle: async () => {
          const hit = rows.find((r) => filters.every((fn) => fn(r))) || null;
          return { data: hit, error: null };
        },
        insert: async (payload: Record<string, unknown>) => {
          const record = { id: `audit-${rows.length + 1}`, ...payload };
          rows.push(record);
          return { data: record, error: null };
        },
      };
      return chain;
    },
  };
}

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => makeAdminMock(),
}));

import { POST as connectRoute } from "@/app/api/integrations/whatsapp/connect/route";
import { POST as diagnosticRoute } from "@/app/api/integrations/whatsapp/diagnostic/route";

const BASE_ENV = { ...process.env };
const TEST_ENC_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const agencyAdmin: User = {
  id: "u-diag-1",
  name: "Rohan",
  email: "rohan@realty.in",
  role: "agency_admin",
  agency_id: "ag-diag-1",
  agency_status: "approved",
  agency_is_active: true,
  features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: false },
};

beforeEach(() => {
  process.env = {
    ...BASE_ENV,
    NEXT_PUBLIC_DEMO_MODE: "false",
    META_APP_ID: "1955724508789766",
    META_APP_SECRET: "test_meta_app_secret_12345",
    META_CONFIG_ID: "1096893120030689",
    META_GRAPH_API_VERSION: "v25.0",
    META_WEBHOOK_VERIFY_TOKEN: "verify_token_123456",
    WHATSAPP_TOKEN_ENCRYPTION_KEY: TEST_ENC_KEY,
  };
  store.set("platform_settings", [{ key: "whatsapp_enabled", value: { enabled: true } }]);
  store.set("whatsapp_audit_logs", []);
  currentUserMock.mockResolvedValue(agencyAdmin);
});

afterEach(() => {
  process.env = { ...BASE_ENV };
  vi.clearAllMocks();
});

describe("WhatsApp Embedded Signup event parsing & origin validation", () => {
  it("parses successful FINISH and extracts wabaId, phoneNumberId, and businessId", () => {
    const parsed = parseEmbeddedSignupMessage(
      JSON.stringify({
        type: "WA_EMBEDDED_SIGNUP",
        event: "FINISH",
        data: {
          waba_id: "123456789012345",
          phone_number_id: "987654321098765",
          business_id: "555666777888999",
        },
      }),
    );

    expect(parsed).toEqual({
      type: "WA_EMBEDDED_SIGNUP",
      event: "FINISH",
      wabaId: "123456789012345",
      phoneNumberId: "987654321098765",
      businessId: "555666777888999",
      currentStep: "",
      errorMessage: "",
      presentDataKeys: ["business_id", "phone_number_id", "waba_id"],
    });

    // Also supports upgraded Messaging Account array format (messaging_account_ids)
    const upgraded = parseEmbeddedSignupMessage(
      JSON.stringify({
        type: "WA_EMBEDDED_SIGNUP",
        event: "FINISH",
        data: {
          messaging_account_ids: ["999888777666555"],
          phone_number_id: "111222333444555",
          business_id: "444333222111000",
        },
      }),
    );
    expect(upgraded?.wabaId).toBe("999888777666555");
    expect(upgraded?.phoneNumberId).toBe("111222333444555");
    expect(upgraded?.businessId).toBe("444333222111000");
  });

  it("handles FINISH with missing WABA ID and builds safe diagnostic without secrets", () => {
    const parsed = parseEmbeddedSignupMessage(
      JSON.stringify({
        type: "WA_EMBEDDED_SIGNUP",
        event: "FINISH",
        data: {
          phone_number_id: "987654321098765",
          code: "SHOULD_NEVER_BE_LOGGED",
        },
      }),
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.wabaId).toBe("");
    const diag = buildSafeSignupDiagnostic(parsed!);
    expect(diag).toEqual({
      eventType: "WA_EMBEDDED_SIGNUP",
      eventName: "FINISH",
      hasWabaId: false,
      hasPhoneNumberId: true,
      hasBusinessId: false,
      presentDataKeys: ["phone_number_id"],
    });
    expect(JSON.stringify(diag)).not.toContain("SHOULD_NEVER_BE_LOGGED");
    expect(MISSING_WABA_ON_FINISH_ERROR).toContain("WhatsApp Embedded Signup");
    expect(MISSING_FINISH_EVENT_ERROR).toBe("Meta login succeeded, but WhatsApp account selection was not completed.");
  });

  it("handles CANCEL and ERROR events safely", () => {
    const cancelled = parseEmbeddedSignupMessage(
      JSON.stringify({
        type: "WA_EMBEDDED_SIGNUP",
        event: "CANCEL",
        data: { current_step: "PHONE_NUMBER_VERIFICATION" },
      }),
    );
    expect(cancelled).toMatchObject({
      type: "WA_EMBEDDED_SIGNUP",
      event: "CANCEL",
      currentStep: "PHONE_NUMBER_VERIFICATION",
      wabaId: "",
      phoneNumberId: "",
    });
    expect(buildSafeSignupDiagnostic(cancelled!)).toEqual({
      eventType: "WA_EMBEDDED_SIGNUP",
      eventName: "CANCEL",
      hasWabaId: false,
      hasPhoneNumberId: false,
      hasBusinessId: false,
      currentStep: "PHONE_NUMBER_VERIFICATION",
      presentDataKeys: ["current_step"],
    });

    const errored = parseEmbeddedSignupMessage({
      type: "WA_EMBEDDED_SIGNUP",
      event: "ERROR",
      data: { error_message: "User declined permission" },
    });
    expect(errored).toMatchObject({
      type: "WA_EMBEDDED_SIGNUP",
      event: "ERROR",
      errorMessage: "User declined permission",
    });
  });

  it("supports coexistence FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING event", () => {
    const parsed = parseEmbeddedSignupMessage(
      JSON.stringify({
        type: "WA_EMBEDDED_SIGNUP",
        event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
        data: {
          waba_id: "333444555666777",
          phone_number_id: "111222333444555",
          business_id: "888999000111222",
        },
      }),
    );
    expect(parsed).toEqual({
      type: "WA_EMBEDDED_SIGNUP",
      event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
      wabaId: "333444555666777",
      phoneNumberId: "111222333444555",
      businessId: "888999000111222",
      currentStep: "",
      errorMessage: "",
      presentDataKeys: ["business_id", "phone_number_id", "waba_id"],
    });
  });

  it("rejects untrusted origins and ignores non-WA_EMBEDDED_SIGNUP messages", () => {
    expect(isTrustedMetaOrigin("https://www.facebook.com")).toBe(true);
    expect(isTrustedMetaOrigin("https://web.facebook.com")).toBe(true);
    expect(isTrustedMetaOrigin("https://business.facebook.com")).toBe(true);

    expect(isTrustedMetaOrigin("http://www.facebook.com")).toBe(false);
    expect(isTrustedMetaOrigin("https://evil-facebook.com")).toBe(false);
    expect(isTrustedMetaOrigin("https://facebook.com.attacker.test")).toBe(false);
    expect(isTrustedMetaOrigin("https://example.com")).toBe(false);
    expect(isTrustedMetaOrigin("")).toBe(false);

    expect(parseEmbeddedSignupMessage("not-json")).toBeNull();
    expect(parseEmbeddedSignupMessage(JSON.stringify({ type: "OTHER", event: "FINISH" }))).toBeNull();
  });

  it("produces deterministic deduplication keys for duplicate events", () => {
    const ev = parseEmbeddedSignupMessage(
      JSON.stringify({
        type: "WA_EMBEDDED_SIGNUP",
        event: "FINISH",
        data: { waba_id: "w1", phone_number_id: "p1" },
      }),
    )!;
    const key1 = buildEmbeddedSignupEventKey("state-token-1234567890", ev);
    const key2 = buildEmbeddedSignupEventKey("state-token-1234567890", ev);
    expect(key1).toBe(key2);
  });
});

describe("POST /api/integrations/whatsapp/diagnostic", () => {
  it("records safe signup diagnostic events tied to verified onboarding state without logging secrets", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => undefined);

    const connectRes = await connectRoute(
      new Request("https://localhost:3000/api/integrations/whatsapp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: "https://localhost:3000" },
        body: JSON.stringify({}),
      }),
    );
    expect(connectRes.status).toBe(200);
    const { onboardingState } = (await connectRes.json()) as { onboardingState: string };

    const diagRes = await diagnosticRoute(
      new Request("https://localhost:3000/api/integrations/whatsapp/diagnostic", {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: "https://localhost:3000" },
        body: JSON.stringify({
          onboardingState,
          eventType: "WA_EMBEDDED_SIGNUP",
          eventName: "FINISH",
          hasWabaId: false,
          hasPhoneNumberId: true,
          hasBusinessId: false,
        }),
      }),
    );
    expect(diagRes.status).toBe(200);

    const logs = store.get("whatsapp_audit_logs") || [];
    const diagLog = logs.find((entry) => entry.event_type === "whatsapp.signup_diagnostic");
    expect(diagLog).toBeDefined();
    expect(diagLog?.agency_id).toBe("ag-diag-1");
    expect(diagLog?.metadata).toEqual({
      event_type: "WA_EMBEDDED_SIGNUP",
      event_name: "FINISH",
      has_waba_id: false,
      has_phone_number_id: true,
      has_business_id: false,
    });
    expect(infoSpy).toHaveBeenCalled();

    infoSpy.mockRestore();
  });
});
