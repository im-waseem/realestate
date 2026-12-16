export type AiProviderKey = "openai" | "anthropic" | "gemini" | "openrouter" | "openai_compatible";

export type AiAgentStatus = "draft" | "active" | "paused" | "archived";

export type AiConversationChannel = "studio" | "whatsapp" | "routine";

export type AiConversationStatus = "active" | "paused_for_human" | "closed";

export type AiMessageRole = "system" | "user" | "assistant" | "tool";

export type AiSkillRiskLevel = "low" | "medium" | "high";

export type AiToolExecutionStatus = "executed" | "approval_required" | "denied" | "failed";

export type AiAuditDecision = "" | "allow" | "deny" | "approval_required" | "error";

export type AiSkill = {
  id: string;
  skill_key: string;
  name: string;
  description: string;
  version: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  required_permissions: string[];
  risk_level: AiSkillRiskLevel;
  requires_approval: boolean;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
};

export type AiAgentSkill = {
  id: string;
  agency_id: string;
  agent_id: string;
  skill_id: string;
  is_enabled: boolean;
  require_approval_override: boolean | null;
  granted_permissions: string[];
  config: Record<string, unknown>;
  granted_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AiAgentGrantedSkill = {
  skill: AiSkill;
  grant: AiAgentSkill;
  effectiveRequiresApproval: boolean;
};

export type AiToolExecution = {
  id: string;
  agency_id: string;
  agent_id: string;
  conversation_id: string | null;
  skill_key: string;
  idempotency_key: string;
  status: AiToolExecutionStatus;
  arguments: Record<string, unknown>;
  result: Record<string, unknown>;
  error_message: string;
  latency_ms: number | null;
  created_at: string;
};

export type AiAuditEvent = {
  id: string;
  agency_id: string | null;
  agent_id: string | null;
  actor_id: string | null;
  actor_role: string;
  event_type: string;
  tool_name: string;
  decision: AiAuditDecision;
  entity_type: string;
  entity_id: string;
  idempotency_key: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type AiAgencyMemoryType =
  | "agency_info"
  | "business_instructions"
  | "faq"
  | "property_knowledge"
  | "communication_preferences"
  | "approved_policy";

export type AiAgencyMemory = {
  id: string;
  agency_id: string;
  memory_type: AiAgencyMemoryType;
  title: string;
  content: string;
  tags: string[];
  property_id: string | null;
  provenance: "manual" | "agency_profile_sync" | "property_sync" | "imported";
  source_ref: string;
  confidence: number;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AiCustomerMemoryType =
  | "requirements"
  | "budget"
  | "preferred_locations"
  | "property_type"
  | "language"
  | "recommendation"
  | "conversation_summary"
  | "pending_followup";

export type AiCustomerMemory = {
  id: string;
  agency_id: string;
  customer_key: string;
  whatsapp_contact_id: string | null;
  lead_id: string | null;
  memory_type: AiCustomerMemoryType;
  summary: string;
  structured_value: Record<string, unknown>;
  provenance: "conversation_extraction" | "manual" | "crm_sync" | "tool_execution";
  source_conversation_id: string | null;
  confidence: number;
  is_active: boolean;
  expires_at: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export const AGENCY_MEMORY_TYPES: Array<{ id: AiAgencyMemoryType; label: string }> = [
  { id: "agency_info", label: "Agency Info" },
  { id: "business_instructions", label: "Business Instructions" },
  { id: "faq", label: "FAQs" },
  { id: "property_knowledge", label: "Property Knowledge" },
  { id: "communication_preferences", label: "Communication Preferences" },
  { id: "approved_policy", label: "Approved Policies" },
];

export const CUSTOMER_MEMORY_TYPES: Array<{ id: AiCustomerMemoryType; label: string }> = [
  { id: "requirements", label: "Requirements" },
  { id: "budget", label: "Budget" },
  { id: "preferred_locations", label: "Preferred Locations" },
  { id: "property_type", label: "Property Type" },
  { id: "language", label: "Language" },
  { id: "recommendation", label: "Recommendations" },
  { id: "conversation_summary", label: "Conversation Summary" },
  { id: "pending_followup", label: "Pending Follow-up" },
];

export type AiProviderSafe = {
  id: string;
  provider_key: AiProviderKey;
  display_name: string;
  base_url: string;
  key_version: string;
  is_enabled: boolean;
  config: Record<string, unknown>;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AiProvider = AiProviderSafe & {
  encrypted_api_key: string;
};

export type AiModelCapabilities = {
  tool_calling?: boolean;
  json_mode?: boolean;
  streaming?: boolean;
};

export type AiModel = {
  id: string;
  provider_id: string;
  model_key: string;
  display_name: string;
  capabilities: AiModelCapabilities & Record<string, unknown>;
  context_window: number;
  max_output_tokens: number;
  input_cost_per_1m: number;
  output_cost_per_1m: number;
  credits_per_1k_tokens: number;
  is_enabled: boolean;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export type AiModelWithProvider = AiModel & {
  provider: Pick<AiProviderSafe, "id" | "provider_key" | "display_name" | "is_enabled"> | null;
};

export type AiAgentMemoryConfig = {
  agency_memory_enabled: boolean;
  customer_memory_enabled: boolean;
  transcript_retention_enabled: boolean;
  retention_days: number;
};

export type AiAgent = {
  id: string;
  agency_id: string;
  name: string;
  avatar: string;
  personality: string;
  system_instructions: string;
  language_preferences: string[];
  model_id: string | null;
  channel_scope: AiConversationChannel[];
  memory_config: AiAgentMemoryConfig;
  temperature: number;
  max_tokens: number;
  status: AiAgentStatus;
  is_default_whatsapp: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AiConversation = {
  id: string;
  agency_id: string;
  agent_id: string;
  channel: AiConversationChannel;
  whatsapp_contact_id: string | null;
  lead_id: string | null;
  started_by: string | null;
  title: string;
  status: AiConversationStatus;
  metadata: Record<string, unknown>;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AiTokenUsage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
};

export type AiMessage = {
  id: string;
  agency_id: string;
  conversation_id: string;
  agent_id: string;
  role: AiMessageRole;
  content: string;
  encrypted_content?: string;
  key_version?: string;
  is_encrypted: boolean;
  model_key: string;
  token_usage: AiTokenUsage & Record<string, unknown>;
  latency_ms: number | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export const AGENT_AVATAR_PRESETS = [
  { id: "compass", label: "Compass Advisor", symbol: "🧭" },
  { id: "building", label: "Property Specialist", symbol: "🏛️" },
  { id: "key", label: "Deal Closer", symbol: "🔑" },
  { id: "sparkles", label: "Concierge", symbol: "✦" },
  { id: "shield", label: "Compliance Guide", symbol: "🛡️" },
  { id: "leaf", label: "Namma Advisor", symbol: "🌿" },
] as const;

export const AGENT_PERSONALITY_PRESETS = [
  { id: "warm_professional", label: "Warm & Professional", description: "Clear, polite, consultative real estate guidance." },
  { id: "concise_direct", label: "Concise & Direct", description: "Short, factual answers optimized for WhatsApp." },
  { id: "luxury_concierge", label: "Luxury Concierge", description: "High-touch advisory tone for premium listings." },
  { id: "analytical_advisor", label: "Analytical Advisor", description: "Data-focused comparisons on price, area, and ROI." },
] as const;

export const AGENT_LANGUAGE_OPTIONS = [
  { code: "en", label: "English" },
  { code: "kn", label: "Kannada (ಕನ್ನಡ)" },
  { code: "hi", label: "Hindi (हिन्दी)" },
  { code: "ta", label: "Tamil (தமிழ்)" },
  { code: "te", label: "Telugu (తెలుగు)" },
  { code: "ml", label: "Malayalam (മലയാളം)" },
] as const;

export const DEFAULT_AGENT_MEMORY_CONFIG: AiAgentMemoryConfig = {
  agency_memory_enabled: true,
  customer_memory_enabled: true,
  transcript_retention_enabled: false,
  retention_days: 30,
};

export function getAvatarSymbol(avatarId: string): string {
  return AGENT_AVATAR_PRESETS.find((item) => item.id === avatarId)?.symbol ?? "✦";
}

export type AiRoutineTriggerType = "event" | "scheduled" | "recurring";

export type AiRoutineEventName =
  | "lead.created"
  | "whatsapp.after_hours"
  | "followup.due"
  | "lead.inactive"
  | "site_visit.upcoming"
  | "agent.notify";

export type AiRoutineKey =
  | "new_enquiry_response"
  | "after_hours_response"
  | "followup_reminder"
  | "inactive_lead_followup"
  | "site_visit_reminder"
  | "agent_notification"
  | "";

export type AiRoutineStatus = "active" | "paused";

export type AiRoutine = {
  id: string;
  agency_id: string;
  agent_id: string;
  routine_key: AiRoutineKey | string;
  name: string;
  description: string;
  trigger_type: AiRoutineTriggerType;
  event_name: AiRoutineEventName | null;
  cron_expression: string | null;
  scheduled_at: string | null;
  timezone: string;
  status: AiRoutineStatus;
  max_retries: number;
  config: Record<string, unknown>;
  last_run_at: string | null;
  next_run_at: string | null;
  failure_count: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AiRoutineRunStatus = "queued" | "running" | "completed" | "failed" | "skipped";

export type AiRoutineRun = {
  id: string;
  agency_id: string;
  routine_id: string;
  trigger_source: "event" | "schedule" | "manual" | "retry";
  idempotency_key: string;
  status: AiRoutineRunStatus;
  attempt: number;
  target_entity_type: string;
  target_entity_id: string;
  summary: string;
  error_message: string;
  metadata: Record<string, unknown>;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type AiApprovalCategory =
  | "sensitive_message"
  | "booking_confirmation"
  | "commercial_commitment"
  | "discount"
  | "crm_record_change";

export type AiApprovalStatus =
  | "pending"
  | "approved"
  | "modified_and_approved"
  | "rejected"
  | "executed"
  | "failed"
  | "expired";

export type AiApprovalRequest = {
  id: string;
  agency_id: string;
  agent_id: string;
  conversation_id: string | null;
  routine_run_id: string | null;
  tool_execution_id: string | null;
  skill_key: string;
  action_category: AiApprovalCategory;
  title: string;
  proposed_payload: Record<string, unknown>;
  modified_payload: Record<string, unknown> | null;
  rationale: string;
  status: AiApprovalStatus;
  reviewed_by: string | null;
  review_notes: string;
  reviewed_at: string | null;
  executed_at: string | null;
  execution_result: Record<string, unknown>;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AiJobType = "run_routine" | "execute_approved_action";

export type AiJobQueueStatus = "queued" | "processing" | "completed" | "failed" | "dead_letter";

export type AiJobQueueItem = {
  id: string;
  agency_id: string;
  routine_id: string | null;
  routine_run_id: string | null;
  approval_request_id: string | null;
  job_type: AiJobType;
  idempotency_key: string;
  payload: Record<string, unknown>;
  status: AiJobQueueStatus;
  attempts: number;
  max_attempts: number;
  run_after: string;
  locked_at: string | null;
  locked_by: string;
  last_error: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AiPlanTier = "free_trial" | "starter" | "growth" | "enterprise" | "custom";

export type AiAgencyEntitlement = {
  agency_id: string;
  plan_tier: AiPlanTier;
  monthly_credit_allowance: number;
  credit_balance: number;
  enforce_credit_limit: boolean;
  is_active: boolean;
  last_reset_at: string | null;
  next_reset_at: string | null;
  notes: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AiCreditTxType =
  | "monthly_grant"
  | "admin_topup"
  | "usage_deduction"
  | "refund"
  | "adjustment";

export type AiCreditLedgerEntry = {
  id: string;
  agency_id: string;
  tx_type: AiCreditTxType;
  amount: number;
  balance_after: number;
  reference_key: string;
  description: string;
  actor_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type AiUsageEvent = {
  id: string;
  agency_id: string;
  agent_id: string | null;
  conversation_id: string | null;
  message_id: string | null;
  routine_run_id: string | null;
  channel: AiConversationChannel;
  model_key: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  credits_charged: number;
  estimated_cost_usd: number;
  latency_ms: number | null;
  created_at: string;
};
