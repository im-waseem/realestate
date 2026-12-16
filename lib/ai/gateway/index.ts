import "server-only";
import { randomUUID } from "node:crypto";
import { getRegisteredSkillDefinition } from "@/lib/ai/skills/registry";
import type {
  AiAgent,
  AiAgentSkill,
  AiAuditDecision,
  AiAuditEvent,
  AiSkill,
  AiToolExecution,
} from "@/lib/ai/types";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const FORBIDDEN_TOOL_NAMES = new Set([
  "shell",
  "bash",
  "sh",
  "exec",
  "sql",
  "raw_sql",
  "query_db",
  "filesystem",
  "read_file",
  "write_file",
  "browser",
  "puppeteer",
  "playwright",
  "http_fetch",
]);

export type ToolGatewayRequest = {
  agencyId: string;
  agentId: string;
  conversationId?: string | null;
  skillKey: string;
  arguments: Record<string, unknown>;
  idempotencyKey?: string;
  actorUser?: Pick<User, "id" | "role" | "name">;
  allowTestRun?: boolean;
  approvedExecutionToken?: boolean;
};

export type ToolGatewayResult = {
  ok: boolean;
  status: "executed" | "approval_required" | "denied" | "failed";
  executionId?: string;
  skillKey: string;
  data?: Record<string, unknown>;
  error?: string;
  idempotentReplay?: boolean;
};

async function recordAiAudit(options: {
  agencyId: string;
  agentId?: string | null;
  actorUser?: Pick<User, "id" | "role">;
  eventType: string;
  toolName: string;
  decision: AiAuditDecision;
  entityType?: string;
  entityId?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}) {
  const admin = createSupabaseAdminClient();
  await admin.from("ai_audit_events").insert({
    agency_id: options.agencyId,
    agent_id: options.agentId ?? null,
    actor_id: options.actorUser?.id ?? null,
    actor_role: options.actorUser?.role ?? "ai_agent",
    event_type: options.eventType,
    tool_name: options.toolName.slice(0, 80),
    decision: options.decision,
    entity_type: options.entityType ?? "ai_tool",
    entity_id: (options.entityId ?? "").slice(0, 128),
    idempotency_key: (options.idempotencyKey ?? "").slice(0, 160),
    metadata: options.metadata ?? {},
  });
}

/**
 * Central 8-step server-side Tool Gateway:
 * 1. Authenticate/verify active agency context.
 * 2. Verify agent belongs to that agency.
 * 3. Verify tool & skill permissions (forbidding shell/SQL/FS/browser tools).
 * 4. Validate arguments & reject cross-tenant agency_id overrides; check idempotency.
 * 5. Check approval requirements.
 * 6. Execute existing CRM business logic.
 * 7. Record immutable audit event & tool execution ledger.
 * 8. Return typed result.
 */
export async function executeToolCall(
  request: ToolGatewayRequest,
): Promise<ToolGatewayResult> {
  const startedAt = Date.now();
  const admin = createSupabaseAdminClient();
  const idempotencyKey = (request.idempotencyKey || randomUUID()).slice(0, 160);
  const normalizedSkillKey = request.skillKey.trim();

  // Step 1: Verify authenticated server-side agency context is active & AI-enabled
  const { data: aiEnabled, error: aiCheckErr } = await admin.rpc("realty_ai_enabled", {
    target_agency_id: request.agencyId,
  });
  if (aiCheckErr || aiEnabled !== true) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: request.agentId,
      actorUser: request.actorUser,
      eventType: "tool.denied.agency_disabled",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: "AI platform is disabled for this agency.",
    };
  }

  // Step 2: Verify agent belongs strictly to request.agencyId
  const { data: agentRow, error: agentErr } = await admin
    .from("ai_agents")
    .select("*")
    .eq("id", request.agentId)
    .eq("agency_id", request.agencyId)
    .maybeSingle();

  if (agentErr || !agentRow) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: null,
      actorUser: request.actorUser,
      eventType: "tool.denied.agent_mismatch",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
      metadata: { requested_agent_id: request.agentId },
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: "Agent does not belong to the authorized agency.",
    };
  }

  const agent = agentRow as AiAgent;
  if (agent.status === "archived" || (agent.status !== "active" && !request.allowTestRun)) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.denied.agent_inactive",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
      metadata: { agent_status: agent.status },
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: "Agent is paused or inactive.",
    };
  }

  // Step 3: Reject forbidden unrestricted tools & verify skill/permission grants
  if (FORBIDDEN_TOOL_NAMES.has(normalizedSkillKey.toLowerCase())) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.denied.forbidden_capability",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: "Unrestricted system, SQL, filesystem, or browser tools are forbidden.",
    };
  }

  const registered = getRegisteredSkillDefinition(normalizedSkillKey);
  const { data: skillRow } = await admin
    .from("ai_skills")
    .select("*")
    .eq("skill_key", normalizedSkillKey)
    .eq("is_enabled", true)
    .maybeSingle();

  if (!registered || !skillRow) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.denied.unknown_or_disabled",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: `Skill "${normalizedSkillKey}" is not registered or enabled.`,
    };
  }

  const skill = skillRow as AiSkill;
  const { data: grantRow } = await admin
    .from("ai_agent_skills")
    .select("*")
    .eq("agency_id", request.agencyId)
    .eq("agent_id", agent.id)
    .eq("skill_id", skill.id)
    .eq("is_enabled", true)
    .maybeSingle();

  if (!grantRow) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.denied.not_granted",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: `Skill "${normalizedSkillKey}" is not granted to this agent.`,
    };
  }

  const grant = grantRow as AiAgentSkill;
  const grantedSet = new Set(grant.granted_permissions || []);
  const missingPerm = skill.required_permissions.find((p) => !grantedSet.has(p));
  if (missingPerm) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.denied.missing_permission",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
      metadata: { missing_permission: missingPerm },
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: `Agent lacks required permission "${missingPerm}".`,
    };
  }

  // Step 4: Validate arguments, block cross-tenant agency_id spoofing, and check idempotency
  const rawArgs = request.arguments || {};
  if ("agency_id" in rawArgs || "agencyId" in rawArgs) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.denied.tenant_override_attempt",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
      metadata: { attempted_keys: Object.keys(rawArgs) },
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: "Tenant agency identifiers cannot be supplied by tool arguments.",
    };
  }

  const parsedArgs = registered.inputSchema.safeParse(rawArgs);
  if (!parsedArgs.success) {
    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.denied.invalid_arguments",
      toolName: normalizedSkillKey,
      decision: "deny",
      idempotencyKey,
      metadata: { issue: parsedArgs.error.issues[0]?.message || "Invalid arguments" },
    });
    return {
      ok: false,
      status: "denied",
      skillKey: normalizedSkillKey,
      error: parsedArgs.error.issues[0]?.message || "Invalid tool arguments.",
    };
  }

  // Check idempotency ledger before executing or requesting approval
  const { data: existingExec } = await admin
    .from("ai_tool_executions")
    .select("*")
    .eq("agency_id", request.agencyId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existingExec) {
    const prior = existingExec as AiToolExecution;
    return {
      ok: prior.status === "executed" || prior.status === "approval_required",
      status: prior.status,
      executionId: prior.id,
      skillKey: prior.skill_key,
      data: prior.result,
      ...(prior.error_message ? { error: prior.error_message } : {}),
      idempotentReplay: true,
    };
  }

  // Step 5: Check approval requirements
  const requiresApproval =
    grant.require_approval_override !== null && grant.require_approval_override !== undefined
      ? grant.require_approval_override
      : skill.requires_approval;

  if (requiresApproval && !request.approvedExecutionToken) {
    const { data: pendingExec } = await admin
      .from("ai_tool_executions")
      .insert({
        agency_id: request.agencyId,
        agent_id: agent.id,
        conversation_id: request.conversationId ?? null,
        skill_key: normalizedSkillKey,
        idempotency_key: idempotencyKey,
        status: "approval_required",
        arguments: parsedArgs.data as Record<string, unknown>,
        result: {
          requires_approval: true,
          risk_level: skill.risk_level,
          proposed_action: normalizedSkillKey,
        },
        latency_ms: Math.max(1, Date.now() - startedAt),
      })
      .select("id")
      .single();

    const { data: approvalRow } = await admin
      .from("ai_approval_requests")
      .insert({
        agency_id: request.agencyId,
        agent_id: agent.id,
        conversation_id: request.conversationId ?? null,
        tool_execution_id: pendingExec?.id ?? null,
        skill_key: normalizedSkillKey,
        action_category:
          normalizedSkillKey === "site_visit_requests"
            ? "booking_confirmation"
            : /\b(discount|waiver|concession|offer price)\b/i.test(JSON.stringify(parsedArgs.data))
              ? "discount"
              : "crm_record_change",
        title: `${skill.name} (${agent.name})`.slice(0, 160),
        proposed_payload: parsedArgs.data as Record<string, unknown>,
        rationale: `Tool "${skill.name}" requires human approval (risk: ${skill.risk_level}).`,
        status: "pending",
      })
      .select("id")
      .maybeSingle();

    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.approval_required",
      toolName: normalizedSkillKey,
      decision: "approval_required",
      entityId: pendingExec?.id || "",
      idempotencyKey,
      metadata: {
        risk_level: skill.risk_level,
        approval_request_id: approvalRow?.id ?? null,
      },
    });

    return {
      ok: true,
      status: "approval_required",
      executionId: pendingExec?.id,
      skillKey: normalizedSkillKey,
      data: {
        requires_approval: true,
        approval_request_id: approvalRow?.id ?? null,
        risk_level: skill.risk_level,
        message: `Action "${skill.name}" requires human approval before execution.`,
      },
    };
  }

  // Step 6: Execute existing CRM business logic
  try {
    const rawOutput = await registered.execute(parsedArgs.data, {
      client: admin,
      agencyId: request.agencyId,
      agent,
      actorUser: request.actorUser,
    });
    const validatedOutput = registered.outputSchema.parse(rawOutput) as Record<string, unknown>;
    const latencyMs = Math.max(1, Date.now() - startedAt);

    // Step 7: Record tool execution & immutable audit event
    const { data: execRow } = await admin
      .from("ai_tool_executions")
      .insert({
        agency_id: request.agencyId,
        agent_id: agent.id,
        conversation_id: request.conversationId ?? null,
        skill_key: normalizedSkillKey,
        idempotency_key: idempotencyKey,
        status: "executed",
        arguments: parsedArgs.data as Record<string, unknown>,
        result: validatedOutput,
        latency_ms: latencyMs,
      })
      .select("id")
      .single();

    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.executed",
      toolName: normalizedSkillKey,
      decision: "allow",
      entityId: execRow?.id || "",
      idempotencyKey,
      metadata: { latency_ms: latencyMs, risk_level: skill.risk_level },
    });

    // Step 8: Return typed result
    return {
      ok: true,
      status: "executed",
      executionId: execRow?.id,
      skillKey: normalizedSkillKey,
      data: validatedOutput,
    };
  } catch (err) {
    const message = (err instanceof Error ? err.message : "Tool execution failed.").slice(0, 900);
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const { data: failedExec } = await admin
      .from("ai_tool_executions")
      .insert({
        agency_id: request.agencyId,
        agent_id: agent.id,
        conversation_id: request.conversationId ?? null,
        skill_key: normalizedSkillKey,
        idempotency_key: idempotencyKey,
        status: "failed",
        arguments: parsedArgs.data as Record<string, unknown>,
        result: {},
        error_message: message,
        latency_ms: latencyMs,
      })
      .select("id")
      .single();

    await recordAiAudit({
      agencyId: request.agencyId,
      agentId: agent.id,
      actorUser: request.actorUser,
      eventType: "tool.execution_failed",
      toolName: normalizedSkillKey,
      decision: "error",
      entityId: failedExec?.id || "",
      idempotencyKey,
      metadata: { error: message },
    });

    return {
      ok: false,
      status: "failed",
      executionId: failedExec?.id,
      skillKey: normalizedSkillKey,
      error: message,
    };
  }
}

export async function listAgencyAuditEvents(options: {
  agencyId: string;
  limit?: number;
}): Promise<AiAuditEvent[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_audit_events")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(options.limit ?? 50, 1), 200));

  if (error) {
    throw new Error(`Unable to load AI audit events: ${error.message}`);
  }
  return (data || []) as AiAuditEvent[];
}
