import "server-only";
import { AiServiceError } from "@/lib/ai/access";
import { executeToolCall } from "@/lib/ai/gateway";
import type {
  AiApprovalCategory,
  AiApprovalRequest,
  AiApprovalStatus,
} from "@/lib/ai/types";
import { executeQueuedWhatsAppAiReplyJob } from "@/lib/ai/whatsapp-bridge";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { WhatsAppConsentPurpose } from "@/lib/whatsapp/types";

export const APPROVAL_ACTION_CATEGORIES: Array<{
  value: AiApprovalCategory;
  label: string;
}> = [
  { value: "booking_confirmation", label: "Booking / Site Visit Confirmation" },
  { value: "sensitive_message", label: "Sensitive / Unapproved Message" },
  { value: "commercial_commitment", label: "Commercial Commitment" },
  { value: "discount", label: "Discount / Price Concession" },
  { value: "crm_record_change", label: "Critical CRM Record Change" },
];

export function inferApprovalCategory(
  skillKey: string,
  args: Record<string, unknown>,
): AiApprovalCategory {
  if (skillKey === "site_visit_requests") return "booking_confirmation";
  if (skillKey === "whatsapp_sensitive_message") return "sensitive_message";

  const serialized = JSON.stringify(args).toLowerCase();
  if (/\b(discount|waiver|concession|offer price)\b/.test(serialized)) {
    return "discount";
  }
  if (/\b(booking|token amount|agreement|guarantee|commitment)\b/.test(serialized)) {
    return "commercial_commitment";
  }
  return "crm_record_change";
}

export async function listApprovalRequests(options: {
  agencyId: string;
  status?: AiApprovalStatus;
  limit?: number;
}): Promise<AiApprovalRequest[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_approval_requests")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(options.limit ?? 50, 1), 100));

  if (options.status) {
    query = query.eq("status", options.status);
  }

  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load approval requests: ${error.message}`, 500);
  }
  return (data || []) as AiApprovalRequest[];
}

export async function createApprovalRequest(options: {
  agencyId: string;
  agentId: string;
  conversationId?: string | null;
  routineRunId?: string | null;
  toolExecutionId?: string | null;
  skillKey: string;
  actionCategory?: AiApprovalCategory;
  title: string;
  proposedPayload: Record<string, unknown>;
  rationale?: string;
  expiresInHours?: number;
}): Promise<AiApprovalRequest> {
  const admin = createSupabaseAdminClient();
  const expiresAt = options.expiresInHours
    ? new Date(Date.now() + options.expiresInHours * 60 * 60 * 1000).toISOString()
    : null;

  const { data, error } = await admin
    .from("ai_approval_requests")
    .insert({
      agency_id: options.agencyId,
      agent_id: options.agentId,
      conversation_id: options.conversationId ?? null,
      routine_run_id: options.routineRunId ?? null,
      tool_execution_id: options.toolExecutionId ?? null,
      skill_key: options.skillKey,
      action_category:
        options.actionCategory ?? inferApprovalCategory(options.skillKey, options.proposedPayload),
      title: options.title.trim().slice(0, 160),
      proposed_payload: options.proposedPayload,
      rationale: (options.rationale || "").trim().slice(0, 1000),
      status: "pending",
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new AiServiceError(
      `Unable to create approval request: ${error?.message || "Unknown error"}`,
      500,
    );
  }

  await admin.from("ai_audit_events").insert({
    agency_id: options.agencyId,
    agent_id: options.agentId,
    actor_role: "ai_agent",
    event_type: "approval.requested",
    tool_name: options.skillKey,
    decision: "approval_required",
    entity_type: "ai_approval_request",
    entity_id: data.id,
    metadata: {
      action_category: data.action_category,
      title: data.title,
    },
  });

  return data as AiApprovalRequest;
}

export async function reviewApprovalRequest(options: {
  agencyId: string;
  approvalId: string;
  reviewerUser: Pick<User, "id" | "role" | "name">;
  decision: "approve" | "modify_approve" | "reject";
  modifiedPayload?: Record<string, unknown>;
  reviewNotes?: string;
}): Promise<AiApprovalRequest> {
  if (options.reviewerUser.role !== "agency_admin") {
    throw new AiServiceError("Only agency admins can review AI approval requests.", 403);
  }

  const admin = createSupabaseAdminClient();
  const { data: existingRow, error: fetchErr } = await admin
    .from("ai_approval_requests")
    .select("*")
    .eq("id", options.approvalId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (fetchErr || !existingRow) {
    throw new AiServiceError("Approval request was not found for this agency.", 404);
  }

  const existing = existingRow as AiApprovalRequest;
  if (existing.status !== "pending") {
    throw new AiServiceError(
      `Approval request has already been processed (status: ${existing.status}).`,
      409,
    );
  }

  if (existing.expires_at && Date.parse(existing.expires_at) < Date.now()) {
    await admin
      .from("ai_approval_requests")
      .update({ status: "expired" })
      .eq("id", existing.id)
      .eq("agency_id", options.agencyId)
      .eq("status", "pending");
    throw new AiServiceError("Approval request has expired.", 410);
  }

  const reviewedAt = new Date().toISOString();
  const notes = (options.reviewNotes || "").trim().slice(0, 1000);

  if (options.decision === "reject") {
    const { data: rejectedRow, error: rejectErr } = await admin
      .from("ai_approval_requests")
      .update({
        status: "rejected",
        reviewed_by: options.reviewerUser.id,
        review_notes: notes,
        reviewed_at: reviewedAt,
      })
      .eq("id", existing.id)
      .eq("agency_id", options.agencyId)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();

    if (rejectErr || !rejectedRow) {
      throw new AiServiceError("Unable to reject approval request (it may have been updated concurrently).", 409);
    }

    await admin.from("ai_audit_events").insert({
      agency_id: options.agencyId,
      agent_id: existing.agent_id,
      actor_id: options.reviewerUser.id,
      actor_role: options.reviewerUser.role,
      event_type: "approval.rejected",
      tool_name: existing.skill_key,
      decision: "deny",
      entity_type: "ai_approval_request",
      entity_id: existing.id,
      metadata: { review_notes: notes },
    });

    return rejectedRow as AiApprovalRequest;
  }

  if (
    options.decision === "modify_approve" &&
    (!options.modifiedPayload || typeof options.modifiedPayload !== "object")
  ) {
    throw new AiServiceError("Modified payload is required when choosing modify & approve.", 400);
  }

  const intermediateStatus: AiApprovalStatus =
    options.decision === "modify_approve" ? "modified_and_approved" : "approved";
  const effectivePayload =
    options.decision === "modify_approve" && options.modifiedPayload
      ? options.modifiedPayload
      : existing.proposed_payload;

  if ("agency_id" in effectivePayload || "agencyId" in effectivePayload) {
    throw new AiServiceError("Approval payload cannot contain agency identifiers.", 400);
  }

  const { data: claimedRow, error: claimErr } = await admin
    .from("ai_approval_requests")
    .update({
      status: intermediateStatus,
      modified_payload: options.decision === "modify_approve" ? effectivePayload : null,
      reviewed_by: options.reviewerUser.id,
      review_notes: notes,
      reviewed_at: reviewedAt,
    })
    .eq("id", existing.id)
    .eq("agency_id", options.agencyId)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();

  if (claimErr || !claimedRow) {
    throw new AiServiceError("Approval request was already claimed by another reviewer.", 409);
  }

  await admin.from("ai_audit_events").insert({
    agency_id: options.agencyId,
    agent_id: existing.agent_id,
    actor_id: options.reviewerUser.id,
    actor_role: options.reviewerUser.role,
    event_type: `approval.${intermediateStatus}`,
    tool_name: existing.skill_key,
    decision: "allow",
    entity_type: "ai_approval_request",
    entity_id: existing.id,
    metadata: {
      modified: options.decision === "modify_approve",
      review_notes: notes,
    },
  });

  // Execute the approved action idempotently
  let finalStatus: AiApprovalStatus = "executed";
  let executionResult: Record<string, unknown> = {};

  try {
    if (existing.skill_key === "whatsapp_sensitive_message") {
      const connectionId = String(effectivePayload.connectionId || "");
      const contactId = String(effectivePayload.contactId || "");
      const messageKind = effectivePayload.messageKind === "template" ? "template" : "text";
      const sendOutcome = await executeQueuedWhatsAppAiReplyJob({
        id: existing.id,
        agency_id: options.agencyId,
        connection_id: connectionId,
        payload: {
          contactId,
          conversationId: existing.conversation_id ?? undefined,
          agentId: existing.agent_id,
          messageKind,
          replyText:
            typeof effectivePayload.replyText === "string"
              ? effectivePayload.replyText
              : undefined,
          templateName:
            typeof effectivePayload.templateName === "string"
              ? effectivePayload.templateName
              : undefined,
          templateLanguage:
            typeof effectivePayload.templateLanguage === "string"
              ? effectivePayload.templateLanguage
              : undefined,
          consentPurpose:
            typeof effectivePayload.consentPurpose === "string"
              ? (effectivePayload.consentPurpose as WhatsAppConsentPurpose)
              : undefined,
        },
      });
      finalStatus = sendOutcome.sent ? "executed" : "failed";
      executionResult = sendOutcome as unknown as Record<string, unknown>;
    } else {
      const gatewayResult = await executeToolCall({
        agencyId: options.agencyId,
        agentId: existing.agent_id,
        conversationId: existing.conversation_id,
        skillKey: existing.skill_key,
        arguments: effectivePayload,
        idempotencyKey: `approval:${existing.id}`,
        actorUser: options.reviewerUser,
        approvedExecutionToken: true,
      });

      finalStatus = gatewayResult.ok && gatewayResult.status === "executed" ? "executed" : "failed";
      executionResult = {
        ok: gatewayResult.ok,
        status: gatewayResult.status,
        executionId: gatewayResult.executionId,
        data: gatewayResult.data,
        error: gatewayResult.error,
      };
    }
  } catch (err) {
    finalStatus = "failed";
    executionResult = {
      ok: false,
      error: err instanceof Error ? err.message : "Approved action execution failed.",
    };
  }

  const executedAt = new Date().toISOString();
  const { data: finalRow } = await admin
    .from("ai_approval_requests")
    .update({
      status: finalStatus,
      executed_at: executedAt,
      execution_result: executionResult,
    })
    .eq("id", existing.id)
    .eq("agency_id", options.agencyId)
    .select("*")
    .maybeSingle();

  await admin.from("ai_audit_events").insert({
    agency_id: options.agencyId,
    agent_id: existing.agent_id,
    actor_id: options.reviewerUser.id,
    actor_role: options.reviewerUser.role,
    event_type: finalStatus === "executed" ? "approval.executed" : "approval.execution_failed",
    tool_name: existing.skill_key,
    decision: finalStatus === "executed" ? "allow" : "error",
    entity_type: "ai_approval_request",
    entity_id: existing.id,
    metadata: executionResult,
  });

  return (finalRow || claimedRow) as AiApprovalRequest;
}
