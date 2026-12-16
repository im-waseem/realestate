import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AiServiceError } from "@/lib/ai/access";
import { createApprovalRequest } from "@/lib/ai/approvals";
import type { AiFetchLike, AiProviderAdapter } from "@/lib/ai/providers/adapter";
import { computeNextCronRun, parseCronExpression, validateTimezone } from "@/lib/ai/routines/cron";
import { runAgentConversationTurn } from "@/lib/ai/runtime/engine";
import type {
  AiJobQueueItem,
  AiRoutine,
  AiRoutineEventName,
  AiRoutineRun,
  AiRoutineStatus,
  AiRoutineTriggerType,
} from "@/lib/ai/types";
import { executeQueuedWhatsAppAiReplyJob } from "@/lib/ai/whatsapp-bridge";
import { recordCrmActivity } from "@/lib/crm/leads";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { evaluateWhatsAppOutboundPolicy, isWithin24HourWindow, validateAiWhatsAppReplyText } from "@/lib/whatsapp/policy";
import type { WhatsAppConnection, WhatsAppConsentPurpose, WhatsAppContact } from "@/lib/whatsapp/types";

export const createRoutineSchema = z.object({
  agentId: z.string().uuid(),
  routineKey: z.string().trim().max(64).default(""),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(600).default(""),
  triggerType: z.enum(["event", "scheduled", "recurring"]),
  eventName: z
    .enum([
      "lead.created",
      "whatsapp.after_hours",
      "followup.due",
      "lead.inactive",
      "site_visit.upcoming",
      "agent.notify",
    ])
    .nullable()
    .optional(),
  cronExpression: z.string().trim().max(64).nullable().optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  timezone: z.string().trim().min(2).max(64).default("Asia/Kolkata"),
  status: z.enum(["active", "paused"]).default("active"),
  maxRetries: z.number().int().min(0).max(10).default(3),
  config: z.record(z.string(), z.unknown()).default({}),
});

export const updateRoutineSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(600).optional(),
  status: z.enum(["active", "paused"]).optional(),
  cronExpression: z.string().trim().max(64).nullable().optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

function validateScheduleInputs(input: {
  triggerType: AiRoutineTriggerType;
  eventName?: AiRoutineEventName | null;
  cronExpression?: string | null;
  scheduledAt?: string | null;
  timezone: string;
}): {
  timezone: string;
  nextRunAt: string | null;
} {
  let tz: string;
  try {
    tz = validateTimezone(input.timezone);
  } catch (err) {
    throw new AiServiceError(err instanceof Error ? err.message : "Invalid timezone.", 400);
  }

  if (input.triggerType === "event") {
    if (!input.eventName) {
      throw new AiServiceError("Event routines require an eventName.", 400);
    }
    return { timezone: tz, nextRunAt: null };
  }

  if (input.triggerType === "scheduled") {
    if (!input.scheduledAt || !Number.isFinite(Date.parse(input.scheduledAt))) {
      throw new AiServiceError("One-shot scheduled routines require a valid scheduledAt timestamp.", 400);
    }
    return { timezone: tz, nextRunAt: new Date(input.scheduledAt).toISOString() };
  }

  // recurring
  if (!input.cronExpression) {
    throw new AiServiceError("Recurring routines require a 5-field cronExpression.", 400);
  }
  try {
    parseCronExpression(input.cronExpression);
    const nextRunAt = computeNextCronRun({
      cronExpression: input.cronExpression,
      timeZone: tz,
    });
    return { timezone: tz, nextRunAt };
  } catch (err) {
    throw new AiServiceError(
      err instanceof Error ? err.message : "Invalid recurring cron expression.",
      400,
    );
  }
}

export async function listAgencyRoutines(options: { agencyId: string }): Promise<AiRoutine[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_routines")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new AiServiceError(`Unable to load AI routines: ${error.message}`, 500);
  }
  return (data || []) as AiRoutine[];
}

export async function listRoutineRuns(options: {
  agencyId: string;
  routineId?: string;
  limit?: number;
}): Promise<AiRoutineRun[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_routine_runs")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(options.limit ?? 50, 1), 100));

  if (options.routineId) {
    query = query.eq("routine_id", options.routineId);
  }

  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load routine execution history: ${error.message}`, 500);
  }
  return (data || []) as AiRoutineRun[];
}

export async function createAgencyRoutine(options: {
  agencyId: string;
  actorId: string;
  input: unknown;
}): Promise<AiRoutine> {
  const parsed = createRoutineSchema.safeParse(options.input);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid routine payload.", 400);
  }
  const v = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: agentRow } = await admin
    .from("ai_agents")
    .select("id")
    .eq("id", v.agentId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (!agentRow) {
    throw new AiServiceError("Selected AI agent does not belong to your agency.", 404);
  }

  const { timezone, nextRunAt } = validateScheduleInputs({
    triggerType: v.triggerType,
    eventName: v.eventName ?? null,
    cronExpression: v.cronExpression ?? null,
    scheduledAt: v.scheduledAt ?? null,
    timezone: v.timezone,
  });

  const { data, error } = await admin
    .from("ai_routines")
    .insert({
      agency_id: options.agencyId,
      agent_id: v.agentId,
      routine_key: v.routineKey,
      name: v.name,
      description: v.description,
      trigger_type: v.triggerType,
      event_name: v.eventName ?? null,
      cron_expression: v.triggerType === "recurring" ? v.cronExpression ?? null : null,
      scheduled_at: v.triggerType === "scheduled" ? v.scheduledAt ?? null : null,
      timezone,
      status: v.status,
      max_retries: v.maxRetries,
      config: v.config,
      next_run_at: v.status === "active" ? nextRunAt : null,
      created_by: options.actorId,
      updated_by: options.actorId,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new AiServiceError(`Unable to create routine: ${error?.message || "Unknown error"}`, 500);
  }

  await admin.from("ai_audit_events").insert({
    agency_id: options.agencyId,
    agent_id: v.agentId,
    actor_id: options.actorId,
    actor_role: "agency_admin",
    event_type: "routine.created",
    tool_name: "ai_routines",
    decision: "allow",
    entity_type: "ai_routine",
    entity_id: data.id,
    metadata: { trigger_type: v.triggerType, event_name: v.eventName ?? null },
  });

  return data as AiRoutine;
}

export async function updateAgencyRoutine(options: {
  agencyId: string;
  routineId: string;
  actorId: string;
  input: unknown;
}): Promise<AiRoutine> {
  const parsed = updateRoutineSchema.safeParse(options.input);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid routine update payload.", 400);
  }
  const v = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: existingRow } = await admin
    .from("ai_routines")
    .select("*")
    .eq("id", options.routineId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (!existingRow) {
    throw new AiServiceError("Routine was not found for this agency.", 404);
  }
  const existing = existingRow as AiRoutine;

  const nextStatus: AiRoutineStatus = v.status ?? existing.status;
  const nextCron = v.cronExpression !== undefined ? v.cronExpression : existing.cron_expression;
  const nextScheduledAt = v.scheduledAt !== undefined ? v.scheduledAt : existing.scheduled_at;
  const { timezone, nextRunAt } = validateScheduleInputs({
    triggerType: existing.trigger_type,
    eventName: existing.event_name,
    cronExpression: nextCron,
    scheduledAt: nextScheduledAt,
    timezone: v.timezone ?? existing.timezone,
  });

  const patch: Partial<AiRoutine> = {
    updated_by: options.actorId,
    timezone,
    status: nextStatus,
  };
  if (v.name !== undefined) patch.name = v.name;
  if (v.description !== undefined) patch.description = v.description;
  if (v.cronExpression !== undefined) patch.cron_expression = v.cronExpression;
  if (v.scheduledAt !== undefined) patch.scheduled_at = v.scheduledAt;
  if (v.maxRetries !== undefined) patch.max_retries = v.maxRetries;
  if (v.config !== undefined) patch.config = v.config;
  patch.next_run_at = nextStatus === "active" ? nextRunAt : null;

  const { data: updated, error } = await admin
    .from("ai_routines")
    .update(patch)
    .eq("id", existing.id)
    .eq("agency_id", options.agencyId)
    .select("*")
    .single();

  if (error || !updated) {
    throw new AiServiceError(`Unable to update routine: ${error?.message || "Unknown error"}`, 500);
  }

  await admin.from("ai_audit_events").insert({
    agency_id: options.agencyId,
    agent_id: existing.agent_id,
    actor_id: options.actorId,
    actor_role: "agency_admin",
    event_type:
      v.status && v.status !== existing.status ? `routine.${v.status}` : "routine.updated",
    tool_name: "ai_routines",
    decision: "allow",
    entity_type: "ai_routine",
    entity_id: existing.id,
    metadata: { status: nextStatus, timezone },
  });

  return updated as AiRoutine;
}

export async function deleteAgencyRoutine(options: {
  agencyId: string;
  routineId: string;
  actorId: string;
}): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data: deleted, error } = await admin
    .from("ai_routines")
    .delete()
    .eq("id", options.routineId)
    .eq("agency_id", options.agencyId)
    .select("id,agent_id")
    .maybeSingle();

  if (error || !deleted) {
    throw new AiServiceError("Routine was not found or cannot be deleted.", 404);
  }

  await admin.from("ai_audit_events").insert({
    agency_id: options.agencyId,
    agent_id: deleted.agent_id,
    actor_id: options.actorId,
    actor_role: "agency_admin",
    event_type: "routine.deleted",
    tool_name: "ai_routines",
    decision: "allow",
    entity_type: "ai_routine",
    entity_id: deleted.id,
  });
}

export async function enqueueRoutineRun(options: {
  agencyId: string;
  routineId: string;
  triggerSource: "event" | "schedule" | "manual" | "retry";
  idempotencyKey?: string;
  targetEntityType?: string;
  targetEntityId?: string;
  payload?: Record<string, unknown>;
  maxAttempts?: number;
}): Promise<{ runId: string; jobId: string }> {
  const admin = createSupabaseAdminClient();
  const idempotencyKey = (
    options.idempotencyKey || `${options.triggerSource}:${options.routineId}:${randomUUID()}`
  ).slice(0, 160);

  const { data: runRow, error: runErr } = await admin
    .from("ai_routine_runs")
    .insert({
      agency_id: options.agencyId,
      routine_id: options.routineId,
      trigger_source: options.triggerSource,
      idempotency_key: idempotencyKey,
      status: "queued",
      attempt: 1,
      target_entity_type: (options.targetEntityType || "").slice(0, 48),
      target_entity_id: (options.targetEntityId || "").slice(0, 128),
      metadata: options.payload || {},
    })
    .select("id")
    .single();

  if (runErr || !runRow) {
    if (/duplicate|unique|23505/i.test(runErr?.message || "")) {
      const { data: existingRun } = await admin
        .from("ai_routine_runs")
        .select("id")
        .eq("agency_id", options.agencyId)
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      return { runId: existingRun?.id || "", jobId: "" };
    }
    throw new AiServiceError(
      `Unable to create routine run: ${runErr?.message || "Unknown error"}`,
      500,
    );
  }

  const maxAttempts = Math.min(Math.max((options.maxAttempts ?? 3) + 1, 1), 20);
  const { data: jobRow, error: jobErr } = await admin
    .from("ai_job_queue")
    .insert({
      agency_id: options.agencyId,
      routine_id: options.routineId,
      routine_run_id: runRow.id,
      job_type: "run_routine",
      idempotency_key: `job:${idempotencyKey}`.slice(0, 160),
      payload: {
        routineId: options.routineId,
        routineRunId: runRow.id,
        targetEntityType: options.targetEntityType || "",
        targetEntityId: options.targetEntityId || "",
        ...(options.payload || {}),
      },
      status: "queued",
      max_attempts: maxAttempts,
    })
    .select("id")
    .single();

  if (jobErr || !jobRow) {
    throw new AiServiceError(`Unable to enqueue routine job: ${jobErr?.message || "Unknown error"}`, 500);
  }

  return { runId: runRow.id, jobId: jobRow.id };
}

export async function triggerRoutinesForEvent(options: {
  agencyId: string;
  eventName: AiRoutineEventName;
  targetEntityType?: string;
  targetEntityId?: string;
  idempotencySeed?: string;
  payload?: Record<string, unknown>;
}): Promise<{ triggeredCount: number; runIds: string[] }> {
  const admin = createSupabaseAdminClient();
  const { data: routines } = await admin
    .from("ai_routines")
    .select("*")
    .eq("agency_id", options.agencyId)
    .eq("status", "active")
    .eq("trigger_type", "event")
    .eq("event_name", options.eventName);

  const runIds: string[] = [];
  for (const r of (routines || []) as AiRoutine[]) {
    const idempotencyKey = options.idempotencySeed
      ? `evt:${r.id}:${options.idempotencySeed}`.slice(0, 160)
      : undefined;
    const { runId } = await enqueueRoutineRun({
      agencyId: options.agencyId,
      routineId: r.id,
      triggerSource: "event",
      idempotencyKey,
      targetEntityType: options.targetEntityType,
      targetEntityId: options.targetEntityId,
      payload: options.payload,
      maxAttempts: r.max_retries,
    });
    if (runId) runIds.push(runId);
  }

  return { triggeredCount: runIds.length, runIds };
}

export async function enqueueDueScheduledRoutines(
  options: { now?: Date } = {},
): Promise<{ enqueued: number }> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const admin = createSupabaseAdminClient();

  const { data: activeRoutines } = await admin
    .from("ai_routines")
    .select("*")
    .eq("status", "active")
    .in("trigger_type", ["scheduled", "recurring"])
    .lte("next_run_at", nowIso);

  let enqueued = 0;
  for (const r of (activeRoutines || []) as AiRoutine[]) {
    const { data: aiEnabled } = await admin.rpc("realty_ai_enabled", {
      target_agency_id: r.agency_id,
    });
    if (aiEnabled !== true) continue;

    const bucket = (r.next_run_at || nowIso).slice(0, 16);
    const { runId } = await enqueueRoutineRun({
      agencyId: r.agency_id,
      routineId: r.id,
      triggerSource: "schedule",
      idempotencyKey: `sched:${r.id}:${bucket}`,
      maxAttempts: r.max_retries,
    });

    if (r.trigger_type === "scheduled") {
      await admin
        .from("ai_routines")
        .update({ next_run_at: null, status: "paused" })
        .eq("id", r.id)
        .eq("agency_id", r.agency_id);
    } else if (r.cron_expression) {
      const nextRunAt = computeNextCronRun({
        cronExpression: r.cron_expression,
        timeZone: r.timezone,
        afterDate: now,
      });
      await admin
        .from("ai_routines")
        .update({ next_run_at: nextRunAt })
        .eq("id", r.id)
        .eq("agency_id", r.agency_id);
    }

    if (runId) enqueued += 1;
  }

  return { enqueued };
}

async function deliverWhatsAppRoutineMessage(options: {
  agencyId: string;
  agentId: string;
  routine: AiRoutine;
  routineRunId: string;
  contact: WhatsAppContact;
  leadId?: string | null;
  promptText: string;
  adapterOverride?: AiProviderAdapter;
  fetchImpl?: AiFetchLike;
}): Promise<{ outcome: "sent_text" | "sent_template" | "skipped"; detail: string }> {
  const admin = createSupabaseAdminClient();
  const { data: connRow } = await admin
    .from("whatsapp_connections")
    .select("*")
    .eq("agency_id", options.agencyId)
    .eq("connection_status", "connected")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!connRow) {
    return { outcome: "skipped", detail: "no_connected_whatsapp_line" };
  }
  const conn = connRow as WhatsAppConnection;

  if (options.contact.opted_out || options.contact.ai_paused) {
    return {
      outcome: "skipped",
      detail: options.contact.opted_out ? "contact_opted_out" : "contact_ai_paused",
    };
  }

  const config = options.routine.config || {};
  const templateName = typeof config.templateName === "string" ? config.templateName : "";
  const templateLanguage =
    typeof config.templateLanguage === "string" ? config.templateLanguage : "en";
  const consentPurpose = (
    typeof config.consentPurpose === "string" ? config.consentPurpose : "service_updates"
  ) as WhatsAppConsentPurpose;

  const withinWindow = isWithin24HourWindow(options.contact.last_inbound_at);

  if (withinWindow) {
    const turn = await runAgentConversationTurn({
      agencyId: options.agencyId,
      agentId: options.agentId,
      userMessage: options.promptText,
      channel: "routine",
      whatsappContactId: options.contact.id,
      leadId: options.leadId ?? options.contact.linked_lead_id,
      customerKey: `contact:${options.contact.id}`,
      storeTranscript: false,
      adapterOverride: options.adapterOverride,
      fetchImpl: options.fetchImpl,
    });

    const validated = validateAiWhatsAppReplyText(turn.replyText);
    if (!validated.valid) {
      return { outcome: "skipped", detail: validated.reason || "invalid_ai_reply" };
    }

    const policy = await evaluateWhatsAppOutboundPolicy({
      agencyId: options.agencyId,
      contact: options.contact,
      messageKind: "text",
    });

    if (!policy.allowed) {
      return { outcome: "skipped", detail: policy.reason };
    }

    await admin.from("whatsapp_job_queue").insert({
      agency_id: options.agencyId,
      connection_id: conn.id,
      job_type: "send_ai_reply",
      idempotency_key: `routine:${options.routineRunId}:${options.contact.id}`,
      payload: {
        contactId: options.contact.id,
        conversationId: turn.conversation.id,
        agentId: options.agentId,
        messageKind: "text",
        replyText: validated.text,
      },
      status: "queued",
    });

    return { outcome: "sent_text", detail: "Queued 24h free-form AI reply" };
  }

  // Outside 24h window -> Meta template + valid consent required
  const tplPolicy = await evaluateWhatsAppOutboundPolicy({
    agencyId: options.agencyId,
    contact: options.contact,
    messageKind: "template",
    templateName,
    templateLanguage,
    consentPurpose,
  });

  if (!tplPolicy.allowed) {
    if (Boolean(config.queueApprovalOnBlocked) && !options.contact.opted_out) {
      await createApprovalRequest({
        agencyId: options.agencyId,
        agentId: options.agentId,
        routineRunId: options.routineRunId,
        skillKey: "whatsapp_sensitive_message",
        actionCategory: "sensitive_message",
        title: `WhatsApp outreach for ${options.routine.name}`,
        proposedPayload: {
          connectionId: conn.id,
          contactId: options.contact.id,
          messageKind: templateName ? "template" : "text",
          templateName,
          templateLanguage,
          consentPurpose,
        },
        rationale: `Blocked automated send (${tplPolicy.reason}); queued for admin review.`,
      });
    }
    return { outcome: "skipped", detail: tplPolicy.reason };
  }

  await admin.from("whatsapp_job_queue").insert({
    agency_id: options.agencyId,
    connection_id: conn.id,
    job_type: "send_ai_reply",
    idempotency_key: `routine_tpl:${options.routineRunId}:${options.contact.id}`,
    payload: {
      contactId: options.contact.id,
      agentId: options.agentId,
      messageKind: "template",
      templateName,
      templateLanguage,
      consentPurpose,
    },
    status: "queued",
  });

  return { outcome: "sent_template", detail: `Queued approved template "${templateName}"` };
}

export async function executeRoutineJob(
  job: Pick<
    AiJobQueueItem,
    "id" | "agency_id" | "routine_id" | "routine_run_id" | "payload" | "attempts"
  >,
  options: {
    adapterOverride?: AiProviderAdapter;
    fetchImpl?: AiFetchLike;
  } = {},
): Promise<{ status: "completed" | "skipped"; summary: string }> {
  const admin = createSupabaseAdminClient();
  const routineId = job.routine_id || String(job.payload?.routineId || "");
  const runId = job.routine_run_id || String(job.payload?.routineRunId || "");

  const { data: aiEnabled } = await admin.rpc("realty_ai_enabled", {
    target_agency_id: job.agency_id,
  });

  const { data: routineRow } = await admin
    .from("ai_routines")
    .select("*")
    .eq("id", routineId)
    .eq("agency_id", job.agency_id)
    .maybeSingle();

  const routine = routineRow as AiRoutine | null;
  if (aiEnabled !== true || !routine || routine.status !== "active") {
    if (runId) {
      await admin
        .from("ai_routine_runs")
        .update({
          status: "skipped",
          summary: !routine ? "Routine deleted" : "Routine paused or AI disabled",
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId)
        .eq("agency_id", job.agency_id);
    }
    return { status: "skipped", summary: "Routine paused or AI disabled" };
  }

  const startedAt = new Date().toISOString();
  if (runId) {
    await admin
      .from("ai_routine_runs")
      .update({ status: "running", attempt: Math.max(1, job.attempts || 1), started_at: startedAt })
      .eq("id", runId)
      .eq("agency_id", job.agency_id);
  }

  let summary = "";
  const key = routine.routine_key || routine.event_name || "custom";

  if (key === "agent_notification" || key === "agent.notify") {
    const noteText = String(
      job.payload?.message ||
        routine.config?.instruction ||
        `AI agent attention requested for ${job.payload?.targetEntityType || "CRM"} (${job.payload?.targetEntityId || "general"}).`,
    ).slice(0, 500);

    await recordCrmActivity(admin, job.agency_id, `AI Routine: ${routine.name}`, noteText);
    summary = `Logged internal CRM agent notification: ${noteText.slice(0, 120)}`;
  } else {
    // Contact-driven routine
    const targetContactId =
      typeof job.payload?.contactId === "string"
        ? job.payload.contactId
        : typeof job.payload?.targetEntityId === "string" &&
            job.payload?.targetEntityType === "whatsapp_contact"
          ? job.payload.targetEntityId
          : null;

    let contacts: WhatsAppContact[] = [];
    if (targetContactId) {
      const { data: contactRow } = await admin
        .from("whatsapp_contacts")
        .select("*")
        .eq("id", targetContactId)
        .eq("agency_id", job.agency_id)
        .maybeSingle();
      if (contactRow) contacts = [contactRow as WhatsAppContact];
    } else if (typeof job.payload?.leadId === "string") {
      const { data: contactRows } = await admin
        .from("whatsapp_contacts")
        .select("*")
        .eq("agency_id", job.agency_id)
        .eq("linked_lead_id", job.payload.leadId)
        .limit(1);
      contacts = (contactRows || []) as WhatsAppContact[];
    } else {
      const limit = Number(routine.config?.maxLeadsPerRun || 5);
      const { data: contactRows } = await admin
        .from("whatsapp_contacts")
        .select("*")
        .eq("agency_id", job.agency_id)
        .eq("opted_out", false)
        .eq("ai_paused", false)
        .order("updated_at", { ascending: false })
        .limit(Math.min(Math.max(limit, 1), 20));
      contacts = (contactRows || []) as WhatsAppContact[];
    }

    if (contacts.length === 0) {
      summary = "No eligible WhatsApp contacts matched routine criteria.";
    } else {
      const outcomes: string[] = [];
      const instruction = String(
        routine.config?.instruction || `Execute routine ${routine.name} helpfully.`,
      );
      for (const ct of contacts) {
        const res = await deliverWhatsAppRoutineMessage({
          agencyId: job.agency_id,
          agentId: routine.agent_id,
          routine,
          routineRunId: runId || job.id,
          contact: ct,
          leadId: ct.linked_lead_id,
          promptText: `[Routine: ${routine.name}] ${instruction}`,
          adapterOverride: options.adapterOverride,
          fetchImpl: options.fetchImpl,
        });
        outcomes.push(`${ct.id.slice(0, 8)}:${res.outcome}(${res.detail})`);
      }
      summary = outcomes.join("; ").slice(0, 950);
    }
  }

  const completedAt = new Date().toISOString();
  await admin
    .from("ai_routines")
    .update({ last_run_at: completedAt, failure_count: 0 })
    .eq("id", routine.id)
    .eq("agency_id", job.agency_id);

  if (runId) {
    await admin
      .from("ai_routine_runs")
      .update({
        status: "completed",
        summary,
        completed_at: completedAt,
      })
      .eq("id", runId)
      .eq("agency_id", job.agency_id);
  }

  await admin.from("ai_audit_events").insert({
    agency_id: job.agency_id,
    agent_id: routine.agent_id,
    actor_role: "system",
    event_type: "routine.executed",
    tool_name: routine.routine_key || routine.trigger_type,
    decision: "allow",
    entity_type: "ai_routine_run",
    entity_id: runId || job.id,
    metadata: { summary },
  });

  return { status: "completed", summary };
}

export async function drainAiJobQueue(
  options: {
    workerId?: string;
    batchSize?: number;
    now?: Date;
    adapterOverride?: AiProviderAdapter;
    fetchImpl?: AiFetchLike;
  } = {},
): Promise<{
  enqueuedScheduled: number;
  claimed: number;
  completed: number;
  retried: number;
  deadLettered: number;
}> {
  const { enqueued } = await enqueueDueScheduledRoutines({ now: options.now });

  const admin = createSupabaseAdminClient();
  const { data: claimedJobs, error: claimErr } = await admin.rpc("realty_claim_ai_jobs", {
    batch_size: options.batchSize ?? 25,
    worker_id: options.workerId ?? "nextjs-ai-worker",
  });

  if (claimErr || !Array.isArray(claimedJobs)) {
    return { enqueuedScheduled: enqueued, claimed: 0, completed: 0, retried: 0, deadLettered: 0 };
  }

  let completed = 0;
  let retried = 0;
  let deadLettered = 0;

  for (const job of claimedJobs as AiJobQueueItem[]) {
    try {
      if (job.job_type === "run_routine") {
        await executeRoutineJob(job, {
          adapterOverride: options.adapterOverride,
          fetchImpl: options.fetchImpl,
        });
      } else if (job.job_type === "execute_approved_action") {
        const contactId = String(job.payload?.contactId || "");
        if (contactId) {
          await executeQueuedWhatsAppAiReplyJob({
            id: job.id,
            agency_id: job.agency_id,
            connection_id: String(job.payload?.connectionId || ""),
            payload: job.payload,
          });
        }
      }

      await admin
        .from("ai_job_queue")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          last_error: "",
        })
        .eq("id", job.id)
        .eq("agency_id", job.agency_id);
      completed += 1;
    } catch (err) {
      const errorMsg = (err instanceof Error ? err.message : "AI worker job failed").slice(0, 900);
      const exhausted = Number(job.attempts || 1) >= Number(job.max_attempts || 5);
      const backoffSeconds = Math.min(3600, Math.pow(2, Number(job.attempts || 1)) * 15);

      await admin
        .from("ai_job_queue")
        .update({
          status: exhausted ? "dead_letter" : "failed",
          run_after: new Date(Date.now() + backoffSeconds * 1000).toISOString(),
          last_error: errorMsg,
        })
        .eq("id", job.id)
        .eq("agency_id", job.agency_id);

      if (job.routine_run_id) {
        await admin
          .from("ai_routine_runs")
          .update({
            status: "failed",
            error_message: errorMsg,
            completed_at: new Date().toISOString(),
          })
          .eq("id", job.routine_run_id)
          .eq("agency_id", job.agency_id);
      }

      if (job.routine_id) {
        const { data: rRow } = await admin
          .from("ai_routines")
          .select("failure_count")
          .eq("id", job.routine_id)
          .maybeSingle();
        await admin
          .from("ai_routines")
          .update({ failure_count: Number(rRow?.failure_count || 0) + 1 })
          .eq("id", job.routine_id)
          .eq("agency_id", job.agency_id);
      }

      if (exhausted) deadLettered += 1;
      else retried += 1;
    }
  }

  return {
    enqueuedScheduled: enqueued,
    claimed: claimedJobs.length,
    completed,
    retried,
    deadLettered,
  };
}
