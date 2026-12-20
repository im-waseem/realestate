import "server-only";
import { randomUUID } from "node:crypto";
import type { AiFetchLike, AiProviderAdapter } from "@/lib/ai/providers/adapter";
import { runAgentConversationTurn } from "@/lib/ai/runtime/engine";
import type { AiAgent } from "@/lib/ai/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getWhatsAppServerConfig } from "@/lib/whatsapp/config";
import type { MetaFetchLike } from "@/lib/whatsapp/meta-client";
import {
  evaluateWhatsAppOutboundPolicy,
  validateAiWhatsAppReplyText,
} from "@/lib/whatsapp/policy";
import {
  decryptConnectionProviderCredentials,
  getWhatsAppProviderAdapter,
} from "@/lib/whatsapp/providers/registry";
import type {
  WhatsAppConnection,
  WhatsAppConsentPurpose,
  WhatsAppContact,
  WhatsAppJobQueueItem,
} from "@/lib/whatsapp/types";

const HUMAN_HANDOFF_REGEX =
  /\b(human|real\s+person|agent|representative|manager|support\s+team|talk\s+to\s+someone|speak\s+to\s+someone|call\s+me)\b/i;

export type InboundWhatsAppAiOutcome = {
  handled: boolean;
  reason: string;
  enqueuedJobId?: string;
  conversationId?: string;
  agentId?: string;
};

/**
 * Process an inbound WhatsApp message through the native AI runtime,
 * enforcing human handoff, pause/resume, memory & knowledge retrieval,
 * response validation, WhatsApp policy/consent, and durable queue enqueueing.
 */
export async function handleInboundWhatsAppAi(options: {
  agencyId: string;
  connectionId: string;
  contactId: string;
  metaMessageId: string;
  receivedAt: string;
  inboundText: string;
  adapterOverride?: AiProviderAdapter;
  fetchImpl?: AiFetchLike;
}): Promise<InboundWhatsAppAiOutcome> {
  const text = options.inboundText.trim();
  if (!text) {
    return { handled: false, reason: "empty_inbound_text" };
  }

  const admin = createSupabaseAdminClient();

  // 1. Check global + agency AI feature enablement
  const { data: aiEnabled, error: aiErr } = await admin.rpc("realty_ai_enabled", {
    target_agency_id: options.agencyId,
  });
  if (aiErr || aiEnabled !== true) {
    return { handled: false, reason: "ai_not_enabled" };
  }

  // 2. Load contact and enforce opt-out / pause / handoff gates
  const { data: contactRow } = await admin
    .from("whatsapp_contacts")
    .select("*")
    .eq("id", options.contactId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (!contactRow) {
    return { handled: false, reason: "contact_not_found" };
  }
  const contact = contactRow as WhatsAppContact;

  if (contact.opted_out) {
    return { handled: false, reason: "contact_opted_out" };
  }
  if (
    contact.ai_paused ||
    contact.handoff_status === "needs_human" ||
    contact.handoff_status === "assigned"
  ) {
    return { handled: false, reason: "paused_for_human" };
  }

  // 3. Detect explicit human handoff requests
  if (HUMAN_HANDOFF_REGEX.test(text)) {
    await admin
      .from("whatsapp_contacts")
      .update({
        handoff_status: "needs_human",
        handoff_requested_at: options.receivedAt,
        ai_paused: true,
      })
      .eq("id", contact.id)
      .eq("agency_id", options.agencyId);

    await admin
      .from("ai_conversations")
      .update({ status: "paused_for_human" })
      .eq("agency_id", options.agencyId)
      .eq("whatsapp_contact_id", contact.id)
      .eq("status", "active");

    await admin.from("ai_audit_events").insert({
      agency_id: options.agencyId,
      actor_role: "customer",
      event_type: "whatsapp.human_handoff_requested",
      tool_name: "whatsapp_handoff",
      decision: "allow",
      entity_type: "whatsapp_contact",
      entity_id: contact.id,
      metadata: { meta_message_id: options.metaMessageId },
    });

    return { handled: false, reason: "human_handoff_requested" };
  }

  // 4. Resolve agency's active WhatsApp AI agent
  const { data: agents } = await admin
    .from("ai_agents")
    .select("*")
    .eq("agency_id", options.agencyId)
    .eq("status", "active")
    .order("is_default_whatsapp", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(20);

  const whatsappAgent = ((agents || []) as AiAgent[]).find((a) =>
    Array.isArray(a.channel_scope) ? a.channel_scope.includes("whatsapp") : false,
  );
  if (!whatsappAgent) {
    return { handled: false, reason: "no_active_whatsapp_agent" };
  }

  // 5. Load or create persistent WhatsApp AI conversation
  const { data: existingConv } = await admin
    .from("ai_conversations")
    .select("id,status")
    .eq("agency_id", options.agencyId)
    .eq("agent_id", whatsappAgent.id)
    .eq("whatsapp_contact_id", contact.id)
    .eq("channel", "whatsapp")
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // 6. Invoke native AI runtime (retrieves agency knowledge + customer memory + runs granted CRM tools)
  const turn = await runAgentConversationTurn({
    agencyId: options.agencyId,
    agentId: whatsappAgent.id,
    userMessage: text,
    channel: "whatsapp",
    conversationId: existingConv?.id,
    whatsappContactId: contact.id,
    leadId: contact.linked_lead_id,
    customerKey: `contact:${contact.id}`,
    storeTranscript: Boolean(whatsappAgent.memory_config?.transcript_retention_enabled),
    adapterOverride: options.adapterOverride,
    fetchImpl: options.fetchImpl,
  });

  // 7. Validate AI response text & check WhatsApp outbound policy (24h window & opt-out)
  const validated = validateAiWhatsAppReplyText(turn.replyText);
  if (!validated.valid) {
    return { handled: false, reason: validated.reason || "invalid_ai_reply" };
  }

  const policy = await evaluateWhatsAppOutboundPolicy({
    agencyId: options.agencyId,
    contact: {
      id: contact.id,
      opted_out: contact.opted_out,
      last_inbound_at: options.receivedAt,
    },
    messageKind: "text",
  });

  if (!policy.allowed) {
    await admin.from("ai_audit_events").insert({
      agency_id: options.agencyId,
      agent_id: whatsappAgent.id,
      actor_role: "system",
      event_type: "whatsapp.ai_reply_blocked_by_policy",
      tool_name: "whatsapp_outbound_policy",
      decision: "deny",
      entity_type: "whatsapp_contact",
      entity_id: contact.id,
      metadata: { reason: policy.reason },
    });
    return { handled: false, reason: policy.reason };
  }

  // 8. Enqueue reply onto existing durable PostgreSQL queue (whatsapp_job_queue)
  const jobId = randomUUID();
  const idempotencyKey = `ai_reply:${options.metaMessageId || jobId}`;
  const { error: enqueueErr } = await admin.from("whatsapp_job_queue").insert({
    id: jobId,
    agency_id: options.agencyId,
    connection_id: options.connectionId,
    job_type: "send_ai_reply",
    idempotency_key: idempotencyKey,
    payload: {
      contactId: contact.id,
      conversationId: turn.conversation.id,
      agentId: whatsappAgent.id,
      messageKind: "text",
      replyText: validated.text,
    },
    status: "queued",
  });

  if (enqueueErr && !/duplicate|unique|23505/i.test(enqueueErr.message)) {
    throw new Error(`Unable to enqueue AI WhatsApp reply: ${enqueueErr.message}`);
  }

  return {
    handled: true,
    reason: "enqueued",
    enqueuedJobId: jobId,
    conversationId: turn.conversation.id,
    agentId: whatsappAgent.id,
  };
}

/**
 * Execute a queued `send_ai_reply` job from `whatsapp_job_queue`,
 * re-checking policy/consent/opt-out right before sending via Meta Cloud API.
 */
export async function executeQueuedWhatsAppAiReplyJob(
  job: Pick<WhatsAppJobQueueItem, "id" | "agency_id" | "connection_id" | "payload">,
  options: { fetchImpl?: MetaFetchLike; graphApiVersion?: string } = {},
): Promise<{ sent: boolean; metaMessageId?: string; skippedReason?: string }> {
  const admin = createSupabaseAdminClient();
  const payload = (job.payload || {}) as {
    contactId?: string;
    conversationId?: string;
    agentId?: string;
    messageKind?: "text" | "template";
    replyText?: string;
    templateName?: string;
    templateLanguage?: string;
    templateComponents?: Record<string, unknown>[];
    consentPurpose?: WhatsAppConsentPurpose;
  };

  if (!payload.contactId) {
    return { sent: false, skippedReason: "missing_contact_id" };
  }

  const [connRes, contactRes] = await Promise.all([
    admin
      .from("whatsapp_connections")
      .select("*")
      .eq("id", job.connection_id)
      .eq("agency_id", job.agency_id)
      .maybeSingle(),
    admin
      .from("whatsapp_contacts")
      .select("*")
      .eq("id", payload.contactId)
      .eq("agency_id", job.agency_id)
      .maybeSingle(),
  ]);

  const conn = connRes.data as WhatsAppConnection | null;
  const contact = contactRes.data as WhatsAppContact | null;
  if (!conn || conn.connection_status !== "connected") {
    return { sent: false, skippedReason: "connection_not_connected" };
  }
  if (!contact) {
    return { sent: false, skippedReason: "contact_not_found" };
  }

  const messageKind = payload.messageKind === "template" ? "template" : "text";
  const policy = await evaluateWhatsAppOutboundPolicy({
    agencyId: job.agency_id,
    contact,
    messageKind,
    templateName: payload.templateName,
    templateLanguage: payload.templateLanguage,
    consentPurpose: payload.consentPurpose,
  });

  if (!policy.allowed) {
    return { sent: false, skippedReason: policy.reason };
  }

  const providerId = conn.provider || "meta_cloud";
  const adapter = getWhatsAppProviderAdapter(providerId);
  const credentials = decryptConnectionProviderCredentials(conn);
  const graphApiVersion =
    providerId === "meta_cloud"
      ? options.graphApiVersion || getWhatsAppServerConfig().graphApiVersion
      : undefined;

  let metaMessageId: string;
  let charCount = 0;

  if (messageKind === "template") {
    if (!adapter.metadata.capabilities.templateMessaging) {
      return { sent: false, skippedReason: "provider_template_messaging_unsupported" };
    }
    const res = await adapter.sendTemplateMessage({
      connection: conn,
      credentials,
      toPhone: contact.phone_number,
      templateName: payload.templateName || "",
      languageCode: payload.templateLanguage || "en",
      components: payload.templateComponents,
      idempotencyKey: job.id,
      graphApiVersion,
      fetchImpl: options.fetchImpl,
    });
    metaMessageId = res.providerMessageId;
  } else {
    if (!adapter.metadata.capabilities.textMessaging) {
      return { sent: false, skippedReason: "provider_text_messaging_unsupported" };
    }
    const text = (payload.replyText || "").trim();
    const validated = validateAiWhatsAppReplyText(text);
    if (!validated.valid) {
      return { sent: false, skippedReason: validated.reason || "invalid_reply_text" };
    }
    charCount = validated.text.length;
    const res = await adapter.sendTextMessage({
      connection: conn,
      credentials,
      toPhone: contact.phone_number,
      text: validated.text,
      idempotencyKey: job.id,
      graphApiVersion,
      fetchImpl: options.fetchImpl,
    });
    metaMessageId = res.providerMessageId;
  }

  const nowIso = new Date().toISOString();
  await admin.from("whatsapp_messages").insert({
    agency_id: job.agency_id,
    connection_id: conn.id,
    contact_id: contact.id,
    direction: "outbound",
    meta_message_id: metaMessageId,
    message_type: messageKind,
    template_name: messageKind === "template" ? payload.templateName || "" : "",
    content_metadata: {
      ai_generated: true,
      provider: providerId,
      char_count: charCount,
      agent_id: payload.agentId || null,
      conversation_id: payload.conversationId || null,
    },
    delivery_status: "sent",
    sent_at: nowIso,
  });

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: job.agency_id,
    actor_role: "ai_agent",
    event_type: "whatsapp.ai_reply_sent",
    entity_type: "whatsapp_contact",
    entity_id: contact.id,
    metadata: {
      provider: providerId,
      meta_message_id: metaMessageId,
      message_kind: messageKind,
      agent_id: payload.agentId || null,
    },
  });

  return { sent: true, metaMessageId };
}
