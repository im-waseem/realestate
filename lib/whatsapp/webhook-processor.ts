import "server-only";
import { executeQueuedWhatsAppAiReplyJob, handleInboundWhatsAppAi } from "@/lib/ai/whatsapp-bridge";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { applyWhatsAppOptOut, normalizeMetaSenderPhone } from "./opt-out";
import type {
  WhatsAppCampaignRecipient,
  WhatsAppConnection,
  WhatsAppDeliveryStatus,
  WhatsAppMessage,
  WhatsAppMessageType,
  WhatsAppRecipientStatus,
  WhatsAppTemplateApprovalStatus,
} from "./types";

const STATUS_RANK: Record<string, number> = {
  queued: 0,
  pending: 0,
  sending: 1,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: -1,
};

const VALID_MESSAGE_TYPES = new Set<WhatsAppMessageType>([
  "template",
  "text",
  "image",
  "document",
  "interactive",
  "button",
  "reaction",
  "unknown",
]);

function mapMessageType(raw: string | undefined): WhatsAppMessageType {
  if (raw && VALID_MESSAGE_TYPES.has(raw as WhatsAppMessageType)) {
    return raw as WhatsAppMessageType;
  }
  return "unknown";
}

function mapTemplateApprovalStatus(rawEvent: string | undefined): WhatsAppTemplateApprovalStatus | null {
  const upper = (rawEvent || "").trim().toUpperCase();
  if (upper === "APPROVED") return "APPROVED";
  if (upper === "REJECTED") return "REJECTED";
  if (upper === "PAUSED" || upper === "FLAGGED" || upper === "PENDING_DELETION") return "PAUSED";
  if (upper === "DISABLED") return "DISABLED";
  if (upper === "IN_APPEAL") return "IN_APPEAL";
  if (upper === "LIMIT_EXCEEDED") return "LIMIT_EXCEEDED";
  if (upper === "DELETED") return "DELETED";
  if (upper === "PENDING") return "PENDING";
  return null;
}

function unixSecondsToIso(ts: string | number | undefined): string {
  const num = typeof ts === "number" ? ts : Number(ts);
  if (Number.isFinite(num) && num > 1_000_000_000) {
    return new Date(num * 1000).toISOString();
  }
  return new Date().toISOString();
}

function shouldAdvanceStatus(currentStatus: string | undefined, nextStatus: string): boolean {
  if (!currentStatus) return true;
  if (currentStatus === nextStatus) return false;
  if (nextStatus === "failed") {
    return currentStatus !== "delivered" && currentStatus !== "read";
  }
  const curRank = STATUS_RANK[currentStatus] ?? 0;
  const nextRank = STATUS_RANK[nextStatus] ?? 0;
  return nextRank > curRank;
}

function logOperationalEvent(level: "info" | "warn" | "error", details: Record<string, unknown>) {
  const line = JSON.stringify({
    service: "whatsapp_webhook_processor",
    ts: new Date().toISOString(),
    ...details,
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

async function handleInboundMessageEvent(options: {
  agencyId: string;
  connectionId: string;
  payload: Record<string, unknown>;
  ephemeralInboundText?: string;
}) {
  const admin = createSupabaseAdminClient();
  const metaMessageId = String(options.payload.meta_message_id || "").trim();
  const rawFrom = String(options.payload.sender_raw || "").trim();
  const phoneNumber = normalizeMetaSenderPhone(rawFrom);
  const receivedAt = unixSecondsToIso(options.payload.timestamp as string | number | undefined);
  const msgType = mapMessageType(String(options.payload.message_type || "unknown"));
  const contactName = String(options.payload.sender_profile_name || "").slice(0, 150);

  let contactId: string | null = null;
  if (phoneNumber) {
    const { data: existingContact } = await admin
      .from("whatsapp_contacts")
      .select("id,name")
      .eq("agency_id", options.agencyId)
      .eq("phone_number", phoneNumber)
      .maybeSingle();

    if (existingContact?.id) {
      contactId = existingContact.id;
    } else {
      const { data: createdContact, error: insertContactError } = await admin
        .from("whatsapp_contacts")
        .insert({
          agency_id: options.agencyId,
          phone_number: phoneNumber,
          name: contactName,
          source: "inbound_whatsapp",
        })
        .select("id")
        .single();

      if (insertContactError) {
        // Handle concurrent creation race for (agency_id, phone_number)
        const { data: raceContact } = await admin
          .from("whatsapp_contacts")
          .select("id")
          .eq("agency_id", options.agencyId)
          .eq("phone_number", phoneNumber)
          .maybeSingle();
        contactId = raceContact?.id ?? null;
      } else {
        contactId = createdContact?.id ?? null;
      }
    }
  }

  // Idempotent message insert guarded by (connection_id, meta_message_id)
  if (metaMessageId) {
    const { data: existingMessage } = await admin
      .from("whatsapp_messages")
      .select("id")
      .eq("agency_id", options.agencyId)
      .eq("connection_id", options.connectionId)
      .eq("meta_message_id", metaMessageId)
      .maybeSingle();

    if (!existingMessage) {
      const contentMetadata =
        typeof options.payload.content_metadata === "object" && options.payload.content_metadata !== null
          ? (options.payload.content_metadata as Record<string, unknown>)
          : {};

      const { error: msgInsertError } = await admin.from("whatsapp_messages").insert({
        agency_id: options.agencyId,
        connection_id: options.connectionId,
        contact_id: contactId,
        direction: "inbound",
        meta_message_id: metaMessageId,
        message_type: msgType,
        content_metadata: contentMetadata,
        delivery_status: "received",
        received_at: receivedAt,
      });

      if (msgInsertError && !/duplicate|unique|23505/i.test(msgInsertError.message)) {
        throw new Error(`Unable to store inbound WhatsApp message metadata: ${msgInsertError.message}`);
      }
    }
  }

  if (options.payload.opt_out_detected === true && contactId && phoneNumber) {
    await applyWhatsAppOptOut({
      agencyId: options.agencyId,
      contactId,
      phoneNumber,
      metaMessageId: metaMessageId || "inbound",
      detector: String(options.payload.opt_out_detector || "webhook"),
      reason: String(options.payload.opt_out_reason || "matched_stop_keyword"),
    });
  } else if (contactId) {
    await admin
      .from("whatsapp_contacts")
      .update({ last_inbound_at: receivedAt })
      .eq("id", contactId)
      .eq("agency_id", options.agencyId);

    let aiHandled = false;
    if (options.ephemeralInboundText) {
      try {
        const aiOutcome = await handleInboundWhatsAppAi({
          agencyId: options.agencyId,
          connectionId: options.connectionId,
          contactId,
          metaMessageId: metaMessageId || "inbound",
          receivedAt,
          inboundText: options.ephemeralInboundText,
        });
        aiHandled = aiOutcome.handled;
      } catch (err) {
        logOperationalEvent("warn", {
          event: "whatsapp_ai_bridge_fallback",
          agency_id: options.agencyId,
          contact_id: contactId,
          error: err instanceof Error ? err.message : "AI bridge failed",
        });
      }
    }

    if (!aiHandled) {
      await admin
        .from("whatsapp_contacts")
        .update({
          handoff_status: "needs_human",
          handoff_requested_at: receivedAt,
        })
        .eq("id", contactId)
        .eq("agency_id", options.agencyId)
        .in("handoff_status", ["none", "resolved"]);
    }
  }
}

async function handleStatusUpdateEvent(options: {
  agencyId: string;
  connectionId: string;
  payload: Record<string, unknown>;
}) {
  const admin = createSupabaseAdminClient();
  const metaMessageId = String(options.payload.meta_message_id || "").trim();
  const nextStatus = String(options.payload.status || "").trim().toLowerCase();
  if (!metaMessageId || !["sent", "delivered", "read", "failed"].includes(nextStatus)) {
    return;
  }

  const eventTimeIso = unixSecondsToIso(options.payload.timestamp as string | number | undefined);
  const errorCode = String(options.payload.error_code || "").slice(0, 64);
  const errorMessage = String(options.payload.error_message || "").slice(0, 1000);

  // 1. Update agency's whatsapp_messages row monotonically
  const { data: msgRow } = await admin
    .from("whatsapp_messages")
    .select("id,delivery_status")
    .eq("agency_id", options.agencyId)
    .eq("connection_id", options.connectionId)
    .eq("meta_message_id", metaMessageId)
    .maybeSingle();

  if (msgRow && shouldAdvanceStatus(msgRow.delivery_status, nextStatus)) {
    const patch: Partial<WhatsAppMessage> = {
      delivery_status: nextStatus as WhatsAppDeliveryStatus,
    };
    if (nextStatus === "sent") patch.sent_at = eventTimeIso;
    if (nextStatus === "delivered") patch.delivered_at = eventTimeIso;
    if (nextStatus === "read") patch.read_at = eventTimeIso;
    if (nextStatus === "failed") {
      patch.failed_at = eventTimeIso;
      patch.error_code = errorCode;
      patch.error_message = errorMessage;
    }

    await admin
      .from("whatsapp_messages")
      .update(patch)
      .eq("id", msgRow.id)
      .eq("agency_id", options.agencyId);
  }

  // 2. Update agency's whatsapp_campaign_recipients row monotonically
  const { data: recRow } = await admin
    .from("whatsapp_campaign_recipients")
    .select("id,recipient_status")
    .eq("agency_id", options.agencyId)
    .eq("meta_message_id", metaMessageId)
    .maybeSingle();

  if (recRow && shouldAdvanceStatus(recRow.recipient_status, nextStatus)) {
    const patch: Partial<WhatsAppCampaignRecipient> = {
      recipient_status: nextStatus as WhatsAppRecipientStatus,
    };
    if (nextStatus === "sent") patch.sent_at = eventTimeIso;
    if (nextStatus === "delivered") patch.delivered_at = eventTimeIso;
    if (nextStatus === "read") patch.read_at = eventTimeIso;
    if (nextStatus === "failed") {
      patch.failed_at = eventTimeIso;
      patch.error_code = errorCode;
      patch.error_message = errorMessage;
    }

    await admin
      .from("whatsapp_campaign_recipients")
      .update(patch)
      .eq("id", recRow.id)
      .eq("agency_id", options.agencyId);
  }
}

async function handleTemplateStatusEvent(options: {
  agencyId: string;
  connectionId: string;
  payload: Record<string, unknown>;
}) {
  const mappedStatus = mapTemplateApprovalStatus(String(options.payload.event || ""));
  if (!mappedStatus) return;

  const admin = createSupabaseAdminClient();
  const templateId = String(options.payload.message_template_id || "").trim();
  const templateName = String(options.payload.message_template_name || "").trim();
  const templateLanguage = String(options.payload.message_template_language || "").trim();
  const reason = String(options.payload.reason || "").slice(0, 1000);
  const nowIso = new Date().toISOString();

  if (templateId) {
    const { data: updatedById } = await admin
      .from("whatsapp_templates")
      .update({
        approval_status: mappedStatus,
        rejection_reason: mappedStatus === "REJECTED" ? reason : "",
        last_synced_at: nowIso,
      })
      .eq("agency_id", options.agencyId)
      .eq("connection_id", options.connectionId)
      .eq("meta_template_id", templateId)
      .select("id");

    if (updatedById && updatedById.length > 0) return;
  }

  if (templateName && templateLanguage) {
    await admin
      .from("whatsapp_templates")
      .update({
        approval_status: mappedStatus,
        rejection_reason: mappedStatus === "REJECTED" ? reason : "",
        last_synced_at: nowIso,
      })
      .eq("agency_id", options.agencyId)
      .eq("connection_id", options.connectionId)
      .eq("template_name", templateName)
      .eq("language", templateLanguage);
  }
}

async function handlePhoneQualityEvent(options: {
  agencyId: string;
  connectionId: string;
  payload: Record<string, unknown>;
}) {
  const admin = createSupabaseAdminClient();
  const patch: Partial<WhatsAppConnection> = {
    last_sync_at: new Date().toISOString(),
  };

  const quality = String(options.payload.quality_rating || "").trim().toLowerCase();
  if (quality) patch.quality_rating = quality.slice(0, 40);

  const currentLimit = String(options.payload.current_limit || "").trim();
  if (currentLimit) patch.messaging_limit_tier = currentLimit.slice(0, 64);

  const eventName = String(options.payload.event || "").trim().toUpperCase();
  if (eventName === "FLAGGED") patch.quality_rating = quality || "yellow";

  await admin
    .from("whatsapp_connections")
    .update(patch)
    .eq("id", options.connectionId)
    .eq("agency_id", options.agencyId);
}

async function handleAccountOrNameUpdateEvent(options: {
  agencyId: string;
  connectionId: string;
  eventType: string;
  payload: Record<string, unknown>;
}) {
  const admin = createSupabaseAdminClient();
  const eventName = String(options.payload.event || options.payload.decision || "").trim().toUpperCase();
  const reason = String(options.payload.reason || options.payload.rejection_reason || "").slice(0, 300);

  if (options.eventType === "phone_number_name_update") {
    const verifiedName = String(options.payload.verified_name || "").trim().slice(0, 150);
    if (eventName === "APPROVED" && verifiedName) {
      await admin
        .from("whatsapp_connections")
        .update({
          verified_name: verifiedName,
          last_sync_at: new Date().toISOString(),
        })
        .eq("id", options.connectionId)
        .eq("agency_id", options.agencyId);
    }
    return;
  }

  const revokeSignals = new Set([
    "ACCOUNT_DISABLED",
    "ACCOUNT_DELETED",
    "PARTNER_REMOVED",
    "PERMISSION_REVOKED",
    "DISABLE",
  ]);
  const errorSignals = new Set(["ACCOUNT_RESTRICTED", "ACCOUNT_VIOLATION", "RESTRICTION"]);

  if (revokeSignals.has(eventName) || errorSignals.has(eventName)) {
    const nextStatus = revokeSignals.has(eventName) ? "permission_revoked" : "error";
    await admin
      .from("whatsapp_connections")
      .update({
        connection_status: nextStatus,
        last_error: reason || `Meta reported ${eventName}`,
        last_sync_at: new Date().toISOString(),
      })
      .eq("id", options.connectionId)
      .eq("agency_id", options.agencyId);

    // Pause queued/scheduled campaigns ONLY for this affected agency connection.
    await admin
      .from("whatsapp_campaigns")
      .update({ campaign_status: "paused" })
      .eq("agency_id", options.agencyId)
      .eq("connection_id", options.connectionId)
      .in("campaign_status", ["scheduled", "queued"]);
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_role: "system",
    event_type: `whatsapp.webhook_${options.eventType}`,
    entity_type: "whatsapp_connection",
    entity_id: options.connectionId,
    metadata: {
      meta_event: eventName || options.eventType,
      reason,
    },
  });
}

export async function processSingleWebhookEvent(
  webhookEventId: string,
  options: { ephemeralInboundText?: string } = {},
): Promise<{
  status: "processed" | "ignored" | "failed";
  error?: string;
}> {
  const admin = createSupabaseAdminClient();
  const { data: eventRow, error } = await admin
    .from("whatsapp_webhook_events")
    .select("*")
    .eq("id", webhookEventId)
    .maybeSingle();

  if (error || !eventRow) {
    return { status: "failed", error: error?.message || "Webhook event not found." };
  }

  if (eventRow.processing_status === "processed" || eventRow.processing_status === "ignored") {
    return { status: eventRow.processing_status };
  }
  if (eventRow.processing_status === "processing") {
    return { status: "ignored" };
  }

  if (!eventRow.agency_id || !eventRow.connection_id) {
    await admin
      .from("whatsapp_webhook_events")
      .update({
        processing_status: "ignored",
        processed_at: new Date().toISOString(),
      })
      .eq("id", webhookEventId);
    return { status: "ignored" };
  }

  const agencyId = eventRow.agency_id;
  const connectionId = eventRow.connection_id;
  const payload = (eventRow.event_payload || {}) as Record<string, unknown>;

  try {
    await admin
      .from("whatsapp_webhook_events")
      .update({ processing_status: "processing" })
      .eq("id", webhookEventId);

    switch (eventRow.event_type) {
      case "inbound_message":
        await handleInboundMessageEvent({
          agencyId,
          connectionId,
          payload,
          ephemeralInboundText: options.ephemeralInboundText,
        });
        break;
      case "message_status":
        await handleStatusUpdateEvent({ agencyId, connectionId, payload });
        break;
      case "message_template_status_update":
        await handleTemplateStatusEvent({ agencyId, connectionId, payload });
        break;
      case "phone_number_quality_update":
        await handlePhoneQualityEvent({ agencyId, connectionId, payload });
        break;
      case "account_update":
      case "account_alerts":
      case "phone_number_name_update":
        await handleAccountOrNameUpdateEvent({
          agencyId,
          connectionId,
          eventType: eventRow.event_type,
          payload,
        });
        break;
      default:
        break;
    }

    await admin
      .from("whatsapp_webhook_events")
      .update({
        processing_status: "processed",
        error_message: "",
        processed_at: new Date().toISOString(),
      })
      .eq("id", webhookEventId);

    return { status: "processed" };
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 900) : "Webhook processing failed.";
    await admin
      .from("whatsapp_webhook_events")
      .update({
        processing_status: "failed",
        retry_count: Number(eventRow.retry_count || 0) + 1,
        error_message: message,
      })
      .eq("id", webhookEventId);

    logOperationalEvent("error", {
      event: "webhook_processing_error",
      webhook_event_id: webhookEventId,
      agency_id: agencyId,
      connection_id: connectionId,
      event_type: eventRow.event_type,
      error: message,
    });
    return { status: "failed", error: message };
  }
}

/**
 * Drain queued `process_webhook_event` jobs from PostgreSQL `whatsapp_job_queue`
 * using `realty_claim_whatsapp_jobs` with retry backoff and dead-letter handling.
 */
export async function processWhatsAppWebhookQueue(options: {
  workerId?: string;
  batchSize?: number;
  maxPerConnection?: number;
} = {}): Promise<{
  claimed: number;
  completed: number;
  retried: number;
  deadLettered: number;
}> {
  const admin = createSupabaseAdminClient();
  const workerId = options.workerId || "nextjs-webhook-worker";
  const batchSize = options.batchSize ?? 25;
  const maxPerConnection = options.maxPerConnection ?? 10;

  const { data: claimedJobs, error: claimError } = await admin.rpc("realty_claim_whatsapp_jobs", {
    batch_size: batchSize,
    worker_id: workerId,
    max_per_connection: maxPerConnection,
  });

  if (claimError || !Array.isArray(claimedJobs)) {
    logOperationalEvent("warn", {
      event: "webhook_queue_claim_skipped",
      error: claimError?.message || "No claimed jobs",
    });
    return { claimed: 0, completed: 0, retried: 0, deadLettered: 0 };
  }

  let completed = 0;
  let retried = 0;
  let deadLettered = 0;

  for (const job of claimedJobs) {
    if (job.job_type === "send_ai_reply") {
      try {
        const sendOutcome = await executeQueuedWhatsAppAiReplyJob(job);
        await admin
          .from("whatsapp_job_queue")
          .update({
            status: "completed",
            completed_at: new Date().toISOString(),
            last_error: sendOutcome.skippedReason ? `skipped:${sendOutcome.skippedReason}` : "",
          })
          .eq("id", job.id)
          .eq("agency_id", job.agency_id);
        completed += 1;
      } catch (err) {
        const exhausted = Number(job.attempts || 1) >= Number(job.max_attempts || 5);
        const backoffSeconds = Math.min(3600, Math.pow(2, Number(job.attempts || 1)) * 15);
        await admin
          .from("whatsapp_job_queue")
          .update({
            status: exhausted ? "dead_letter" : "failed",
            run_after: new Date(Date.now() + backoffSeconds * 1000).toISOString(),
            last_error: (err instanceof Error ? err.message : "AI reply delivery failed").slice(0, 900),
          })
          .eq("id", job.id)
          .eq("agency_id", job.agency_id);

        if (exhausted) deadLettered += 1;
        else retried += 1;
      }
      continue;
    }

    if (job.job_type !== "process_webhook_event") continue;
    const jobPayload = (job.payload || {}) as Record<string, unknown>;
    const webhookEventId = String(jobPayload.webhookEventId || "");

    const outcome = await processSingleWebhookEvent(webhookEventId);
    if (outcome.status === "processed" || outcome.status === "ignored") {
      await admin
        .from("whatsapp_job_queue")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          last_error: "",
        })
        .eq("id", job.id)
        .eq("agency_id", job.agency_id);
      completed += 1;
    } else {
      const exhausted = Number(job.attempts || 1) >= Number(job.max_attempts || 5);
      const backoffSeconds = Math.min(3600, Math.pow(2, Number(job.attempts || 1)) * 15);
      await admin
        .from("whatsapp_job_queue")
        .update({
          status: exhausted ? "dead_letter" : "failed",
          run_after: new Date(Date.now() + backoffSeconds * 1000).toISOString(),
          last_error: (outcome.error || "Webhook event processing failed").slice(0, 900),
        })
        .eq("id", job.id)
        .eq("agency_id", job.agency_id);

      if (exhausted) deadLettered += 1;
      else retried += 1;
    }
  }

  return {
    claimed: claimedJobs.length,
    completed,
    retried,
    deadLettered,
  };
}

/**
 * Targeted fast processor invoked right after webhook persistence (`after()` / tests)
 * for specific persisted webhook event IDs, updating matching queue jobs cleanly.
 */
export async function processPersistedWebhookEvents(
  webhookEventIds: string[],
  options: { inboundTexts?: Record<string, string> } = {},
): Promise<{
  processed: number;
  ignored: number;
  failed: number;
}> {
  const admin = createSupabaseAdminClient();
  let processed = 0;
  let ignored = 0;
  let failed = 0;

  for (const eventId of webhookEventIds) {
    const outcome = await processSingleWebhookEvent(eventId, {
      ephemeralInboundText: options.inboundTexts?.[eventId],
    });
    if (outcome.status === "processed") {
      processed += 1;
      await admin
        .from("whatsapp_job_queue")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          last_error: "",
        })
        .eq("idempotency_key", `webhook_job:${eventId}`);
    } else if (outcome.status === "ignored") {
      ignored += 1;
      await admin
        .from("whatsapp_job_queue")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          last_error: "Ignored unknown or disconnected target",
        })
        .eq("idempotency_key", `webhook_job:${eventId}`);
    } else {
      failed += 1;
      const { data: jobRow } = await admin
        .from("whatsapp_job_queue")
        .select("id,attempts,max_attempts")
        .eq("idempotency_key", `webhook_job:${eventId}`)
        .maybeSingle();

      if (jobRow) {
        const nextAttempts = Number(jobRow.attempts || 0) + 1;
        const exhausted = nextAttempts >= Number(jobRow.max_attempts || 5);
        const backoffSeconds = Math.min(3600, Math.pow(2, nextAttempts) * 15);
        await admin
          .from("whatsapp_job_queue")
          .update({
            status: exhausted ? "dead_letter" : "failed",
            attempts: nextAttempts,
            run_after: new Date(Date.now() + backoffSeconds * 1000).toISOString(),
            last_error: (outcome.error || "Webhook event processing failed").slice(0, 900),
          })
          .eq("id", jobRow.id);
      }
    }
  }

  return { processed, ignored, failed };
}
