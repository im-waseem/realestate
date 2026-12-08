import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  submitListingReport,
  submitPrivacyRequest,
  submitSupportContact,
} from "@/app/actions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(() => ({
    get: (name: string) => (name === "x-forwarded-for" ? "127.0.0.1" : undefined),
  })),
  cookies: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock("@/lib/demo/config", () => ({
  DEMO_MODE: false,
  DEMO_SESSION_COOKIE: "waseem_demo_session",
}));

const mockAdminClient = vi.mocked(createSupabaseAdminClient);

function buildForm(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.set(key, value);
  }
  return form;
}

describe("trust & support actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects contact enquiry when consent checkbox is unchecked", async () => {
    const result = await submitSupportContact(
      buildForm({
        name: "Asha Rao",
        email: "asha@example.com",
        phone: "+91 9845012345",
        subject: "Villa availability",
        category: "Buying a Property",
        message: "I want to know more about Indiranagar villas.",
        consent: "no",
        website: "",
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/Privacy Policy/i);
  });

  it("blocks honeypot submissions cleanly", async () => {
    const result = await submitListingReport(
      buildForm({
        name: "Bot",
        email: "bot@example.com",
        phone: "+91 9845012345",
        listing_reference: "demo-01",
        agency_name: "",
        reason: "Duplicate listing",
        details: "Spam details text over ten chars",
        consent: "yes",
        website: "http://spam.invalid",
      }),
    );
    expect(result.ok).toBe(false);
    expect(mockAdminClient).not.toHaveBeenCalled();
  });

  it("saves valid contact enquiry to activity with unique reference", async () => {
    const inserted: Record<string, unknown>[] = [];
    mockAdminClient.mockReturnValue({
      rpc: vi.fn(async () => ({ data: true, error: null })),
      from: vi.fn((table: string) => ({
        insert: vi.fn(async (payload: Record<string, unknown>) => {
          inserted.push({ table, ...payload });
          return { error: null };
        }),
      })),
    } as never);

    const result = await submitSupportContact(
      buildForm({
        name: "Kiran Kumar",
        email: "kiran@example.com",
        phone: "+91 9880112233",
        subject: "Agency onboarding query",
        category: "Agent / Broker Partnership",
        message: "We are a RERA-registered brokerage based in Bengaluru.",
        consent: "yes",
        website: "",
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.reference).toMatch(/^NB-INQ-\d{6}-[A-F0-9]{6}$/);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.table).toBe("activity");
    expect(String(inserted[0]?.action)).toContain("[Support Contact]");
    expect(String(inserted[0]?.action)).toContain(result.reference!);
  });

  it("returns honest failure when database insert fails (no fake success)", async () => {
    mockAdminClient.mockReturnValue({
      rpc: vi.fn(async () => ({ data: true, error: null })),
      from: vi.fn(() => ({
        insert: vi.fn(async () => ({ error: new Error("insert denied") })),
      })),
    } as never);

    const result = await submitListingReport(
      buildForm({
        name: "Kiran Kumar",
        email: "kiran@example.com",
        phone: "+91 9880112233",
        listing_reference: "demo-property-01",
        agency_name: "Demo Realty",
        reason: "Misleading price or details",
        details: "Listing claims zero carpet area fee mismatch.",
        consent: "yes",
        website: "",
      }),
    );

    expect(result.ok).toBe(false);
  });

  it("returns honest failure when rate limit denies privacy request", async () => {
    const insertSpy = vi.fn();
    mockAdminClient.mockReturnValue({
      rpc: vi.fn(async () => ({ data: false, error: null })),
      from: vi.fn(() => ({ insert: insertSpy })),
    } as never);

    const result = await submitPrivacyRequest(
      buildForm({
        name: "Neha Sharma",
        email: "neha@example.com",
        request_type: "Account deletion request",
        account_context: "Agency administrator",
        details: "Please erase my workspace administrator records after verification.",
        consent: "yes",
        website: "",
      }),
    );

    expect(result.ok).toBe(false);
    expect(insertSpy).not.toHaveBeenCalled();
  });
});
