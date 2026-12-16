import { beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { User } from "@/lib/db";
import { normalizeAgencyFeatures } from "@/lib/features";
import { getWhatsAppAccessSummary } from "@/lib/whatsapp/navigation";

const {
  redirectMock,
  notFoundMock,
  createSupabaseServerClientMock,
  createSupabaseAdminClientMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
  notFoundMock: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
  createSupabaseServerClientMock: vi.fn(),
  createSupabaseAdminClientMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  notFound: notFoundMock,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/dashboard",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    prefetch?: boolean | "auto" | null;
    [key: string]: unknown;
  }) => {
    void _prefetch;
    return React.createElement("a", { href, ...rest }, children);
  },
}));

vi.mock("@/components/dashboard/agency-qr-security-settings", () => ({
  AgencyQrSecuritySettings: () => React.createElement("div", { "data-testid": "qr-security-mock" }),
}));

vi.mock("@/app/actions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions")>();
  return {
    ...actual,
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: createSupabaseServerClientMock,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: createSupabaseAdminClientMock,
}));

vi.mock("@/lib/whatsapp/contacts", () => ({
  listWhatsAppContacts: vi.fn().mockResolvedValue({
    contacts: [],
    totalCount: 0,
    totalContactsInWorkspace: 0,
    optedOutCount: 0,
    marketingEligibleCount: 0,
    page: 1,
    pageSize: 25,
    totalPages: 1,
  }),
}));

vi.mock("@/lib/whatsapp/templates", () => ({
  listWhatsAppTemplates: vi.fn().mockResolvedValue({
    connections: [],
    templates: [],
    configReady: false,
  }),
}));

vi.mock("@/lib/whatsapp/inbox", () => ({
  listAgencyWhatsAppConversations: vi.fn().mockResolvedValue({
    conversations: [],
    connections: [],
    staff: [],
    needsHumanCount: 0,
  }),
  getWhatsAppConversationDetail: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/whatsapp/onboarding", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/whatsapp/onboarding")>();
  return {
    ...actual,
    getWhatsAppIntegrationStatus: vi.fn().mockResolvedValue({
      agencyId: "ag-1",
      canManage: true,
      migrationMissing: false,
      publicConfig: {
        ready: false,
        appId: "",
        configId: "",
        graphVersion: "v25.0",
        missingEnv: ["META_APP_ID"],
      },
      webhookUrl: "https://nammabhoomi.in/api/webhooks/whatsapp",
      connections: [],
      auditLogs: [],
    }),
  };
});

import Dashboard from "@/app/dashboard/page";
import AdminAgenciesPage from "@/app/dashboard/admin/agencies/page";
import WhatsAppMarketingHubPage from "@/app/dashboard/marketing/whatsapp/page";
import WhatsAppContactsPage from "@/app/dashboard/marketing/whatsapp/contacts/page";
import WhatsAppTemplatesPage from "@/app/dashboard/marketing/whatsapp/templates/page";
import WhatsAppInboxPage from "@/app/dashboard/marketing/whatsapp/inbox/page";
import WhatsAppIntegrationSettingsPage from "@/app/dashboard/settings/integrations/whatsapp/page";
import { DashboardRouteShellView } from "@/components/dashboard/dashboard-route-shell";

type MockScenario = {
  authUser: { id: string; email: string } | null;
  profile: {
    id: string;
    name: string;
    email: string;
    role: User["role"];
    agency_id: string | null;
    is_active: boolean;
  } | null;
  agency: {
    id: string;
    name: string;
    status: "pending" | "approved" | "rejected" | "suspended";
    is_active: boolean;
    features: Record<string, boolean>;
    public_catalog_slug?: string;
    rejection_reason?: string | null;
  } | null;
  globalWhatsAppEnabled: boolean;
};

function makeQueryChain(table: string, scenario: MockScenario) {
  let limitCount: number | null = null;
  const resolveSingle = async () => {
    if (table === "profiles") {
      return { data: scenario.profile, error: null };
    }
    if (table === "agencies") {
      return {
        data: scenario.agency
          ? {
              phone: "+91 9876543210",
              contact_name: "Kiran",
              contact_email: "kiran@namma.in",
              description: "Licensed Karnataka real estate agency.",
              address: "MG Road, Kolar",
              city: "Kolar",
              state: "Karnataka",
              pincode: "563101",
              country: "India",
              public_catalog_slug: "kolar-realty",
              ...scenario.agency,
            }
          : null,
        error: null,
      };
    }
    if (table === "platform_settings") {
      return {
        data: { value: { enabled: scenario.globalWhatsAppEnabled } },
        error: null,
      };
    }
    return { data: null, error: null };
  };

  const resolveList = async () => {
    if (table === "agencies") {
      return {
        data: scenario.agency ? [{ ...scenario.agency, created_at: "2026-01-01T00:00:00Z" }] : [],
        error: null,
        count: scenario.agency ? 1 : 0,
      };
    }
    if (table === "profiles") {
      return {
        data: scenario.profile ? [scenario.profile] : [],
        error: null,
        count: scenario.profile ? 1 : 0,
      };
    }
    if (table === "leads" && limitCount === 100) {
      return { data: [], error: null, count: 0 };
    }
    return { data: [], error: null, count: 0 };
  };

  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    neq: vi.fn(() => chain),
    not: vi.fn(() => chain),
    is: vi.fn(() => chain),
    in: vi.fn(() => chain),
    or: vi.fn(() => chain),
    gte: vi.fn(() => chain),
    lte: vi.fn(() => chain),
    gt: vi.fn(() => chain),
    lt: vi.fn(() => chain),
    ilike: vi.fn(() => chain),
    contains: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn((n: number) => {
      limitCount = n;
      return chain;
    }),
    range: vi.fn(() => resolveList()),
    maybeSingle: vi.fn(() => resolveSingle()),
    single: vi.fn(() => resolveSingle()),
    then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      resolveList().then(onFulfilled, onRejected),
  };
  return chain;
}

function setupScenario(scenario: MockScenario) {
  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: scenario.authUser },
        error: null,
      }),
    },
    from: vi.fn((table: string) => makeQueryChain(table, scenario)),
    rpc: vi.fn((fnName: string) => {
      if (fnName === "realty_dashboard_summary") {
        return Promise.resolve({
          data: [
            {
              agency_count: 1,
              property_count: 0,
              published_properties: 0,
              pending_properties: 0,
              open_leads: 0,
              closed_leads: 0,
              lost_leads: 0,
              team_count: 1,
              loan_count: 0,
            },
          ],
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    }),
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn().mockResolvedValue({ data: { signedUrl: "" }, error: null }),
      })),
    },
  };
  createSupabaseServerClientMock.mockResolvedValue(client);
  createSupabaseAdminClientMock.mockReturnValue(client);
}

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: "u-admin",
    name: "Kiran",
    email: "kiran@namma.in",
    role: "agency_admin",
    agency_id: "ag-1",
    agency_status: "approved",
    agency_is_active: true,
    features: normalizeAgencyFeatures({ whatsapp: true }),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("WhatsApp dashboard visibility & authorization", () => {
  it("1. shows WhatsApp navigation and allows all routes for approved active agency with WhatsApp enabled", async () => {
    const scenario: MockScenario = {
      authUser: { id: "u-admin", email: "kiran@namma.in" },
      profile: {
        id: "u-admin",
        name: "Kiran",
        email: "kiran@namma.in",
        role: "agency_admin",
        agency_id: "ag-1",
        is_active: true,
      },
      agency: {
        id: "ag-1",
        name: "Kolar Realty",
        status: "approved",
        is_active: true,
        features: { whatsapp: true, home_loans: false, tools: false, real_estate_guide: false, loans: false, ai_agents: false },
      },
      globalWhatsAppEnabled: true,
    };
    setupScenario(scenario);

    const summary = getWhatsAppAccessSummary({
      user: makeUser(),
      globalEnabled: true,
    });
    expect(summary.navItems.map((i) => i.href)).toEqual([
      "/dashboard/marketing/whatsapp",
      "/dashboard/marketing/whatsapp/contacts",
      "/dashboard/marketing/whatsapp/inbox",
      "/dashboard/marketing/whatsapp/templates",
      "/dashboard/settings/integrations/whatsapp",
    ]);

    const shellHtml = renderToStaticMarkup(
      React.createElement(
        DashboardRouteShellView,
        {
          user: makeUser(),
          title: "Properties",
          globalWhatsAppEnabled: true,
        },
        React.createElement("div", null, "Body"),
      ),
    );
    expect(shellHtml).toContain("WHATSAPP");
    expect(shellHtml).toContain("/dashboard/marketing/whatsapp");
    expect(shellHtml).toContain("/dashboard/marketing/whatsapp/contacts");
    expect(shellHtml).toContain("/dashboard/marketing/whatsapp/inbox");
    expect(shellHtml).toContain("/dashboard/marketing/whatsapp/templates");
    expect(shellHtml).toContain("/dashboard/settings/integrations/whatsapp");

    const dashboardHtml = renderToStaticMarkup(
      await Dashboard({ searchParams: Promise.resolve({}) }),
    );
    expect(dashboardHtml).toContain("/dashboard/marketing/whatsapp");
    expect(dashboardHtml).toContain("/dashboard/settings/integrations/whatsapp");

    await expect(WhatsAppMarketingHubPage()).resolves.toBeTruthy();
    await expect(WhatsAppContactsPage()).resolves.toBeTruthy();
    await expect(WhatsAppTemplatesPage()).resolves.toBeTruthy();
    await expect(WhatsAppInboxPage()).resolves.toBeTruthy();
    await expect(WhatsAppIntegrationSettingsPage()).resolves.toBeTruthy();
  });

  it("2. hides WhatsApp navigation and blocks direct route access when agency WhatsApp feature is disabled", async () => {
    const scenario: MockScenario = {
      authUser: { id: "u-admin", email: "kiran@namma.in" },
      profile: {
        id: "u-admin",
        name: "Kiran",
        email: "kiran@namma.in",
        role: "agency_admin",
        agency_id: "ag-1",
        is_active: true,
      },
      agency: {
        id: "ag-1",
        name: "Kolar Realty",
        status: "approved",
        is_active: true,
        features: { whatsapp: false },
      },
      globalWhatsAppEnabled: true,
    };
    setupScenario(scenario);

    const user = makeUser({ features: normalizeAgencyFeatures({ whatsapp: false }) });
    expect(getWhatsAppAccessSummary({ user, globalEnabled: true }).navItems).toEqual([]);

    const shellHtml = renderToStaticMarkup(
      React.createElement(
        DashboardRouteShellView,
        {
          user,
          title: "Properties",
          globalWhatsAppEnabled: true,
        },
        React.createElement("div", null, "Body"),
      ),
    );
    expect(shellHtml).not.toContain("/dashboard/marketing/whatsapp");
    expect(shellHtml).not.toContain("/dashboard/settings/integrations/whatsapp");

    const dashboardHtml = renderToStaticMarkup(
      await Dashboard({ searchParams: Promise.resolve({}) }),
    );
    expect(dashboardHtml).not.toContain("/dashboard/marketing/whatsapp");
    expect(dashboardHtml).not.toContain("/dashboard/settings/integrations/whatsapp");

    await expect(WhatsAppMarketingHubPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppContactsPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppTemplatesPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppInboxPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppIntegrationSettingsPage()).rejects.toThrow("NOT_FOUND");
  });

  it("3. hides WhatsApp navigation and blocks direct route access when global WhatsApp is disabled", async () => {
    const scenario: MockScenario = {
      authUser: { id: "u-admin", email: "kiran@namma.in" },
      profile: {
        id: "u-admin",
        name: "Kiran",
        email: "kiran@namma.in",
        role: "agency_admin",
        agency_id: "ag-1",
        is_active: true,
      },
      agency: {
        id: "ag-1",
        name: "Kolar Realty",
        status: "approved",
        is_active: true,
        features: { whatsapp: true },
      },
      globalWhatsAppEnabled: false,
    };
    setupScenario(scenario);

    const user = makeUser();
    expect(getWhatsAppAccessSummary({ user, globalEnabled: false }).navItems).toEqual([]);

    const shellHtml = renderToStaticMarkup(
      React.createElement(
        DashboardRouteShellView,
        {
          user,
          title: "Properties",
          globalWhatsAppEnabled: false,
        },
        React.createElement("div", null, "Body"),
      ),
    );
    expect(shellHtml).not.toContain("/dashboard/marketing/whatsapp");
    expect(shellHtml).not.toContain("/dashboard/settings/integrations/whatsapp");

    const dashboardHtml = renderToStaticMarkup(
      await Dashboard({ searchParams: Promise.resolve({}) }),
    );
    expect(dashboardHtml).not.toContain("/dashboard/marketing/whatsapp");
    expect(dashboardHtml).not.toContain("/dashboard/settings/integrations/whatsapp");

    await expect(WhatsAppMarketingHubPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppContactsPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppTemplatesPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppInboxPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppIntegrationSettingsPage()).rejects.toThrow("NOT_FOUND");
  });

  it("4. denies access and hides WhatsApp navigation for suspended agencies", async () => {
    const scenario: MockScenario = {
      authUser: { id: "u-admin", email: "kiran@namma.in" },
      profile: {
        id: "u-admin",
        name: "Kiran",
        email: "kiran@namma.in",
        role: "agency_admin",
        agency_id: "ag-1",
        is_active: true,
      },
      agency: {
        id: "ag-1",
        name: "Kolar Realty",
        status: "suspended",
        is_active: true,
        features: { whatsapp: true },
      },
      globalWhatsAppEnabled: true,
    };
    setupScenario(scenario);

    expect(
      getWhatsAppAccessSummary({
        user: makeUser({ agency_status: "suspended" }),
        globalEnabled: true,
      }).navItems,
    ).toEqual([]);

    const dashboardHtml = renderToStaticMarkup(
      await Dashboard({ searchParams: Promise.resolve({}) }),
    );
    expect(dashboardHtml).toContain("Access suspended");
    expect(dashboardHtml).not.toContain("/dashboard/marketing/whatsapp");

    await expect(WhatsAppMarketingHubPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppContactsPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppTemplatesPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppInboxPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppIntegrationSettingsPage()).rejects.toThrow("REDIRECT:/dashboard");
  });

  it("5. denies access and hides WhatsApp navigation for inactive agencies (is_active=false)", async () => {
    const scenario: MockScenario = {
      authUser: { id: "u-admin", email: "kiran@namma.in" },
      profile: {
        id: "u-admin",
        name: "Kiran",
        email: "kiran@namma.in",
        role: "agency_admin",
        agency_id: "ag-1",
        is_active: true,
      },
      agency: {
        id: "ag-1",
        name: "Kolar Realty",
        status: "approved",
        is_active: false,
        features: { whatsapp: true },
      },
      globalWhatsAppEnabled: true,
    };
    setupScenario(scenario);

    expect(
      getWhatsAppAccessSummary({
        user: makeUser({ agency_is_active: false }),
        globalEnabled: true,
      }).navItems,
    ).toEqual([]);

    const dashboardHtml = renderToStaticMarkup(
      await Dashboard({ searchParams: Promise.resolve({}) }),
    );
    expect(dashboardHtml).toContain("Workspace inactive");
    expect(dashboardHtml).not.toContain("/dashboard/marketing/whatsapp");

    await expect(WhatsAppMarketingHubPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppContactsPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppTemplatesPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppInboxPage()).rejects.toThrow("REDIRECT:/dashboard");
    await expect(WhatsAppIntegrationSettingsPage()).rejects.toThrow("REDIRECT:/dashboard");
  });

  it("6. shows permitted WhatsApp navigation for agents and blocks admin-only Meta integration route", async () => {
    const scenario: MockScenario = {
      authUser: { id: "u-agent", email: "agent@namma.in" },
      profile: {
        id: "u-agent",
        name: "Asha",
        email: "agent@namma.in",
        role: "agent",
        agency_id: "ag-1",
        is_active: true,
      },
      agency: {
        id: "ag-1",
        name: "Kolar Realty",
        status: "approved",
        is_active: true,
        features: { whatsapp: true },
      },
      globalWhatsAppEnabled: true,
    };
    setupScenario(scenario);

    const agentUser = makeUser({ id: "u-agent", name: "Asha", email: "agent@namma.in", role: "agent" });
    const summary = getWhatsAppAccessSummary({ user: agentUser, globalEnabled: true });
    expect(summary.navItems.map((i) => i.href)).toEqual([
      "/dashboard/marketing/whatsapp",
      "/dashboard/marketing/whatsapp/contacts",
      "/dashboard/marketing/whatsapp/inbox",
      "/dashboard/marketing/whatsapp/templates",
    ]);
    expect(summary.canManageIntegration).toBe(false);

    const dashboardHtml = renderToStaticMarkup(
      await Dashboard({ searchParams: Promise.resolve({}) }),
    );
    expect(dashboardHtml).toContain("/dashboard/marketing/whatsapp");
    expect(dashboardHtml).toContain("/dashboard/marketing/whatsapp/contacts");
    expect(dashboardHtml).toContain("/dashboard/marketing/whatsapp/inbox");
    expect(dashboardHtml).toContain("/dashboard/marketing/whatsapp/templates");
    expect(dashboardHtml).not.toContain("/dashboard/settings/integrations/whatsapp");

    const hubEl = await WhatsAppMarketingHubPage();
    expect(hubEl).toBeTruthy();
    await expect(WhatsAppContactsPage()).resolves.toBeTruthy();
    await expect(WhatsAppTemplatesPage()).resolves.toBeTruthy();
    await expect(WhatsAppInboxPage()).resolves.toBeTruthy();
    await expect(WhatsAppIntegrationSettingsPage()).rejects.toThrow("NOT_FOUND");
  });

  it("7. redirects unauthenticated users from dashboard and every WhatsApp route", async () => {
    setupScenario({
      authUser: null,
      profile: null,
      agency: null,
      globalWhatsAppEnabled: true,
    });

    await expect(Dashboard({ searchParams: Promise.resolve({}) })).rejects.toThrow("REDIRECT:/no-access");
    await expect(WhatsAppMarketingHubPage()).rejects.toThrow("REDIRECT:/no-access");
    await expect(WhatsAppContactsPage()).rejects.toThrow("REDIRECT:/no-access");
    await expect(WhatsAppTemplatesPage()).rejects.toThrow("REDIRECT:/no-access");
    await expect(WhatsAppInboxPage()).rejects.toThrow("REDIRECT:/no-access");
    await expect(WhatsAppIntegrationSettingsPage()).rejects.toThrow("REDIRECT:/no-access");
  });

  it("8. enforces super_admin isolation from agency marketing workspace and exposes WhatsApp toggle in agency approvals", async () => {
    setupScenario({
      authUser: { id: "u-super", email: "super@namma.in" },
      profile: {
        id: "u-super",
        name: "Platform Admin",
        email: "super@namma.in",
        role: "super_admin",
        agency_id: null,
        is_active: true,
      },
      agency: {
        id: "ag-1",
        name: "Kolar Realty",
        status: "approved",
        is_active: true,
        features: { whatsapp: false },
      },
      globalWhatsAppEnabled: true,
    });

    const approvalsHtml = renderToStaticMarkup(
      await AdminAgenciesPage({ searchParams: Promise.resolve({ status: "approved" }) }),
    );
    expect(approvalsHtml).toContain('value="whatsapp"');
    expect(approvalsHtml).toContain("WhatsApp Business integration");

    const adminSettingsEl = await WhatsAppIntegrationSettingsPage();
    expect(adminSettingsEl).toBeTruthy();

    await expect(WhatsAppMarketingHubPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppContactsPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppTemplatesPage()).rejects.toThrow("NOT_FOUND");
    await expect(WhatsAppInboxPage()).rejects.toThrow("NOT_FOUND");
  });
});
