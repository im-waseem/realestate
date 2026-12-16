import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AiServiceError } from "@/lib/ai/access";
import type {
  AiAgent,
  AiAgentGrantedSkill,
  AiAgentSkill,
  AiSkill,
  AiSkillRiskLevel,
} from "@/lib/ai/types";
import {
  createAgencyLeadRecord,
  LEAD_INTENTS,
  LEAD_SOURCES,
  LEAD_STATUSES,
  updateAgencyLeadRecord,
} from "@/lib/crm/leads";
import {
  matchPropertiesForRequirements,
  searchAgencyProperties,
} from "@/lib/crm/properties";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

type DbClient = SupabaseClient<Database>;

export type SkillExecutionContext = {
  client: DbClient;
  agencyId: string;
  agent: AiAgent;
  actorUser?: Pick<User, "id" | "role" | "name">;
};

export type RegisteredSkillDefinition<
  TInput extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput extends z.ZodTypeAny = z.ZodTypeAny,
> = {
  skillKey: string;
  name: string;
  description: string;
  version: string;
  requiredPermissions: string[];
  riskLevel: AiSkillRiskLevel;
  requiresApproval: boolean;
  inputSchema: TInput;
  outputSchema: TOutput;
  jsonSchema: Record<string, unknown>;
  execute: (input: z.infer<TInput>, ctx: SkillExecutionContext) => Promise<z.infer<TOutput>>;
};

function extractBudgetFromText(text: string): number | null {
  const croreMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)\b/i);
  if (croreMatch) return Math.round(Number(croreMatch[1]) * 10_000_000);
  const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:l|lac|lakh|lakhs)\b/i);
  if (lakhMatch) return Math.round(Number(lakhMatch[1]) * 100_000);
  const kMatch = text.match(/(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) return Math.round(Number(kMatch[1]) * 1_000);
  const plainMatch = text.match(/(?:rs\.?|inr|₹)?\s*(\d{5,9})\b/i);
  if (plainMatch) return Number(plainMatch[1]);
  return null;
}

function extractBedroomsFromText(text: string): number | null {
  const bhkMatch = text.match(/(\d+)\s*(?:bhk|bed|bedroom|bedrooms)\b/i);
  if (bhkMatch) return Number(bhkMatch[1]);
  return null;
}

const leadQualificationSkill: RegisteredSkillDefinition = {
  skillKey: "lead_qualification",
  name: "Lead Qualification",
  description: "Evaluate buyer or tenant readiness, budget clarity, timeline, and missing qualifying questions.",
  version: "1.0.0",
  requiredPermissions: ["leads:read"],
  riskLevel: "low",
  requiresApproval: false,
  inputSchema: z.object({
    lead_id: z.string().trim().max(100).optional(),
    message_text: z.string().trim().min(1).max(4000),
    budget: z.number().nonnegative().optional(),
    timeline_days: z.number().int().nonnegative().optional(),
  }),
  outputSchema: z.object({
    tier: z.enum(["hot", "warm", "cold"]),
    score: z.number().int().min(0).max(100),
    missing_fields: z.array(z.string()),
    recommended_questions: z.array(z.string()),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      lead_id: { type: "string" },
      message_text: { type: "string" },
      budget: { type: "number" },
      timeline_days: { type: "number" },
    },
    required: ["message_text"],
  },
  async execute(raw) {
    const input = raw as { message_text: string; budget?: number; timeline_days?: number };
    const text = input.message_text.toLowerCase();
    const detectedBudget = input.budget ?? extractBudgetFromText(text);
    const detectedBeds = extractBedroomsFromText(text);
    const hasIntent = /\b(buy|rent|lease|sell|purchase|plot|villa|apartment|flat|office|shop)\b/i.test(text);
    const hasLocation = /\b(in|near|around|at)\s+[a-z]{3,}/i.test(text);

    let score = 20;
    const missing_fields: string[] = [];
    const recommended_questions: string[] = [];

    if (detectedBudget && detectedBudget > 0) score += 25;
    else {
      missing_fields.push("budget");
      recommended_questions.push("What budget range are you considering?");
    }

    if (hasIntent) score += 20;
    else {
      missing_fields.push("intent");
      recommended_questions.push("Are you looking to buy, rent, or lease?");
    }

    if (hasLocation) score += 15;
    else {
      missing_fields.push("preferred_location");
      recommended_questions.push("Which localities or neighborhoods do you prefer?");
    }

    if (detectedBeds !== null) score += 10;
    if (input.timeline_days !== undefined && input.timeline_days <= 45) score += 10;
    else if (/\b(urgent|immediate|this week|this month|soon)\b/i.test(text)) score += 10;
    else recommended_questions.push("When are you planning to move or finalize?");

    const tier = score >= 75 ? "hot" : score >= 45 ? "warm" : "cold";
    return { tier, score: Math.min(score, 100), missing_fields, recommended_questions };
  },
};

const propertySearchSkill: RegisteredSkillDefinition = {
  skillKey: "property_search",
  name: "Property Search",
  description: "Search agency property listings by intent, category, type, city, locality, price, and bedrooms.",
  version: "1.0.0",
  requiredPermissions: ["properties:read"],
  riskLevel: "low",
  requiresApproval: false,
  inputSchema: z.object({
    query: z.string().trim().max(200).optional(),
    intent: z.enum(["sale", "rent", "lease"]).optional(),
    property_type: z.string().trim().max(80).optional(),
    city: z.string().trim().max(100).optional(),
    locality: z.string().trim().max(100).optional(),
    min_price: z.number().nonnegative().optional(),
    max_price: z.number().nonnegative().optional(),
    min_beds: z.number().int().min(0).max(50).optional(),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  outputSchema: z.object({
    matches: z.array(z.record(z.string(), z.unknown())),
    total: z.number().int().nonnegative(),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      query: { type: "string" },
      intent: { type: "string", enum: ["sale", "rent", "lease"] },
      property_type: { type: "string" },
      city: { type: "string" },
      locality: { type: "string" },
      min_price: { type: "number" },
      max_price: { type: "number" },
      min_beds: { type: "number" },
      limit: { type: "number" },
    },
  },
  async execute(raw, ctx) {
    const input = raw as {
      query?: string;
      intent?: "sale" | "rent" | "lease";
      property_type?: string;
      city?: string;
      locality?: string;
      min_price?: number;
      max_price?: number;
      min_beds?: number;
      limit?: number;
    };
    const matches = await searchAgencyProperties(ctx.client, {
      agencyId: ctx.agencyId,
      query: input.query,
      intent: input.intent,
      propertyType: input.property_type,
      city: input.city,
      locality: input.locality,
      minPrice: input.min_price,
      maxPrice: input.max_price,
      minBeds: input.min_beds,
      limit: input.limit,
    });
    return {
      matches: matches as unknown as Array<Record<string, unknown>>,
      total: matches.length,
    };
  },
};

const propertyMatchingSkill: RegisteredSkillDefinition = {
  skillKey: "property_matching",
  name: "Property Matching",
  description: "Score and rank agency properties against customer budget, location, and bedroom preferences.",
  version: "1.0.0",
  requiredPermissions: ["properties:read", "leads:read"],
  riskLevel: "low",
  requiresApproval: false,
  inputSchema: z.object({
    intent: z.enum(["sale", "rent", "lease"]).optional(),
    property_type: z.string().trim().max(80).optional(),
    city: z.string().trim().max(100).optional(),
    locality: z.string().trim().max(100).optional(),
    budget_max: z.number().positive().optional(),
    min_beds: z.number().int().min(0).max(50).optional(),
    limit: z.number().int().min(1).max(15).optional(),
  }),
  outputSchema: z.object({
    recommendations: z.array(z.record(z.string(), z.unknown())),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      intent: { type: "string", enum: ["sale", "rent", "lease"] },
      property_type: { type: "string" },
      city: { type: "string" },
      locality: { type: "string" },
      budget_max: { type: "number" },
      min_beds: { type: "number" },
      limit: { type: "number" },
    },
  },
  async execute(raw, ctx) {
    const input = raw as {
      intent?: "sale" | "rent" | "lease";
      property_type?: string;
      city?: string;
      locality?: string;
      budget_max?: number;
      min_beds?: number;
      limit?: number;
    };
    const recommendations = await matchPropertiesForRequirements(ctx.client, {
      agencyId: ctx.agencyId,
      intent: input.intent,
      propertyType: input.property_type,
      city: input.city,
      locality: input.locality,
      budgetMax: input.budget_max,
      minBeds: input.min_beds,
      limit: input.limit,
    });
    return {
      recommendations: recommendations as unknown as Array<Record<string, unknown>>,
    };
  },
};

const requirementExtractionSkill: RegisteredSkillDefinition = {
  skillKey: "customer_requirement_extraction",
  name: "Customer Requirement Extraction",
  description: "Extract structured real estate requirements (intent, budget, localities, property type, bedrooms) from text.",
  version: "1.0.0",
  requiredPermissions: ["leads:read"],
  riskLevel: "low",
  requiresApproval: false,
  inputSchema: z.object({
    text: z.string().trim().min(1).max(4000),
  }),
  outputSchema: z.object({
    intent: z.enum(["buy", "rent", "lease", "sell", "unknown"]),
    budget_max: z.number().nullable(),
    locations: z.array(z.string()),
    property_type: z.string().nullable(),
    bedrooms: z.number().int().nullable(),
  }),
  jsonSchema: {
    type: "object",
    properties: { text: { type: "string" } },
    required: ["text"],
  },
  async execute(raw) {
    const { text } = raw as { text: string };
    const lower = text.toLowerCase();
    const intent = /\brent\b/.test(lower)
      ? "rent"
      : /\blease\b/.test(lower)
        ? "lease"
        : /\bsell\b/.test(lower)
          ? "sell"
          : /\b(buy|purchase|looking for)\b/.test(lower)
            ? "buy"
            : "unknown";
    const propertyTypes = ["Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Plot", "Office", "Shop", "Warehouse"];
    const property_type = propertyTypes.find((t) => lower.includes(t.toLowerCase())) ?? null;
    const locMatches = [...text.matchAll(/\b(?:in|near|around|at)\s+([A-Z][a-zA-Z0-9\s-]{2,30})/g)].map((m) =>
      m[1]!.trim(),
    );

    return {
      intent,
      budget_max: extractBudgetFromText(text),
      locations: [...new Set(locMatches)],
      property_type,
      bedrooms: extractBedroomsFromText(text),
    };
  },
};

const enquiryCreationSkill: RegisteredSkillDefinition = {
  skillKey: "enquiry_creation",
  name: "Enquiry Creation",
  description: "Create a new CRM customer enquiry for the active agency using validated contact and requirement details.",
  version: "1.0.0",
  requiredPermissions: ["leads:write"],
  riskLevel: "medium",
  requiresApproval: false,
  inputSchema: z.object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().regex(/^[+\d ()-]{7,25}$/, "Enter a valid phone number."),
    email: z.string().trim().email().max(254).optional().or(z.literal("")),
    intent: z.enum(LEAD_INTENTS),
    requirements: z.string().trim().min(2).max(2000),
    property_id: z.string().trim().max(100).optional(),
    source: z.enum(LEAD_SOURCES).optional().default("other"),
    notes: z.string().trim().max(4000).optional(),
  }),
  outputSchema: z.object({
    lead_id: z.string(),
    status: z.string(),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      name: { type: "string" },
      phone: { type: "string" },
      email: { type: "string" },
      intent: { type: "string", enum: [...LEAD_INTENTS] },
      requirements: { type: "string" },
      property_id: { type: "string" },
      source: { type: "string", enum: [...LEAD_SOURCES] },
      notes: { type: "string" },
    },
    required: ["name", "phone", "intent", "requirements"],
  },
  async execute(raw, ctx) {
    const input = raw as {
      name: string;
      phone: string;
      email?: string;
      intent: (typeof LEAD_INTENTS)[number];
      requirements: string;
      property_id?: string;
      source?: (typeof LEAD_SOURCES)[number];
      notes?: string;
    };
    const created = await createAgencyLeadRecord(ctx.client, {
      agencyId: ctx.agencyId,
      actorName: ctx.actorUser?.name || `AI:${ctx.agent.name}`,
      requireApprovedAgency: true,
      name: input.name,
      phone: input.phone,
      email: input.email || "",
      source: input.source ?? "other",
      intent: input.intent,
      requirements: input.requirements,
      propertyId: input.property_id ?? null,
      notes: input.notes || "",
    });
    return { lead_id: created.id, status: created.status };
  },
};

const enquiryUpdatesSkill: RegisteredSkillDefinition = {
  skillKey: "enquiry_updates",
  name: "Enquiry Updates",
  description: "Update stage, notes, requirements, or property link on an existing agency CRM enquiry.",
  version: "1.0.0",
  requiredPermissions: ["leads:write"],
  riskLevel: "medium",
  requiresApproval: false,
  inputSchema: z.object({
    lead_id: z.string().trim().min(1).max(100),
    status: z.enum(LEAD_STATUSES).optional(),
    notes: z.string().trim().max(4000).optional(),
    requirements: z.string().trim().min(2).max(2000).optional(),
    property_id: z.string().trim().max(100).nullable().optional(),
  }),
  outputSchema: z.object({
    lead_id: z.string(),
    status: z.string(),
    updated: z.boolean(),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      lead_id: { type: "string" },
      status: { type: "string", enum: [...LEAD_STATUSES] },
      notes: { type: "string" },
      requirements: { type: "string" },
      property_id: { type: "string" },
    },
    required: ["lead_id"],
  },
  async execute(raw, ctx) {
    const input = raw as {
      lead_id: string;
      status?: (typeof LEAD_STATUSES)[number];
      notes?: string;
      requirements?: string;
      property_id?: string | null;
    };
    const updated = await updateAgencyLeadRecord(ctx.client, {
      leadId: input.lead_id,
      agencyId: ctx.agencyId,
      isSuperAdmin: false,
      actorName: ctx.actorUser?.name || `AI:${ctx.agent.name}`,
      status: input.status,
      notes: input.notes,
      requirements: input.requirements,
      propertyId: input.property_id,
    });
    return { lead_id: updated.id, status: updated.status, updated: true };
  },
};

const followUpGenerationSkill: RegisteredSkillDefinition = {
  skillKey: "follow_up_generation",
  name: "Follow-up Generation",
  description: "Generate a polite, policy-compliant follow-up message draft and recommended timing for a lead.",
  version: "1.0.0",
  requiredPermissions: ["leads:read", "properties:read"],
  riskLevel: "low",
  requiresApproval: false,
  inputSchema: z.object({
    customer_name: z.string().trim().min(1).max(100),
    intent: z.enum(["buy", "sell", "rent", "lease"]).optional().default("buy"),
    stage: z.string().trim().max(40).optional().default("new"),
    context: z.string().trim().max(1000).optional().default(""),
    language: z.string().trim().max(10).optional().default("en"),
  }),
  outputSchema: z.object({
    draft_message: z.string(),
    suggested_channel: z.enum(["whatsapp", "phone", "email"]),
    recommended_delay_hours: z.number().int().positive(),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      customer_name: { type: "string" },
      intent: { type: "string" },
      stage: { type: "string" },
      context: { type: "string" },
      language: { type: "string" },
    },
    required: ["customer_name"],
  },
  async execute(raw) {
    const input = raw as { customer_name: string; intent: string; stage: string; context: string };
    const topic = input.context ? ` regarding ${input.context}` : ` for your ${input.intent} requirement`;
    const draft_message = `Hello ${input.customer_name}, checking in from our real estate team${topic}. Let us know if you would like updated options or a site visit slot this week.`;
    const recommended_delay_hours = input.stage === "visit scheduled" ? 4 : 24;
    return {
      draft_message,
      suggested_channel: "whatsapp" as const,
      recommended_delay_hours,
    };
  },
};

const siteVisitRequestsSkill: RegisteredSkillDefinition = {
  skillKey: "site_visit_requests",
  name: "Site Visit Requests",
  description: "Propose and schedule a property site visit for a CRM enquiry (requires human approval before committing).",
  version: "1.0.0",
  requiredPermissions: ["leads:write", "visits:schedule"],
  riskLevel: "high",
  requiresApproval: true,
  inputSchema: z.object({
    lead_id: z.string().trim().min(1).max(100),
    property_id: z.string().trim().max(100).optional(),
    preferred_date: z.string().trim().min(4).max(40),
    preferred_time: z.string().trim().max(40).optional().default("11:00"),
    notes: z.string().trim().max(500).optional().default(""),
  }),
  outputSchema: z.object({
    lead_id: z.string(),
    status: z.string(),
    scheduled_for: z.string(),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      lead_id: { type: "string" },
      property_id: { type: "string" },
      preferred_date: { type: "string" },
      preferred_time: { type: "string" },
      notes: { type: "string" },
    },
    required: ["lead_id", "preferred_date"],
  },
  async execute(raw, ctx) {
    const input = raw as {
      lead_id: string;
      property_id?: string;
      preferred_date: string;
      preferred_time: string;
      notes: string;
    };
    const scheduledFor = `${input.preferred_date} ${input.preferred_time}`.trim();
    const updated = await updateAgencyLeadRecord(ctx.client, {
      leadId: input.lead_id,
      agencyId: ctx.agencyId,
      isSuperAdmin: false,
      actorName: ctx.actorUser?.name || `AI:${ctx.agent.name}`,
      status: "visit scheduled",
      ...(input.property_id ? { propertyId: input.property_id } : {}),
      notes: `Site visit scheduled for ${scheduledFor}${input.notes ? ` — ${input.notes}` : ""}`.slice(0, 4000),
    });
    return {
      lead_id: updated.id,
      status: updated.status,
      scheduled_for: scheduledFor,
    };
  },
};

const conversationSummarizationSkill: RegisteredSkillDefinition = {
  skillKey: "conversation_summarization",
  name: "Conversation Summarization",
  description: "Summarize customer goals, preferences, objections, and next actions from a conversation transcript.",
  version: "1.0.0",
  requiredPermissions: ["conversations:read"],
  riskLevel: "low",
  requiresApproval: false,
  inputSchema: z.object({
    transcript: z.string().trim().min(5).max(16000),
  }),
  outputSchema: z.object({
    summary: z.string(),
    key_points: z.array(z.string()),
    next_step: z.string(),
  }),
  jsonSchema: {
    type: "object",
    properties: { transcript: { type: "string" } },
    required: ["transcript"],
  },
  async execute(raw) {
    const { transcript } = raw as { transcript: string };
    const lines = transcript
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const key_points = lines.slice(-5).map((l) => l.slice(0, 180));
    const budget = extractBudgetFromText(transcript);
    const beds = extractBedroomsFromText(transcript);
    const summaryParts = [
      `Reviewed ${lines.length} conversation turn(s).`,
      ...(beds ? [`Bedroom preference: ${beds} BHK.`] : []),
      ...(budget ? [`Mentioned budget: INR ${budget.toLocaleString("en-IN")}.`] : []),
    ];
    return {
      summary: summaryParts.join(" "),
      key_points,
      next_step: "Share matching listings and confirm preferred site visit availability.",
    };
  },
};

const leadPriorityAssessmentSkill: RegisteredSkillDefinition = {
  skillKey: "lead_priority_assessment",
  name: "Lead Priority Assessment",
  description: "Assess lead urgency and priority tier based on stage, budget readiness, and engagement.",
  version: "1.0.0",
  requiredPermissions: ["leads:read"],
  riskLevel: "low",
  requiresApproval: false,
  inputSchema: z.object({
    lead_id: z.string().trim().max(100).optional(),
    stage: z.string().trim().max(40).optional().default("new"),
    requirements: z.string().trim().min(1).max(2000),
    has_budget: z.boolean().optional(),
    requested_visit: z.boolean().optional(),
  }),
  outputSchema: z.object({
    priority: z.enum(["p1_urgent", "p2_high", "p3_normal", "p4_nurture"]),
    score: z.number().int().min(0).max(100),
    rationale: z.string(),
  }),
  jsonSchema: {
    type: "object",
    properties: {
      lead_id: { type: "string" },
      stage: { type: "string" },
      requirements: { type: "string" },
      has_budget: { type: "boolean" },
      requested_visit: { type: "boolean" },
    },
    required: ["requirements"],
  },
  async execute(raw) {
    const input = raw as {
      stage: string;
      requirements: string;
      has_budget?: boolean;
      requested_visit?: boolean;
    };
    let score = 25;
    const reasons: string[] = [];

    if (input.stage === "negotiating" || input.stage === "visit scheduled" || input.stage === "visit") {
      score += 35;
      reasons.push(`Active stage (${input.stage})`);
    } else if (input.stage === "contacted") {
      score += 15;
    }

    if (input.has_budget || extractBudgetFromText(input.requirements)) {
      score += 20;
      reasons.push("Clear budget");
    }
    if (input.requested_visit || /\b(visit|tour|inspect|see)\b/i.test(input.requirements)) {
      score += 20;
      reasons.push("Requested property visit");
    }

    const priority =
      score >= 80 ? "p1_urgent" : score >= 60 ? "p2_high" : score >= 40 ? "p3_normal" : "p4_nurture";
    return {
      priority,
      score: Math.min(score, 100),
      rationale: reasons.length ? reasons.join("; ") : "Standard inbound enquiry.",
    };
  },
};

export const REAL_ESTATE_SKILLS: RegisteredSkillDefinition[] = [
  leadQualificationSkill,
  propertySearchSkill,
  propertyMatchingSkill,
  requirementExtractionSkill,
  enquiryCreationSkill,
  enquiryUpdatesSkill,
  followUpGenerationSkill,
  siteVisitRequestsSkill,
  conversationSummarizationSkill,
  leadPriorityAssessmentSkill,
];

const SKILL_MAP = new Map(REAL_ESTATE_SKILLS.map((s) => [s.skillKey, s]));

export function getRegisteredSkillDefinition(skillKey: string): RegisteredSkillDefinition | null {
  return SKILL_MAP.get(skillKey) ?? null;
}

export async function listGlobalAiSkills(options: {
  includeDisabled?: boolean;
} = {}): Promise<AiSkill[]> {
  const admin = createSupabaseAdminClient();
  let query = admin.from("ai_skills").select("*").order("name");
  if (!options.includeDisabled) {
    query = query.eq("is_enabled", true);
  }
  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load AI skills registry: ${error.message}`, 500);
  }
  return (data || []) as AiSkill[];
}

export async function listAgentGrantedSkills(options: {
  agencyId: string;
  agentId: string;
}): Promise<AiAgentGrantedSkill[]> {
  const admin = createSupabaseAdminClient();
  const [skillsRes, grantsRes] = await Promise.all([
    admin.from("ai_skills").select("*").eq("is_enabled", true).order("name"),
    admin
      .from("ai_agent_skills")
      .select("*")
      .eq("agency_id", options.agencyId)
      .eq("agent_id", options.agentId)
      .eq("is_enabled", true),
  ]);

  if (skillsRes.error) {
    throw new AiServiceError(`Unable to load skills catalog: ${skillsRes.error.message}`, 500);
  }
  if (grantsRes.error) {
    throw new AiServiceError(`Unable to load agent skill grants: ${grantsRes.error.message}`, 500);
  }

  const skillById = new Map(((skillsRes.data || []) as AiSkill[]).map((s) => [s.id, s]));
  const grants = (grantsRes.data || []) as AiAgentSkill[];

  return grants
    .map((grant) => {
      const skill = skillById.get(grant.skill_id);
      if (!skill) return null;
      return {
        skill,
        grant,
        effectiveRequiresApproval:
          grant.require_approval_override !== null && grant.require_approval_override !== undefined
            ? grant.require_approval_override
            : skill.requires_approval,
      };
    })
    .filter((item): item is AiAgentGrantedSkill => item !== null);
}

export const agentSkillGrantInputSchema = z.object({
  grants: z.array(
    z.object({
      skillId: z.string().uuid(),
      isEnabled: z.boolean(),
      requireApprovalOverride: z.boolean().nullable().optional().default(null),
    }),
  ),
});

export async function setAgentSkillGrants(options: {
  user: User;
  agencyId: string;
  agentId: string;
  rawBody: unknown;
}): Promise<AiAgentGrantedSkill[]> {
  if (options.user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can manage agent skill permissions.", 403);
  }
  const parsed = agentSkillGrantInputSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid skill grants payload.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { data: agent } = await admin
    .from("ai_agents")
    .select("id,agency_id")
    .eq("id", options.agentId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (!agent) {
    throw new AiServiceError("AI agent not found in your agency.", 404);
  }

  const { data: allSkills, error: skillsErr } = await admin
    .from("ai_skills")
    .select("id,required_permissions,is_enabled");
  if (skillsErr) {
    throw new AiServiceError(`Unable to verify skills: ${skillsErr.message}`, 500);
  }
  const skillMap = new Map(
    ((allSkills || []) as Array<{ id: string; required_permissions: string[]; is_enabled: boolean }>).map((s) => [
      s.id,
      s,
    ]),
  );

  for (const grant of parsed.data.grants) {
    const skill = skillMap.get(grant.skillId);
    if (!skill || (!skill.is_enabled && grant.isEnabled)) {
      throw new AiServiceError("One or more selected skills are disabled or unavailable.", 400);
    }

    const { error: upsertErr } = await admin.from("ai_agent_skills").upsert(
      {
        agency_id: options.agencyId,
        agent_id: options.agentId,
        skill_id: grant.skillId,
        is_enabled: grant.isEnabled,
        require_approval_override: grant.requireApprovalOverride,
        granted_permissions: grant.isEnabled ? skill.required_permissions : [],
        granted_by: options.user.id,
      },
      { onConflict: "agent_id,skill_id" },
    );
    if (upsertErr) {
      throw new AiServiceError(`Unable to update skill grant: ${upsertErr.message}`, 500);
    }
  }

  return listAgentGrantedSkills({ agencyId: options.agencyId, agentId: options.agentId });
}
