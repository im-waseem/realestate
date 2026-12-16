import { describe, expect, it } from "vitest";
import { getAiAccessSummary } from "@/lib/ai/navigation";
import {
  ASSISTANT_CAPABILITIES,
  ASSISTANT_PERSONALITY_OPTIONS,
  buildSkillGrantPayload,
  composeSystemInstructions,
  deriveCapabilityToggles,
  parseWelcomeAndNotes,
  type BusinessCapabilityId,
} from "@/lib/ai/assistant-capabilities";
import type { AiAgentGrantedSkill, AiSkill } from "@/lib/ai/types";

function makeSkill(skill_key: string, id: string, is_enabled = true): AiSkill {
  return {
    id,
    skill_key,
    name: skill_key,
    description: `${skill_key} description`,
    version: "1.0.0",
    risk_level: "low",
    requires_approval: skill_key === "site_visit_requests",
    required_permissions: ["crm.leads.read"],
    input_schema: {},
    output_schema: {},
    is_enabled,
    metadata: {},
  };
}

describe("AI Studio UX Simplification — Navigation & Capabilities Mapping", () => {
  const baseFeatures = {
    home_loans: false,
    loans: false,
    tools: false,
    real_estate_guide: false,
    whatsapp: true,
    ai_agents: true,
  };

  it("exposes exactly the 4 simplified primary sections for enabled agency admins and preserves super_admin nav", () => {
    const adminSummary = getAiAccessSummary({
      user: {
        role: "agency_admin",
        agency_id: "ag-1",
        agency_status: "approved",
        agency_is_active: true,
        features: baseFeatures,
      },
      globalEnabled: true,
    });

    expect(adminSummary.canAccessStudio).toBe(true);
    expect(adminSummary.canManageAgents).toBe(true);
    expect(adminSummary.isSuperAdmin).toBe(false);
    expect(adminSummary.navItems.map((item) => item.href)).toEqual([
      "/dashboard/ai",
      "/dashboard/ai/assistant",
      "/dashboard/ai/whatsapp",
      "/dashboard/ai/follow-ups",
    ]);

    const agentSummary = getAiAccessSummary({
      user: {
        role: "agent",
        agency_id: "ag-1",
        agency_status: "approved",
        agency_is_active: true,
        features: baseFeatures,
      },
      globalEnabled: true,
    });

    expect(agentSummary.canAccessStudio).toBe(true);
    expect(agentSummary.canManageAgents).toBe(false);
    expect(agentSummary.navItems).toHaveLength(4);

    const superSummary = getAiAccessSummary({
      user: { role: "super_admin" },
      globalEnabled: true,
    });
    expect(superSummary.isSuperAdmin).toBe(true);
    expect(superSummary.navItems).toEqual([
      {
        label: "AI Providers & Models",
        href: "/dashboard/admin/ai",
        icon: "sparkles",
      },
    ]);
  });

  it("denies studio access cleanly when global flag or agency entitlement is off", () => {
    const blocked = getAiAccessSummary({
      user: {
        role: "agency_admin",
        agency_id: "ag-1",
        agency_status: "approved",
        agency_is_active: true,
        features: { ...baseFeatures, ai_agents: false },
      },
      globalEnabled: true,
    });

    expect(blocked.canAccessStudio).toBe(false);
    expect(blocked.navItems).toEqual([]);
  });

  it("round-trips welcome messages and business notes without corrupting custom instructions", () => {
    const combined = composeSystemInstructions(
      'Namaste! Welcome to "Sunrise Homes".',
      "Focus on 2BHK and 3BHK apartments in Whitefield.",
    );
    const parsed = parseWelcomeAndNotes(combined);
    expect(parsed.welcomeMessage).toBe('Namaste! Welcome to "Sunrise Homes".');
    expect(parsed.businessNotes).toBe("Focus on 2BHK and 3BHK apartments in Whitefield.");

    const onlyNotes = parseWelcomeAndNotes("Plain instructions only.");
    expect(onlyNotes.welcomeMessage).toBe("");
    expect(onlyNotes.businessNotes).toBe("Plain instructions only.");
  });

  it("maps business capability switches to underlying skill grants while respecting globally disabled skills", () => {
    expect(ASSISTANT_PERSONALITY_OPTIONS.map((p) => p.label)).toEqual([
      "Friendly",
      "Professional",
      "Concise",
      "Luxury",
    ]);

    const catalog: AiSkill[] = [
      makeSkill("lead_qualification", "s1", true),
      makeSkill("lead_priority_assessment", "s2", true),
      makeSkill("property_search", "s3", true),
      makeSkill("property_matching", "s4", false), // globally disabled
      makeSkill("site_visit_requests", "s5", true),
    ];

    const existingGrants: AiAgentGrantedSkill[] = [
      {
        grant: {
          id: "g5",
          agent_id: "a1",
          skill_id: "s5",
          is_enabled: false,
          granted_permissions: ["crm.leads.read", "ai.approvals.request"],
          require_approval_override: true,
        },
        skill: catalog[4],
      },
    ];

    const toggles: Record<BusinessCapabilityId, boolean> = {
      answer_enquiries: true,
      find_properties: true,
      understand_requirements: false,
      save_preferences: false,
      create_enquiries: false,
      suggest_followups: false,
      request_site_visits: true,
    };

    const payload = buildSkillGrantPayload(toggles, catalog, existingGrants);
    const byId = new Map(payload.map((p) => [p.skillId, p]));

    expect(byId.get("s1")?.isEnabled).toBe(true);
    expect(byId.get("s2")?.isEnabled).toBe(true);
    expect(byId.get("s3")?.isEnabled).toBe(true);
    // Globally disabled skill cannot be forced on from UI toggles
    expect(byId.get("s4")?.isEnabled).toBe(false);
    // Preserves previous approval override & explicit permissions
    expect(byId.get("s5")?.isEnabled).toBe(true);
    expect(byId.get("s5")?.requireApprovalOverride).toBe(true);
    expect(byId.get("s5")?.grantedPermissions).toEqual(["crm.leads.read", "ai.approvals.request"]);

    const derived = deriveCapabilityToggles([
      {
        grant: {
          id: "g3",
          agent_id: "a1",
          skill_id: "s3",
          is_enabled: true,
          granted_permissions: ["crm.properties.read"],
          require_approval_override: null,
        },
        skill: catalog[2],
      },
    ]);

    expect(ASSISTANT_CAPABILITIES).toHaveLength(7);
    expect(derived.find_properties).toBe(true);
    expect(derived.create_enquiries).toBe(false);
  });
});
