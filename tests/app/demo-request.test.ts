import { beforeEach, describe, expect, it, vi } from "vitest";
import { submitDemoRequest } from "@/app/actions";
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

describe("submitDemoRequest", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects submissions missing required agency name or consent", async () => {
    const missingAgency = await submitDemoRequest(
      buildForm({
        name: "Asha Rao",
        agency: "",
        email: "asha@kaveriestates.in",
        phone: "+91 9845012345",
        message: "",
        consent: "yes",
        website: "",
      }),
    );
    expect(missingAgency.ok).toBe(false);
    expect(missingAgency.message).toMatch(/agency/i);

    const missingConsent = await submitDemoRequest(
      buildForm({
        name: "Asha Rao",
        agency: "Kaveri Estates",
        email: "asha@kaveriestates.in",
        phone: "+91 9845012345",
        message: "",
        consent: "no",
        website: "",
      }),
    );
    expect(missingConsent.ok).toBe(false);
    expect(missingConsent.message).toMatch(/Privacy Policy/i);
  });

  it("blocks honeypot spam submissions without touching Supabase", async () => {
    const result = await submitDemoRequest(
      buildForm({
        name: "Bot",
        agency: "Spam Co",
        email: "bot@example.com",
        phone: "+91 9845012345",
        message: "Test",
        consent: "yes",
        website: "https://spam.invalid",
      }),
    );
    expect(result.ok).toBe(false);
    expect(mockAdminClient).not.toHaveBeenCalled();
  });

  it("enforces rate limiting and persists valid demo requests with optional message", async () => {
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

    const result = await submitDemoRequest(
      buildForm({
        name: "Aarav Shetty",
        agency: "Kaveri Estates",
        email: "Aarav@KaveriEstates.in",
        phone: "+91 9845012345",
        message: "",
        consent: "yes",
        website: "",
      }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.reference).toMatch(/^NB-DMO-\d{6}-[A-F0-9]{6}$/);
    }
    expect(inserted).toHaveLength(1);
    expect(inserted[0].table).toBe("activity");
    expect(inserted[0].actor).toBe("Aarav Shetty <aarav@kaveriestates.in>");
    expect(String(inserted[0].action)).toContain("Category: Demo Request | Agency: Kaveri Estates");
  });

  it("returns rate-limit error when realty_take_rate_limit denies the request", async () => {
    mockAdminClient.mockReturnValue({
      rpc: vi.fn(async () => ({ data: false, error: null })),
      from: vi.fn(),
    } as never);

    const result = await submitDemoRequest(
      buildForm({
        name: "Aarav Shetty",
        agency: "Kaveri Estates",
        email: "aarav@kaveriestates.in",
        phone: "+91 9845012345",
        message: "Walkthrough for 6 agents",
        consent: "yes",
        website: "",
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/Too many demo requests/i);
  });
});
