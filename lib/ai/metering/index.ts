import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AiServiceError, isGlobalAiEnabled } from "@/lib/ai/access";
import { listApprovedAiModels, listSafeAiProviders } from "@/lib/ai/providers/registry";
import { listGlobalAiSkills } from "@/lib/ai/skills/registry";
import type {
  AiAgencyEntitlement,
  AiAgent,
  AiAuditEvent,
  AiConversationChannel,
  AiCreditLedgerEntry,
  AiCreditTxType,
  AiJobQueueItem,
  AiPlanTier,
  AiSkill,
  AiTokenUsage,
  AiUsageEvent,
} from "@/lib/ai/types";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export function calculateUsageMetrics(options: {
  usage: AiTokenUsage;
  creditsPer1kTokens?: number;
  inputCostPer1m?: number;
  outputCostPer1m?: number;
}): {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  creditsCharged: number;
  estimatedCostUsd: number;
} {
  const promptTokens = Math.max(0, Math.trunc(options.usage.prompt_tokens ?? 0));
  const completionTokens = Math.max(0, Math.trunc(options.usage.completion_tokens ?? 0));
  const totalTokens = Math.max(
    promptTokens + completionTokens,
    Math.trunc(options.usage.total_tokens ?? 0),
  );
  const creditsRate = Math.max(0, options.creditsPer1kTokens ?? 1);
  const inCost = Math.max(0, options.inputCostPer1m ?? 0);
  const outCost = Math.max(0, options.outputCostPer1m ?? 0);

  const creditsCharged =
    totalTokens > 0 && creditsRate > 0
      ? Math.max(0.01, roundTo((totalTokens / 1000) * creditsRate, 4))
      : 0;
  const estimatedCostUsd = roundTo(
    (promptTokens / 1_000_000) * inCost + (completionTokens / 1_000_000) * outCost,
    6,
  );

  return {
    promptTokens,
    completionTokens,
    totalTokens,
    creditsCharged,
    estimatedCostUsd,
  };
}

export async function checkAgencyCreditPreflight(options: {
  agencyId: string;
}): Promise<AiAgencyEntitlement | null> {
  const admin = createSupabaseAdminClient();
  const { data: entRow } = await admin
    .from("ai_agency_entitlements")
    .select("*")
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (!entRow) return null;
  const ent = entRow as AiAgencyEntitlement;

  if (!ent.is_active) {
    throw new AiServiceError("AI entitlement is suspended for this agency.", 403);
  }
  if (ent.enforce_credit_limit && Number(ent.credit_balance) <= 0) {
    throw new AiServiceError(
      "AI credit balance is exhausted. Request a credit allocation from platform admin.",
      402,
    );
  }
  return ent;
}

export async function recordUsageAndDeductCredits(options: {
  agencyId: string;
  agentId?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  routineRunId?: string | null;
  channel: AiConversationChannel;
  modelKey: string;
  usage: AiTokenUsage;
  creditsPer1kTokens?: number;
  inputCostPer1m?: number;
  outputCostPer1m?: number;
  latencyMs?: number | null;
  referenceKey?: string;
}): Promise<{
  creditsCharged: number;
  estimatedCostUsd: number;
  balanceAfter: number | null;
}> {
  const admin = createSupabaseAdminClient();
  const metrics = calculateUsageMetrics({
    usage: options.usage,
    creditsPer1kTokens: options.creditsPer1kTokens,
    inputCostPer1m: options.inputCostPer1m,
    outputCostPer1m: options.outputCostPer1m,
  });

  let balanceAfter: number | null = null;
  const { data: entRow } = await admin
    .from("ai_agency_entitlements")
    .select("agency_id,enforce_credit_limit,is_active")
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (entRow) {
    const { data: deductRows, error: deductErr } = await admin.rpc(
      "realty_deduct_ai_credits",
      {
        target_agency_id: options.agencyId,
        credits_amount: metrics.creditsCharged,
        reference_key: (options.referenceKey || `usage:${randomUUID()}`).slice(0, 160),
        description: `${options.channel} turn (${options.modelKey || "model"}, ${metrics.totalTokens} tokens)`,
        event_metadata: {
          agent_id: options.agentId ?? null,
          conversation_id: options.conversationId ?? null,
          model_key: options.modelKey,
          total_tokens: metrics.totalTokens,
        },
      },
    );

    if (deductErr) {
      throw new AiServiceError(`Credit deduction failed: ${deductErr.message}`, 500);
    }

    const row = Array.isArray(deductRows) ? deductRows[0] : null;
    if (row && !row.allowed) {
      await admin.from("ai_audit_events").insert({
        agency_id: options.agencyId,
        agent_id: options.agentId ?? null,
        actor_role: "system",
        event_type: "usage.denied.insufficient_credits",
        tool_name: options.modelKey || "ai_runtime",
        decision: "deny",
        metadata: { reason: row.reason, balance_after: row.balance_after },
      });
      throw new AiServiceError(
        row.reason === "entitlement_suspended"
          ? "AI entitlement is suspended for this agency."
          : "Insufficient AI credits to complete this request.",
        row.reason === "entitlement_suspended" ? 403 : 402,
      );
    }

    if (row && typeof row.balance_after === "number") {
      balanceAfter = row.balance_after;
    } else if (row && row.balance_after !== undefined) {
      balanceAfter = Number(row.balance_after);
    }
  }

  await admin.from("ai_usage_events").insert({
    agency_id: options.agencyId,
    agent_id: options.agentId ?? null,
    conversation_id: options.conversationId ?? null,
    message_id: options.messageId ?? null,
    routine_run_id: options.routineRunId ?? null,
    channel: options.channel,
    model_key: options.modelKey.slice(0, 120),
    prompt_tokens: metrics.promptTokens,
    completion_tokens: metrics.completionTokens,
    total_tokens: metrics.totalTokens,
    credits_charged: metrics.creditsCharged,
    estimated_cost_usd: metrics.estimatedCostUsd,
    latency_ms: options.latencyMs ?? null,
  });

  return {
    creditsCharged: metrics.creditsCharged,
    estimatedCostUsd: metrics.estimatedCostUsd,
    balanceAfter,
  };
}

export async function getAgencyUsageOverview(options: {
  agencyId: string;
  limit?: number;
}): Promise<{
  entitlement: AiAgencyEntitlement | null;
  usageEvents: AiUsageEvent[];
  creditLedger: AiCreditLedgerEntry[];
  totals: {
    requestsCount: number;
    totalTokens: number;
    totalCreditsCharged: number;
    totalEstimatedCostUsd: number;
  };
}> {
  const admin = createSupabaseAdminClient();
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);

  const [entRes, usageRes, ledgerRes] = await Promise.all([
    admin
      .from("ai_agency_entitlements")
      .select("*")
      .eq("agency_id", options.agencyId)
      .maybeSingle(),
    admin
      .from("ai_usage_events")
      .select("*")
      .eq("agency_id", options.agencyId)
      .order("created_at", { ascending: false })
      .limit(limit),
    admin
      .from("ai_credit_ledger")
      .select("*")
      .eq("agency_id", options.agencyId)
      .order("created_at", { ascending: false })
      .limit(limit),
  ]);

  const usageEvents = (usageRes.data || []) as AiUsageEvent[];
  const totals = usageEvents.reduce(
    (acc, row) => {
      acc.requestsCount += 1;
      acc.totalTokens += Number(row.total_tokens || 0);
      acc.totalCreditsCharged = roundTo(
        acc.totalCreditsCharged + Number(row.credits_charged || 0),
        4,
      );
      acc.totalEstimatedCostUsd = roundTo(
        acc.totalEstimatedCostUsd + Number(row.estimated_cost_usd || 0),
        6,
      );
      return acc;
    },
    {
      requestsCount: 0,
      totalTokens: 0,
      totalCreditsCharged: 0,
      totalEstimatedCostUsd: 0,
    },
  );

  return {
    entitlement: (entRes.data as AiAgencyEntitlement | null) ?? null,
    usageEvents,
    creditLedger: (ledgerRes.data || []) as AiCreditLedgerEntry[],
    totals,
  };
}

export const allocateCreditsSchema = z.object({
  agencyId: z.string().trim().min(1),
  creditsAmount: z.number().min(0).max(10_000_000),
  txType: z
    .enum(["monthly_grant", "admin_topup", "refund", "adjustment"])
    .default("admin_topup"),
  description: z.string().trim().max(400).default("Platform admin credit allocation"),
  planTier: z
    .enum(["free_trial", "starter", "growth", "enterprise", "custom"])
    .optional(),
  monthlyCreditAllowance: z.number().min(0).max(10_000_000).optional(),
  enforceCreditLimit: z.boolean().optional(),
  isActive: z.boolean().optional(),
  referenceKey: z.string().trim().max(160).optional(),
});

export async function allocateAgencyCredits(options: {
  adminUser: Pick<User, "id" | "role">;
  rawInput: unknown;
}): Promise<{
  creditBalance: number;
  monthlyCreditAllowance: number;
  planTier: AiPlanTier;
}> {
  if (options.adminUser.role !== "super_admin") {
    throw new AiServiceError("Super admin access is required.", 403);
  }
  const parsed = allocateCreditsSchema.safeParse(options.rawInput);
  if (!parsed.success) {
    throw new AiServiceError(
      parsed.error.issues[0]?.message || "Invalid credit allocation payload.",
      400,
    );
  }
  const v = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: rows, error } = await admin.rpc("realty_grant_ai_credits", {
    target_agency_id: v.agencyId,
    credits_amount: v.creditsAmount,
    tx_type: v.txType as Exclude<AiCreditTxType, "usage_deduction">,
    reference_key: (v.referenceKey || `admin:${randomUUID()}`).slice(0, 160),
    description: v.description,
    actor_user_id: options.adminUser.id,
    next_allowance: v.monthlyCreditAllowance ?? null,
    next_plan_tier: v.planTier ?? null,
  });

  if (error) {
    throw new AiServiceError(`Unable to allocate AI credits: ${error.message}`, 500);
  }

  if (v.enforceCreditLimit !== undefined || v.isActive !== undefined) {
    const patch: Partial<AiAgencyEntitlement> = { updated_by: options.adminUser.id };
    if (v.enforceCreditLimit !== undefined) patch.enforce_credit_limit = v.enforceCreditLimit;
    if (v.isActive !== undefined) patch.is_active = v.isActive;
    await admin.from("ai_agency_entitlements").update(patch).eq("agency_id", v.agencyId);
  }

  await admin.from("ai_audit_events").insert({
    agency_id: v.agencyId,
    actor_id: options.adminUser.id,
    actor_role: "super_admin",
    event_type: "admin.credits_allocated",
    tool_name: "ai_credit_ledger",
    decision: "allow",
    entity_type: "agency",
    entity_id: v.agencyId,
    metadata: {
      credits_amount: v.creditsAmount,
      tx_type: v.txType,
      plan_tier: v.planTier ?? null,
    },
  });

  const first = Array.isArray(rows) ? rows[0] : null;
  return {
    creditBalance: Number(first?.credit_balance ?? 0),
    monthlyCreditAllowance: Number(first?.monthly_credit_allowance ?? 0),
    planTier: (first?.plan_tier as AiPlanTier) || v.planTier || "starter",
  };
}

export async function updateGlobalSkillGovernance(options: {
  adminUser: Pick<User, "id" | "role">;
  skillId: string;
  isEnabled?: boolean;
  requiresApproval?: boolean;
}): Promise<AiSkill> {
  if (options.adminUser.role !== "super_admin") {
    throw new AiServiceError("Super admin access is required.", 403);
  }

  const admin = createSupabaseAdminClient();
  const patch: Partial<AiSkill> = {};
  if (options.isEnabled !== undefined) patch.is_enabled = options.isEnabled;
  if (options.requiresApproval !== undefined) patch.requires_approval = options.requiresApproval;

  const { data, error } = await admin
    .from("ai_skills")
    .update(patch)
    .eq("id", options.skillId)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    throw new AiServiceError(
      `Unable to update global skill registry: ${error?.message || "Skill not found"}`,
      error ? 500 : 404,
    );
  }

  await admin.from("ai_audit_events").insert({
    actor_id: options.adminUser.id,
    actor_role: "super_admin",
    event_type: "admin.skill_updated",
    tool_name: data.skill_key,
    decision: "allow",
    entity_type: "ai_skill",
    entity_id: data.id,
    metadata: patch as Record<string, unknown>,
  });

  return data as AiSkill;
}

export async function getPlatformAiAdminOverview() {
  const admin = createSupabaseAdminClient();
  const [
    globalEnabled,
    providers,
    models,
    skills,
    entitlementsRes,
    ledgerRes,
    usageRes,
    failedAiJobsRes,
    agentsRes,
    auditRes,
    agenciesRes,
  ] = await Promise.all([
    isGlobalAiEnabled(),
    listSafeAiProviders({ includeDisabled: true }),
    listApprovedAiModels({ includeDisabled: true }),
    listGlobalAiSkills({ includeDisabled: true }),
    admin.from("ai_agency_entitlements").select("*").order("updated_at", { ascending: false }),
    admin
      .from("ai_credit_ledger")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("ai_usage_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("ai_job_queue")
      .select("*")
      .in("status", ["failed", "dead_letter"])
      .order("updated_at", { ascending: false })
      .limit(40),
    admin.from("ai_agents").select("*").order("updated_at", { ascending: false }).limit(40),
    admin
      .from("ai_audit_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60),
    admin
      .from("agencies")
      .select("id,name,status,is_active,features")
      .order("name", { ascending: true }),
  ]);

  return {
    globalEnabled,
    providers,
    models,
    skills,
    entitlements: (entitlementsRes.data || []) as AiAgencyEntitlement[],
    creditTransactions: (ledgerRes.data || []) as AiCreditLedgerEntry[],
    usageEvents: (usageRes.data || []) as AiUsageEvent[],
    failedJobs: (failedAiJobsRes.data || []) as AiJobQueueItem[],
    agentActivity: (agentsRes.data || []) as AiAgent[],
    auditEvents: (auditRes.data || []) as AiAuditEvent[],
    agencies: (agenciesRes.data || []) as Array<{
      id: string;
      name: string;
      status: string;
      is_active: boolean;
      features: Record<string, unknown>;
    }>,
  };
}
