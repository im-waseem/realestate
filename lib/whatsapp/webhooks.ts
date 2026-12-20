import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { NormalizedProviderWebhookCandidate } from "@/lib/whatsapp/providers/types";
import { detectWhatsAppOptOut, loadAgencyOptOutPhrases } from "./opt-out";

const metaChangeSchema = z.object({
  field: z.string().trim().min(1).max(80),
  value: z.record(z.string(), z.unknown()),
});

const metaEntrySchema = z.object({
  id: z.string().trim().min(1).max(64),
  time: z.union([z.number(), z.string()]).optional(),
  changes: z.array(metaChangeSchema).default([]),
});

export const metaWebhookPayloadSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(metaEntrySchema).min(1),
});

export type MetaWebhookPayload = z.infer<typeof metaWebhookPayloadSchema>;

type ActiveConnectionMatch = {
  id: string;
  agency_id: string;
  waba_id: string;
  phone_number_id: string;
  connection_status: string;
};

type AtomicWebhookCandidate = {
  dedupKey: string;
  wabaId: string;
  phoneNumberId: string;
  eventType: string;
  ephemeralInboundText?: string;
  buildEventPayload: (customOptOutPhrases: string[]) => Record<string, unknown>;
};

export type WebhookIngestionResult = {
  received: number;
  enqueued: number;
  duplicates: number;
  ignoredUnknown: number;
  persistedEventIds: string[];
  ephemeralInboundTexts: Record<string, string>;
};

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

/**
 * Validate Meta GET webhook subscription verification request using timing-safe comparison.
 */
export function verifyMetaWebhookChallenge(options: {
  mode: string | null;
  verifyToken: string | null;
  challenge: string | null;
  expectedVerifyToken: string;
}): { ok: true; challenge: string } | { ok: false; error: string } {
  if (options.mode !== "subscribe") {
    return { ok: false, error: "Invalid hub.mode." };
  }
  if (!options.challenge) {
    return { ok: false, error: "Missing hub.challenge." };
  }
  if (!options.verifyToken || !timingSafeTextEqual(options.verifyToken, options.expectedVerifyToken)) {
    return { ok: false, error: "Invalid webhook verification token." };
  }
  return { ok: true, challenge: options.challenge };
}

/**
 * Verify Meta `X-Hub-Signature-256` against the raw request bytes using HMAC-SHA256.
 */
export function verifyMetaWebhookSignature(options: {
  rawBody: Buffer;
  signatureHeader: string | null;
  appSecret: string;
}): boolean {
  const header = options.signatureHeader?.trim() || "";
  const match = /^sha256=([0-9a-fA-F]{64})$/.exec(header);
  if (!match?.[1]) return false;

  const receivedDigest = Buffer.from(match[1], "hex");
  const expectedDigest = createHmac("sha256", options.appSecret)
    .update(options.rawBody)
    .digest();

  if (receivedDigest.length !== expectedDigest.length) return false;
  return timingSafeEqual(receivedDigest, expectedDigest);
}

function stableHashSuffix(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

function extractMediaMetadata(msg: Record<string, unknown>): {
  hasMedia: boolean;
  mediaMimeType: string;
} {
  const mediaKeys = ["image", "document", "video", "audio", "sticker"];
  for (const key of mediaKeys) {
    const mediaObj = msg[key];
    if (mediaObj && typeof mediaObj === "object") {
      const mimeType = String((mediaObj as Record<string, unknown>).mime_type || "").slice(0, 100);
      return { hasMedia: true, mediaMimeType: mimeType };
    }
  }
  return { hasMedia: false, mediaMimeType: "" };
}

function extractWebhookCandidates(payload: MetaWebhookPayload): AtomicWebhookCandidate[] {
  const candidates: AtomicWebhookCandidate[] = [];

  for (const entry of payload.entry) {
    const wabaId = entry.id.trim().slice(0, 64);

    for (const change of entry.changes) {
      const field = change.field.trim();
      const value = change.value || {};
      const metadata =
        value.metadata && typeof value.metadata === "object"
          ? (value.metadata as Record<string, unknown>)
          : {};
      const phoneNumberId = String(metadata.phone_number_id || value.phone_number_id || "")
        .trim()
        .slice(0, 64);

      if (field === "messages") {
        const contacts = Array.isArray(value.contacts)
          ? (value.contacts as Array<Record<string, unknown>>)
          : [];
        const contactNames = new Map<string, string>();
        for (const c of contacts) {
          const waId = String(c.wa_id || "").trim();
          const profile =
            c.profile && typeof c.profile === "object"
              ? (c.profile as Record<string, unknown>)
              : undefined;
          const name = String(profile?.name || "").trim().slice(0, 150);
          if (waId && name) contactNames.set(waId, name);
        }

        const messages = Array.isArray(value.messages)
          ? (value.messages as Array<Record<string, unknown>>)
          : [];
        for (const msg of messages) {
          const metaMessageId = String(msg.id || "").trim();
          const senderRaw = String(msg.from || msg.from_user_id || "").trim();
          const messageType = String(msg.type || "unknown").trim();
          const timestamp = msg.timestamp as string | number | undefined;

          const textObj =
            msg.text && typeof msg.text === "object"
              ? (msg.text as Record<string, unknown>)
              : undefined;
          const textBody = typeof textObj?.body === "string" ? textObj.body : undefined;

          const buttonObj =
            msg.button && typeof msg.button === "object"
              ? (msg.button as Record<string, unknown>)
              : undefined;
          const interactiveObj =
            msg.interactive && typeof msg.interactive === "object"
              ? (msg.interactive as Record<string, unknown>)
              : undefined;
          const buttonReply =
            interactiveObj?.button_reply && typeof interactiveObj.button_reply === "object"
              ? (interactiveObj.button_reply as Record<string, unknown>)
              : undefined;
          const listReply =
            interactiveObj?.list_reply && typeof interactiveObj.list_reply === "object"
              ? (interactiveObj.list_reply as Record<string, unknown>)
              : undefined;

          const { hasMedia, mediaMimeType } = extractMediaMetadata(msg);
          const dedupKey = `msg:${wabaId}:${phoneNumberId}:${metaMessageId || stableHashSuffix(msg)}`;
          const interactiveReplyText =
            typeof buttonReply?.title === "string"
              ? buttonReply.title
              : typeof listReply?.title === "string"
                ? listReply.title
                : typeof buttonObj?.text === "string"
                  ? buttonObj.text
                  : undefined;

          candidates.push({
            dedupKey,
            wabaId,
            phoneNumberId,
            eventType: "inbound_message",
            ephemeralInboundText: (textBody || interactiveReplyText || "").trim() || undefined,
            buildEventPayload: (customPhrases) => {
              const optOut = detectWhatsAppOptOut({
                textBody,
                buttonPayload: typeof buttonObj?.payload === "string" ? buttonObj.payload : undefined,
                buttonText: typeof buttonObj?.text === "string" ? buttonObj.text : undefined,
                interactiveReplyId:
                  typeof buttonReply?.id === "string"
                    ? buttonReply.id
                    : typeof listReply?.id === "string"
                      ? listReply.id
                      : undefined,
                interactiveReplyTitle:
                  typeof buttonReply?.title === "string"
                    ? buttonReply.title
                    : typeof listReply?.title === "string"
                      ? listReply.title
                      : undefined,
                customPhrases,
              });

              // Content minimization: do NOT persist raw textBody or media URLs.
              return {
                meta_message_id: metaMessageId,
                sender_raw: senderRaw,
                sender_profile_name: contactNames.get(senderRaw) || "",
                message_type: messageType,
                timestamp: timestamp ?? "",
                opt_out_detected: optOut.matched,
                opt_out_detector: optOut.detector,
                opt_out_reason: optOut.reason,
                content_metadata: {
                  has_text: Boolean(textBody && textBody.length > 0),
                  char_count: textBody ? textBody.length : 0,
                  has_media: hasMedia,
                  media_mime_type: mediaMimeType,
                  has_interactive_reply: Boolean(buttonObj || buttonReply || listReply),
                  opt_out_detected: optOut.matched,
                },
              };
            },
          });
        }

        const statuses = Array.isArray(value.statuses)
          ? (value.statuses as Array<Record<string, unknown>>)
          : [];
        for (const st of statuses) {
          const metaMessageId = String(st.id || "").trim();
          const status = String(st.status || "").trim().toLowerCase();
          const timestamp = String(st.timestamp || "");
          const errors = Array.isArray(st.errors)
            ? (st.errors as Array<Record<string, unknown>>)
            : [];
          const firstError = errors[0] || {};
          const errorDetails =
            firstError.error_data && typeof firstError.error_data === "object"
              ? String((firstError.error_data as Record<string, unknown>).details || "")
              : "";
          const errorCode = firstError.code !== undefined ? String(firstError.code).slice(0, 64) : "";
          const errorMessage = String(firstError.message || firstError.title || errorDetails || "").slice(0, 1000);
          const conversation =
            st.conversation && typeof st.conversation === "object"
              ? (st.conversation as Record<string, unknown>)
              : undefined;
          const pricing =
            st.pricing && typeof st.pricing === "object"
              ? (st.pricing as Record<string, unknown>)
              : undefined;

          const dedupKey = `status:${wabaId}:${phoneNumberId}:${metaMessageId}:${status}:${timestamp || stableHashSuffix(st)}`;

          candidates.push({
            dedupKey,
            wabaId,
            phoneNumberId,
            eventType: "message_status",
            buildEventPayload: () => ({
              meta_message_id: metaMessageId,
              status,
              timestamp,
              recipient_id: String(st.recipient_id || ""),
              error_code: errorCode,
              error_message: errorMessage,
              conversation_id: String(conversation?.id || ""),
              pricing_category: String(pricing?.category || ""),
            }),
          });
        }
        continue;
      }

      if (field === "message_template_status_update") {
        const templateId = String(value.message_template_id ?? "").trim();
        const templateName = String(value.message_template_name || "").trim();
        const templateLanguage = String(value.message_template_language || "").trim();
        const event = String(value.event || "").trim().toUpperCase();
        const dedupKey = `tpl:${wabaId}:${templateId || templateName}:${templateLanguage}:${event}:${entry.time || stableHashSuffix(value)}`;

        candidates.push({
          dedupKey,
          wabaId,
          phoneNumberId,
          eventType: "message_template_status_update",
          buildEventPayload: () => ({
            event,
            message_template_id: templateId,
            message_template_name: templateName,
            message_template_language: templateLanguage,
            message_template_category: String(value.message_template_category || ""),
            reason: String(value.reason || "").slice(0, 1000),
          }),
        });
        continue;
      }

      if (field === "phone_number_quality_update") {
        const displayPhone = String(value.display_phone_number || "").trim();
        const event = String(value.event || "").trim().toUpperCase();
        const currentLimit = String(value.current_limit || "").trim();
        const qualityRating = String(value.quality_rating || "").trim();
        const dedupKey = `quality:${wabaId}:${phoneNumberId || displayPhone}:${event}:${currentLimit}:${qualityRating}:${entry.time || stableHashSuffix(value)}`;

        candidates.push({
          dedupKey,
          wabaId,
          phoneNumberId,
          eventType: "phone_number_quality_update",
          buildEventPayload: () => ({
            display_phone_number: displayPhone.slice(0, 40),
            event,
            current_limit: currentLimit.slice(0, 64),
            quality_rating: qualityRating.slice(0, 40),
          }),
        });
        continue;
      }

      if (
        field === "account_update" ||
        field === "account_alerts" ||
        field === "phone_number_name_update"
      ) {
        const eventName = String(value.event || value.decision || "UPDATE").trim().toUpperCase();
        const dedupKey = `${field}:${wabaId}:${eventName}:${entry.time || stableHashSuffix(value)}`;
        candidates.push({
          dedupKey,
          wabaId,
          phoneNumberId,
          eventType: field,
          buildEventPayload: () => ({
            event: eventName,
            decision: String(value.decision || ""),
            verified_name: String(value.verified_name || "").slice(0, 150),
            reason: String(value.reason || value.rejection_reason || "").slice(0, 300),
          }),
        });
      }
    }
  }

  return candidates;
}

async function resolveConnectionForWebhook(options: {
  wabaId: string;
  phoneNumberId: string;
}): Promise<ActiveConnectionMatch | null> {
  const admin = createSupabaseAdminClient();

  if (options.phoneNumberId) {
    const { data: conn } = await admin
      .from("whatsapp_connections")
      .select("id,agency_id,waba_id,phone_number_id,connection_status")
      .eq("phone_number_id", options.phoneNumberId)
      .neq("connection_status", "disconnected")
      .maybeSingle();

    if (!conn) return null;
    if (options.wabaId && conn.waba_id !== options.wabaId) {
      return null;
    }
    return conn as ActiveConnectionMatch;
  }

  if (options.wabaId) {
    const { data: conn } = await admin
      .from("whatsapp_connections")
      .select("id,agency_id,waba_id,phone_number_id,connection_status")
      .eq("waba_id", options.wabaId)
      .neq("connection_status", "disconnected")
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();

    return (conn as ActiveConnectionMatch | null) ?? null;
  }

  return null;
}

function logWebhookIntake(details: Record<string, unknown>) {
  console.info(
    JSON.stringify({
      service: "whatsapp_webhook_intake",
      ts: new Date().toISOString(),
      ...details,
    }),
  );
}

async function enqueueResolvedWebhookCandidate(options: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  connection: ActiveConnectionMatch;
  dedupKey: string;
  eventType: string;
  phoneNumberId: string;
  wabaId: string;
  ephemeralInboundText?: string;
  buildEventPayload: (customPhrases: string[]) => Record<string, unknown>;
  optOutPhraseCache: Map<string, string[]>;
}): Promise<{ status: "enqueued" | "duplicate"; eventId?: string }> {
  const { admin, connection } = options;

  const { data: existingDedup } = await admin
    .from("whatsapp_webhook_events")
    .select("id")
    .eq("dedup_key", options.dedupKey)
    .maybeSingle();

  if (existingDedup?.id) {
    return { status: "duplicate" };
  }

  let customPhrases = options.optOutPhraseCache.get(connection.agency_id);
  if (!customPhrases && options.eventType === "inbound_message") {
    customPhrases = await loadAgencyOptOutPhrases(connection.agency_id);
    options.optOutPhraseCache.set(connection.agency_id, customPhrases);
  }

  const minimizedPayload = options.buildEventPayload(customPhrases || []);

  const { data: insertedEvent, error: insertEventError } = await admin
    .from("whatsapp_webhook_events")
    .insert({
      dedup_key: options.dedupKey,
      agency_id: connection.agency_id,
      connection_id: connection.id,
      phone_number_id: options.phoneNumberId || connection.phone_number_id,
      waba_id: options.wabaId || connection.waba_id,
      event_type: options.eventType,
      event_payload: minimizedPayload,
      processing_status: "pending",
    })
    .select("id")
    .single();

  if (insertEventError || !insertedEvent?.id) {
    if (insertEventError && /duplicate|unique|23505/i.test(insertEventError.message)) {
      return { status: "duplicate" };
    }
    throw new Error(
      `Unable to persist WhatsApp webhook event: ${insertEventError?.message || "unknown error"}`,
    );
  }

  const { error: queueError } = await admin.from("whatsapp_job_queue").insert({
    agency_id: connection.agency_id,
    connection_id: connection.id,
    job_type: "process_webhook_event",
    idempotency_key: `webhook_job:${insertedEvent.id}`,
    payload: {
      webhookEventId: insertedEvent.id,
      eventType: options.eventType,
    },
    status: "queued",
  });

  if (queueError && !/duplicate|unique|23505/i.test(queueError.message)) {
    throw new Error(`Unable to enqueue WhatsApp webhook job: ${queueError.message}`);
  }

  logWebhookIntake({
    status: "enqueued",
    agency_id: connection.agency_id,
    connection_id: connection.id,
    event_type: options.eventType,
    webhook_event_id: insertedEvent.id,
  });

  return { status: "enqueued", eventId: insertedEvent.id };
}

/**
 * Persist deduplicated webhook events and enqueue PostgreSQL durable jobs
 * (`whatsapp_job_queue`), resolving agency ownership strictly from `whatsapp_connections`.
 */
export async function ingestWhatsAppWebhookPayload(
  payload: MetaWebhookPayload,
): Promise<WebhookIngestionResult> {
  const admin = createSupabaseAdminClient();
  const candidates = extractWebhookCandidates(payload);
  const optOutPhraseCache = new Map<string, string[]>();

  let enqueued = 0;
  let duplicates = 0;
  let ignoredUnknown = 0;
  const persistedEventIds: string[] = [];
  const ephemeralInboundTexts: Record<string, string> = {};

  for (const candidate of candidates) {
    const connection = await resolveConnectionForWebhook({
      wabaId: candidate.wabaId,
      phoneNumberId: candidate.phoneNumberId,
    });

    if (!connection) {
      const { data: existingUnknownDedup } = await admin
        .from("whatsapp_webhook_events")
        .select("id")
        .eq("dedup_key", candidate.dedupKey)
        .maybeSingle();

      if (existingUnknownDedup?.id) {
        duplicates += 1;
        continue;
      }

      ignoredUnknown += 1;
      await admin.from("whatsapp_webhook_events").insert({
        dedup_key: candidate.dedupKey,
        agency_id: null,
        connection_id: null,
        phone_number_id: candidate.phoneNumberId,
        waba_id: candidate.wabaId,
        event_type: candidate.eventType,
        event_payload: { quarantined: true, reason: "unknown_or_disconnected_target" },
        processing_status: "ignored",
        error_message: "Unknown or disconnected WhatsApp connection",
        processed_at: new Date().toISOString(),
      });

      logWebhookIntake({
        status: "quarantined_unknown_target",
        event_type: candidate.eventType,
        waba_id: candidate.wabaId,
        phone_number_id: candidate.phoneNumberId,
      });
      continue;
    }

    const res = await enqueueResolvedWebhookCandidate({
      admin,
      connection,
      dedupKey: candidate.dedupKey,
      eventType: candidate.eventType,
      phoneNumberId: candidate.phoneNumberId,
      wabaId: candidate.wabaId,
      ephemeralInboundText: candidate.ephemeralInboundText,
      buildEventPayload: candidate.buildEventPayload,
      optOutPhraseCache,
    });

    if (res.status === "duplicate") {
      duplicates += 1;
      continue;
    }

    enqueued += 1;
    if (res.eventId) {
      persistedEventIds.push(res.eventId);
      if (candidate.ephemeralInboundText) {
        ephemeralInboundTexts[res.eventId] = candidate.ephemeralInboundText;
      }
    }
  }

  return {
    received: candidates.length,
    enqueued,
    duplicates,
    ignoredUnknown,
    persistedEventIds,
    ephemeralInboundTexts,
  };
}

/**
 * Ingest normalized webhook candidates for an already verified BSP provider connection
 * (e.g. Interakt), guaranteeing tenant isolation and replay deduplication.
 */
export async function ingestProviderWebhookCandidates(options: {
  connection: ActiveConnectionMatch;
  candidates: NormalizedProviderWebhookCandidate[];
}): Promise<WebhookIngestionResult> {
  const admin = createSupabaseAdminClient();
  const optOutPhraseCache = new Map<string, string[]>();

  let enqueued = 0;
  let duplicates = 0;
  const persistedEventIds: string[] = [];
  const ephemeralInboundTexts: Record<string, string> = {};

  for (const candidate of options.candidates) {
    const scopedDedupKey = `${options.connection.id}:${candidate.dedupKey}`;
    const res = await enqueueResolvedWebhookCandidate({
      admin,
      connection: options.connection,
      dedupKey: scopedDedupKey,
      eventType: candidate.eventType,
      phoneNumberId: options.connection.phone_number_id,
      wabaId: options.connection.waba_id,
      ephemeralInboundText: candidate.ephemeralInboundText,
      buildEventPayload: candidate.buildEventPayload,
      optOutPhraseCache,
    });

    if (res.status === "duplicate") {
      duplicates += 1;
      continue;
    }

    enqueued += 1;
    if (res.eventId) {
      persistedEventIds.push(res.eventId);
      if (candidate.ephemeralInboundText) {
        ephemeralInboundTexts[res.eventId] = candidate.ephemeralInboundText;
      }
    }
  }

  return {
    received: options.candidates.length,
    enqueued,
    duplicates,
    ignoredUnknown: 0,
    persistedEventIds,
    ephemeralInboundTexts,
  };
}
