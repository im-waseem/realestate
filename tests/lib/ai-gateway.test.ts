import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeToolCall } from "@/lib/ai/gateway";
import { REAL_ESTATE_SKILLS } from "@/lib/ai/skills/registry";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { User } from "@/lib/db";

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

const mockAdminClient = vi.mocked(createSupabaseAdminClient);

const agencyAdmin: User = {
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
    whatsapp: false,
    ai_agents: true,
  },
};

function buildGatewayMockDb() {
  const skillRows = REAL_ESTATE_SKILLS.map((s, i) => ({
    id: `skill-${i + 1}`,
    skill_key: s.skillKey,
    name: s.name,
    description: s.description,
    version: s.version,
    input_schema: s.jsonSchema,
    output_schema: {},
    required_permissions: s.requiredPermissions,
    risk_level: s.riskLevel,
    requires_approval: s.requiresApproval,
    is_enabled: true,
  }));

  const propSearchSkill = skillRows.find((s) => s.skill_key === "property_search")!;
  const enquiryCreateSkill = skillRows.find((s) => s.skill_key === "enquiry_creation")!;
  const siteVisitSkill = skillRows.find((s) => s.skill_key === "site_visit_requests")!;

  const tables = new Map<string, Array<Record<string, unknown>>>([
    ["agencies", [{ id: "ag-a", status: "approved" }, { id: "ag-b", status: "approved" }]],
    [
      "ai_agents",
      [
        { id: "agent-a", agency_id: "ag-a", name: "Kaveri Bot", status: "active" },
        { id: "agent-b", agency_id: "ag-b", name: "Other Bot", status: "active" },
      ],
    ],
    ["ai_skills", skillRows],
    [
      "ai_agent_skills",
      [
        {
          id: "grant-1",
          agency_id: "ag-a",
          agent_id: "agent-a",
          skill_id: propSearchSkill.id,
          is_enabled: true,
          require_approval_override: null,
          granted_permissions: ["properties:read"],
        },
        {
          id: "grant-2",
          agency_id: "ag-a",
          agent_id: "agent-a",
          skill_id: enquiryCreateSkill.id,
          is_enabled: true,
          require_approval_override: null,
          granted_permissions: ["leads:write"],
        },
        {
          id: "grant-3",
          agency_id: "ag-a",
          agent_id: "agent-a",
          skill_id: siteVisitSkill.id,
          is_enabled: true,
          require_approval_override: null,
          granted_permissions: ["leads:write", "visits:schedule"],
        },
      ],
    ],
    [
      "properties",
      [
        {
          id: "prop-a-1",
          agency_id: "ag-a",
          title: "Indiranagar 3BHK Terrace",
          intent: "sale",
          type: "Apartment",
          price: 16500000,
          beds: 3,
          baths: 3,
          area: 1850,
          locality: "Indiranagar",
          city: "Bengaluru",
          description: "Bright corner unit",
          amenities: "Lift, Gym",
          status: "published",
          furnishing: "semi_furnished",
          negotiable: true,
          featured: true,
        },
        {
          id: "prop-b-1",
          agency_id: "ag-b",
          title: "Other Agency Secret Villa",
          intent: "sale",
          type: "Villa",
          price: 15000000,
          beds: 3,
          baths: 3,
          area: 2200,
          locality: "Indiranagar",
          city: "Bengaluru",
          description: "Should never leak to ag-a",
          amenities: "",
          status: "published",
          furnishing: "furnished",
          negotiable: false,
          featured: true,
        },
      ],
    ],
    [
      "leads",
      [
        {
          id: "lead-a-1",
          agency_id: "ag-a",
          name: "Rohan",
          phone: "+919876543210",
          status: "new",
          requirements: "3BHK in Indiranagar",
        },
      ],
    ],
    ["activity", []],
    ["ai_tool_executions", []],
    ["ai_audit_events", []],
  ]);

  function makeQuery(tableName: string) {
    const rows = tables.get(tableName) || [];
    const filters: Array<[string, unknown]> = [];
    let pendingInsert: Record<string, unknown> | null = null;
    const apply = () => rows.filter((r) => filters.every(([k, v]) => r[k] === v));

    const builder = {
      select: () => builder,
      eq: (k: string, v: unknown) => {
        filters.push([k, v]);
        return builder;
      },
      order: () => builder,
      limit: () => builder,
      insert: (val: Record<string, unknown>) => {
        pendingInsert = {
          id: val.id || `${tableName}-${rows.length + 1}`,
          created_at: new Date().toISOString(),
          ...val,
        };
        rows.push(pendingInsert);
        return builder;
      },
      update: (patch: Record<string, unknown>) => {
        for (const row of apply()) Object.assign(row, patch);
        return builder;
      },
      maybeSingle: async () => ({ data: pendingInsert ?? apply()[0] ?? null, error: null }),
      single: async () => ({ data: pendingInsert ?? apply()[0] ?? null, error: null }),
      then: (onFulfilled: (v: { data: unknown[]; error: null }) => unknown) =>
        Promise.resolve({ data: apply(), error: null }).then(onFulfilled),
    };
    return builder;
  }

  mockAdminClient.mockReturnValue({
    from: (table: string) => makeQuery(table),
    rpc: async (name: string) => {
      if (name === "realty_ai_enabled") return { data: true, error: null };
      return { data: null, error: new Error(`Unknown RPC ${name}`) };
    },
  } as never);

  return tables;
}

describe("Phase 3 — Controlled 8-Step Tool Gateway & Real Estate Skills", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks forbidden tools, ungranted skills, cross-agency agents, and tenant override arguments", async () => {
    const tables = buildGatewayMockDb();

    const shellRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "shell",
      arguments: { cmd: "cat /etc/passwd" },
      actorUser: agencyAdmin,
    });
    expect(shellRes.status).toBe("denied");
    expect(shellRes.error).toMatch(/forbidden/i);

    const crossAgentRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-b",
      skillKey: "property_search",
      arguments: { city: "Bengaluru" },
      actorUser: agencyAdmin,
    });
    expect(crossAgentRes.status).toBe("denied");

    const ungrantedRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "enquiry_updates",
      arguments: { lead_id: "lead-a-1", status: "contacted" },
      actorUser: agencyAdmin,
    });
    expect(ungrantedRes.status).toBe("denied");
    expect(ungrantedRes.error).toMatch(/not granted/i);

    const spoofRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "property_search",
      arguments: { agency_id: "ag-b", city: "Bengaluru" },
      actorUser: agencyAdmin,
    });
    expect(spoofRes.status).toBe("denied");
    expect(spoofRes.error).toMatch(/cannot be supplied/i);
    expect(tables.get("ai_audit_events")?.some((e) => e.event_type === "tool.denied.tenant_override_attempt")).toBe(true);
  });

  it("executes agency-scoped property_search and enquiry_creation idempotently via shared CRM services", async () => {
    const tables = buildGatewayMockDb();

    const searchRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "property_search",
      arguments: { locality: "Indiranagar" },
      idempotencyKey: "search-1",
      actorUser: agencyAdmin,
    });
    expect(searchRes.ok).toBe(true);
    expect(searchRes.status).toBe("executed");
    const matches = (searchRes.data?.matches || []) as Array<{ id: string }>;
    expect(matches.map((m) => m.id)).toEqual(["prop-a-1"]);

    const createLeadRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "enquiry_creation",
      arguments: {
        name: "Meera Nair",
        phone: "+91 9988776655",
        intent: "buy",
        requirements: "3BHK in Indiranagar under 1.8 Cr",
      },
      idempotencyKey: "create-lead-1",
      actorUser: agencyAdmin,
    });
    expect(createLeadRes.status).toBe("executed");
    expect(tables.get("leads")).toHaveLength(2);
    expect(tables.get("activity")).toHaveLength(1);

    // Idempotent replay does NOT create a duplicate lead
    const replayRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "enquiry_creation",
      arguments: {
        name: "Meera Nair",
        phone: "+91 9988776655",
        intent: "buy",
        requirements: "3BHK in Indiranagar under 1.8 Cr",
      },
      idempotencyKey: "create-lead-1",
      actorUser: agencyAdmin,
    });
    expect(replayRes.idempotentReplay).toBe(true);
    expect(tables.get("leads")).toHaveLength(2);
  });

  it("enforces human approval requirement on high-risk site_visit_requests before mutating CRM state", async () => {
    const tables = buildGatewayMockDb();

    const pendingRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "site_visit_requests",
      arguments: {
        lead_id: "lead-a-1",
        preferred_date: "2026-12-20",
        preferred_time: "11:30",
      },
      idempotencyKey: "visit-pending-1",
      actorUser: agencyAdmin,
    });
    expect(pendingRes.ok).toBe(true);
    expect(pendingRes.status).toBe("approval_required");
    // Lead must remain unchanged until approved
    expect(tables.get("leads")?.[0]?.status).toBe("new");

    const approvedRes = await executeToolCall({
      agencyId: "ag-a",
      agentId: "agent-a",
      skillKey: "site_visit_requests",
      arguments: {
        lead_id: "lead-a-1",
        preferred_date: "2026-12-20",
        preferred_time: "11:30",
      },
      idempotencyKey: "visit-approved-1",
      actorUser: agencyAdmin,
      approvedExecutionToken: true,
    });
    expect(approvedRes.status).toBe("executed");
    expect(tables.get("leads")?.[0]?.status).toBe("visit scheduled");
  });

  it("validates all 10 registered real estate skill definitions and executes pure analytical skills cleanly", async () => {
    expect(REAL_ESTATE_SKILLS).toHaveLength(10);
    const qual = REAL_ESTATE_SKILLS.find((s) => s.skillKey === "lead_qualification")!;
    const qOut = await qual.execute(
      { message_text: "Looking to buy a 3BHK in Indiranagar, budget 1.8 Cr, urgent this month" },
      {} as never,
    );
    expect(qOut.tier).toBe("hot");

    const extract = REAL_ESTATE_SKILLS.find((s) => s.skillKey === "customer_requirement_extraction")!;
    const eOut = await extract.execute(
      { text: "Want to rent 2BHK Apartment in Koramangala up to 45k" },
      {} as never,
    );
    expect(eOut.intent).toBe("rent");
    expect(eOut.bedrooms).toBe(2);
    expect(eOut.budget_max).toBe(45000);
  });
});
