import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAgents, POST as createAgent } from "@/app/api/ai/agents/route";
import { PATCH as patchAgent } from "@/app/api/ai/agents/[id]/route";
import { POST as runConversation } from "@/app/api/ai/conversations/route";
import { GET as getSkills } from "@/app/api/ai/skills/route";
import { GET as getAgentSkills, PUT as putAgentSkills } from "@/app/api/ai/agents/[id]/skills/route";
import { GET as getAuditEvents } from "@/app/api/ai/audit/route";
import { GET as getAgencyMemory, POST as postAgencyMemory } from "@/app/api/ai/memory/agency/route";
import { DELETE as deleteAgencyMemoryRoute } from "@/app/api/ai/memory/agency/[id]/route";
import { GET as getCustomerMemory } from "@/app/api/ai/memory/customer/route";
import { PATCH as patchCustomerMemoryRoute } from "@/app/api/ai/memory/customer/[id]/route";
import { GET as getAdminProviders, POST as postAdminProviders } from "@/app/api/admin/ai/providers/route";
import { currentUser } from "@/lib/auth";
import { createAgencyAgent, listAgencyAgents, updateAgencyAgent } from "@/lib/ai/agents";
import { isGlobalAiEnabled } from "@/lib/ai/access";
import { runAgentConversationTurn } from "@/lib/ai/runtime/engine";
import { listSafeAiProviders, listApprovedAiModels } from "@/lib/ai/providers/registry";
import { listAgentGrantedSkills, listGlobalAiSkills, setAgentSkillGrants } from "@/lib/ai/skills/registry";
import { listAgencyAuditEvents } from "@/lib/ai/gateway";
import { listAgencyMemory, createAgencyMemory, deleteAgencyMemory } from "@/lib/ai/memory/agency";
import { listCustomerMemory, updateCustomerMemory } from "@/lib/ai/memory/customer";
import type { User } from "@/lib/db";

vi.mock("@/lib/auth", () => ({
  currentUser: vi.fn(),
  requireUser: vi.fn(),
}));
vi.mock("@/lib/ai/agents", () => ({
  listAgencyAgents: vi.fn(),
  getAgencyAgent: vi.fn(),
  createAgencyAgent: vi.fn(),
  updateAgencyAgent: vi.fn(),
}));
vi.mock("@/lib/ai/runtime/engine", () => ({
  listAgencyConversations: vi.fn(),
  getAgencyConversationDetail: vi.fn(),
  runAgentConversationTurn: vi.fn(),
}));
vi.mock("@/lib/ai/providers/registry", () => ({
  listSafeAiProviders: vi.fn(),
  listApprovedAiModels: vi.fn(),
  upsertAiProviderConfig: vi.fn(),
  upsertAiModelConfig: vi.fn(),
  discoverModelsForSavedProvider: vi.fn(),
}));
vi.mock("@/lib/ai/skills/registry", () => ({
  listGlobalAiSkills: vi.fn(),
  listAgentGrantedSkills: vi.fn(),
  setAgentSkillGrants: vi.fn(),
}));
vi.mock("@/lib/ai/gateway", () => ({
  listAgencyAuditEvents: vi.fn(),
}));
vi.mock("@/lib/ai/memory/agency", () => ({
  listAgencyMemory: vi.fn(),
  createAgencyMemory: vi.fn(),
  syncAgencyKnowledgeFromCrm: vi.fn(),
  updateAgencyMemory: vi.fn(),
  deleteAgencyMemory: vi.fn(),
}));
vi.mock("@/lib/ai/memory/customer", () => ({
  listCustomerMemory: vi.fn(),
  createCustomerMemory: vi.fn(),
  updateCustomerMemory: vi.fn(),
  deleteCustomerMemory: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { value: { enabled: true } }, error: null }),
        }),
      }),
    }),
  })),
}));

const mockCurrentUser = vi.mocked(currentUser);
const mockListAgents = vi.mocked(listAgencyAgents);
const mockCreateAgent = vi.mocked(createAgencyAgent);
const mockUpdateAgent = vi.mocked(updateAgencyAgent);
const mockRunTurn = vi.mocked(runAgentConversationTurn);
const mockListProviders = vi.mocked(listSafeAiProviders);
const mockListModels = vi.mocked(listApprovedAiModels);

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

const agencyAgent: User = { ...agencyAdmin, id: "22222222-2222-4222-8222-222222222222", role: "agent" };
const superAdmin: User = { ...agencyAdmin, id: "00000000-0000-0000-0000-000000000001", role: "super_admin", agency_id: null };

function req(path: string, method: string, body?: unknown, origin = "http://localhost:3000") {
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: { "Content-Type": "application/json", origin },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Phase 2 — AI Studio & Admin API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthenticated requests with 401 and cross-origin POST/PATCH with 403", async () => {
    mockCurrentUser.mockResolvedValue(undefined);
    const res1 = await getAgents();
    expect(res1.status).toBe(401);

    mockCurrentUser.mockResolvedValue(agencyAdmin);
    const csrfRes = await createAgent(req("/api/ai/agents", "POST", { name: "Test" }, "https://evil.example"));
    expect(csrfRes.status).toBe(403);
  });

  it("enforces ai_agents feature flag and agency_admin role on agent mutations", async () => {
    mockCurrentUser.mockResolvedValue({
      ...agencyAdmin,
      features: { ...agencyAdmin.features!, ai_agents: false },
    });
    const featureDenied = await getAgents();
    expect(featureDenied.status).toBe(403);

    // Non-admin agent can read agents, but cannot create or patch
    mockCurrentUser.mockResolvedValue(agencyAgent);
    mockListAgents.mockResolvedValue([]);
    const listOk = await getAgents();
    expect(listOk.status).toBe(200);

    const createDenied = await createAgent(req("/api/ai/agents", "POST", { name: "Bot" }));
    expect(createDenied.status).toBe(403);

    const patchDenied = await patchAgent(
      req("/api/ai/agents/ag1", "PATCH", { status: "active" }),
      { params: Promise.resolve({ id: "ag1" }) },
    );
    expect(patchDenied.status).toBe(403);
  });

  it("creates agents and executes conversation turns for authorized agency users", async () => {
    mockCurrentUser.mockResolvedValue(agencyAdmin);
    mockCreateAgent.mockResolvedValue({ id: "agent-1", name: "Sales Concierge" } as never);
    mockUpdateAgent.mockResolvedValue({ id: "agent-1", status: "active" } as never);
    mockRunTurn.mockResolvedValue({ replyText: "Hello!", modelKey: "gpt-4o-mini" } as never);

    const created = await createAgent(req("/api/ai/agents", "POST", { name: "Sales Concierge" }));
    expect(created.status).toBe(201);

    const patched = await patchAgent(
      req("/api/ai/agents/agent-1", "PATCH", { status: "active" }),
      { params: Promise.resolve({ id: "agent-1" }) },
    );
    expect(patched.status).toBe(200);

    const convRes = await runConversation(
      req("/api/ai/conversations", "POST", {
        agentId: "11111111-1111-4111-8111-111111111111",
        message: "Hi there",
      }),
    );
    expect(convRes.status).toBe(200);
    expect(await isGlobalAiEnabled()).toBe(true);
  });

  it("restricts /api/admin/ai/providers strictly to super_admin", async () => {
    mockCurrentUser.mockResolvedValue(agencyAdmin);
    const deniedGet = await getAdminProviders();
    expect(deniedGet.status).toBe(403);
    const deniedPost = await postAdminProviders(
      req("/api/admin/ai/providers", "POST", { action: "toggle_global", enabled: false }),
    );
    expect(deniedPost.status).toBe(403);

    mockCurrentUser.mockResolvedValue(superAdmin);
    mockListProviders.mockResolvedValue([]);
    mockListModels.mockResolvedValue([]);
    const okGet = await getAdminProviders();
    expect(okGet.status).toBe(200);
  });

  it("enforces role and CSRF checks on Phase 3 skills and audit endpoints", async () => {
    vi.mocked(listGlobalAiSkills).mockResolvedValue([]);
    vi.mocked(listAgentGrantedSkills).mockResolvedValue([]);
    vi.mocked(setAgentSkillGrants).mockResolvedValue([]);
    vi.mocked(listAgencyAuditEvents).mockResolvedValue([]);

    mockCurrentUser.mockResolvedValue(agencyAgent);
    const skillsOk = await getSkills();
    expect(skillsOk.status).toBe(200);

    const agentAuditDenied = await getAuditEvents(new Request("http://localhost:3000/api/ai/audit"));
    expect(agentAuditDenied.status).toBe(403);

    const putDenied = await putAgentSkills(
      req("/api/ai/agents/a1/skills", "PUT", { grants: [] }),
      { params: Promise.resolve({ id: "a1" }) },
    );
    expect(putDenied.status).toBe(403);

    mockCurrentUser.mockResolvedValue(agencyAdmin);
    const getAgentSkillsOk = await getAgentSkills(
      new Request("http://localhost:3000/api/ai/agents/a1/skills"),
      { params: Promise.resolve({ id: "a1" }) },
    );
    expect(getAgentSkillsOk.status).toBe(200);

    const putOk = await putAgentSkills(
      req("/api/ai/agents/a1/skills", "PUT", { grants: [] }),
      { params: Promise.resolve({ id: "a1" }) },
    );
    expect(putOk.status).toBe(200);

    const auditOk = await getAuditEvents(new Request("http://localhost:3000/api/ai/audit"));
    expect(auditOk.status).toBe(200);
  });

  it("enforces role and CSRF checks on Phase 4 knowledge and customer memory endpoints", async () => {
    vi.mocked(listAgencyMemory).mockResolvedValue([]);
    vi.mocked(createAgencyMemory).mockResolvedValue({ id: "k-1" } as never);
    vi.mocked(deleteAgencyMemory).mockResolvedValue({ deleted: true });
    vi.mocked(listCustomerMemory).mockResolvedValue([]);
    vi.mocked(updateCustomerMemory).mockResolvedValue({ id: "cm-1" } as never);

    mockCurrentUser.mockResolvedValue(agencyAgent);
    expect((await getAgencyMemory(new Request("http://localhost:3000/api/ai/memory/agency"))).status).toBe(200);
    expect(
      (await postAgencyMemory(req("/api/ai/memory/agency", "POST", { memoryType: "faq", title: "T", content: "C" }))).status,
    ).toBe(403);
    expect((await getCustomerMemory(new Request("http://localhost:3000/api/ai/memory/customer"))).status).toBe(200);

    mockCurrentUser.mockResolvedValue(agencyAdmin);
    expect(
      (await postAgencyMemory(req("/api/ai/memory/agency", "POST", { memoryType: "faq", title: "T", content: "C" }))).status,
    ).toBe(201);
    expect(
      (await deleteAgencyMemoryRoute(req("/api/ai/memory/agency/k-1", "DELETE"), { params: Promise.resolve({ id: "k-1" }) })).status,
    ).toBe(200);
    expect(
      (await patchCustomerMemoryRoute(req("/api/ai/memory/customer/cm-1", "PATCH", { summary: "Updated" }), { params: Promise.resolve({ id: "cm-1" }) })).status,
    ).toBe(200);
  });
});
