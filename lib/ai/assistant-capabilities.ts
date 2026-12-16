import type { AiAgentGrantedSkill, AiSkill } from "@/lib/ai/types";

export const ASSISTANT_PERSONALITY_OPTIONS = [
  {
    id: "warm_professional",
    label: "Friendly",
    description: "Warm, approachable, and helpful for everyday buyer & tenant enquiries.",
  },
  {
    id: "analytical_advisor",
    label: "Professional",
    description: "Structured, detail-oriented answers comparing prices, areas, and specifications.",
  },
  {
    id: "concise_direct",
    label: "Concise",
    description: "Short, direct replies tailored for fast WhatsApp chats.",
  },
  {
    id: "luxury_concierge",
    label: "Luxury",
    description: "Polished private-advisory tone for premium homes and villas.",
  },
] as const;

export type BusinessCapabilityId =
  | "answer_enquiries"
  | "find_properties"
  | "understand_requirements"
  | "save_preferences"
  | "create_enquiries"
  | "suggest_followups"
  | "request_site_visits";

export type BusinessCapabilityMeta = {
  id: BusinessCapabilityId;
  label: string;
  description: string;
  skillKeys: string[];
};

export const ASSISTANT_CAPABILITIES: readonly BusinessCapabilityMeta[] = [
  {
    id: "answer_enquiries",
    label: "Answer customer enquiries",
    description: "Evaluate buyer readiness, gauge priority, and reply with helpful next steps.",
    skillKeys: ["lead_qualification", "lead_priority_assessment"],
  },
  {
    id: "find_properties",
    label: "Find matching properties",
    description: "Search and recommend published listings from your agency inventory.",
    skillKeys: ["property_search", "property_matching"],
  },
  {
    id: "understand_requirements",
    label: "Understand customer requirements",
    description: "Identify budget, preferred areas, BHK count, and summarize key customer takeaways.",
    skillKeys: ["requirement_extraction", "conversation_summarization"],
  },
  {
    id: "save_preferences",
    label: "Save customer preferences",
    description: "Update enquiry notes and stage details in your CRM automatically.",
    skillKeys: ["enquiry_updates"],
  },
  {
    id: "create_enquiries",
    label: "Create CRM enquiries",
    description: "Register new buyer or tenant leads directly in your CRM pipeline.",
    skillKeys: ["enquiry_creation"],
  },
  {
    id: "suggest_followups",
    label: "Suggest follow-ups",
    description: "Draft polite check-in messages when buyers ask for updates or go quiet.",
    skillKeys: ["followup_generation"],
  },
  {
    id: "request_site_visits",
    label: "Request site visits",
    description: "Collect preferred dates & times for property tours (held for admin approval by default).",
    skillKeys: ["site_visit_requests"],
  },
] as const;

const WELCOME_BLOCK_REGEX = /^Welcome greeting to use when starting a new conversation:\n"((?:[^"\\]|\\.)*)"\n*(?:---\n*)?/;

export function parseWelcomeAndNotes(systemInstructions: string): {
  welcomeMessage: string;
  businessNotes: string;
} {
  const raw = (systemInstructions || "").trim();
  const match = raw.match(WELCOME_BLOCK_REGEX);
  if (!match) {
    return {
      welcomeMessage: "",
      businessNotes: raw,
    };
  }
  return {
    welcomeMessage: match[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\").trim(),
    businessNotes: raw.slice(match[0].length).trim(),
  };
}

export function composeSystemInstructions(welcomeMessage: string, businessNotes: string): string {
  const welcome = welcomeMessage.trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const notes = businessNotes.trim();
  if (welcome && notes) {
    return `Welcome greeting to use when starting a new conversation:\n"${welcome}"\n\n---\n${notes}`;
  }
  if (welcome) {
    return `Welcome greeting to use when starting a new conversation:\n"${welcome}"`;
  }
  return notes;
}

export function deriveCapabilityToggles(
  grantedSkills: AiAgentGrantedSkill[],
): Record<BusinessCapabilityId, boolean> {
  const enabledKeys = new Set(
    grantedSkills.filter((g) => g.grant.is_enabled).map((g) => g.skill.skill_key),
  );
  return {
    answer_enquiries: ASSISTANT_CAPABILITIES[0].skillKeys.some((k) => enabledKeys.has(k)),
    find_properties: ASSISTANT_CAPABILITIES[1].skillKeys.some((k) => enabledKeys.has(k)),
    understand_requirements: ASSISTANT_CAPABILITIES[2].skillKeys.some((k) => enabledKeys.has(k)),
    save_preferences: ASSISTANT_CAPABILITIES[3].skillKeys.some((k) => enabledKeys.has(k)),
    create_enquiries: ASSISTANT_CAPABILITIES[4].skillKeys.some((k) => enabledKeys.has(k)),
    suggest_followups: ASSISTANT_CAPABILITIES[5].skillKeys.some((k) => enabledKeys.has(k)),
    request_site_visits: ASSISTANT_CAPABILITIES[6].skillKeys.some((k) => enabledKeys.has(k)),
  };
}

export function buildSkillGrantPayload(
  toggles: Record<BusinessCapabilityId, boolean>,
  catalog: AiSkill[],
  existingGrants: AiAgentGrantedSkill[],
) {
  const enabledSkillKeys = new Set<string>();
  for (const cap of ASSISTANT_CAPABILITIES) {
    if (toggles[cap.id]) {
      for (const k of cap.skillKeys) enabledSkillKeys.add(k);
    }
  }
  const existingById = new Map(existingGrants.map((g) => [g.skill.id, g.grant]));

  return catalog.map((skill) => {
    const prev = existingById.get(skill.id);
    const shouldEnable = enabledSkillKeys.has(skill.skill_key) && skill.is_enabled;
    return {
      skillId: skill.id,
      isEnabled: shouldEnable,
      grantedPermissions:
        prev?.granted_permissions?.length
          ? prev.granted_permissions
          : skill.required_permissions,
      requireApprovalOverride: prev?.require_approval_override ?? null,
    };
  });
}
