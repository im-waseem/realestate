import { createHash } from "node:crypto";
import { detectWhatsAppOptOut } from "@/lib/whatsapp/opt-out";
import { metaWebhookPayloadSchema } from "@/lib/whatsapp/webhooks";
import { WHATSAPP_PROVIDER_CATALOG } from "./catalog";
import {
  extractMetaComponentValues,
  normalizePhoneE164OrThrow,
  normalizeWebhookMessageType,
  PROVIDER_HTTP_TIMEOUT_MS,
  redactProviderSecrets,
  toUnixSecondsString,
  verifySharedOrHmacSignature,
} from "./helpers";
import {
  WhatsAppProviderError,
  type NormalizedProviderWebhookCandidate,
  type ProviderConnectionTestResult,
  type ProviderOutboundSendResult,
  type ProviderOutboundTemplateInput,
  type WhatsAppProviderAdapter,
} from "./types";

const AISENSY_CAMPAIGN_ENDPOINT = "https://backend.aisensy.com/campaign/t1/api/v2";

export const aisensyProviderAdapter: WhatsAppProviderAdapter = {
  id: "aisensy",
  metadata: WHATSAPP_PROVIDER_CATALOG.aisensy,

  async testConnection({ credentials }): Promise<ProviderConnectionTestResult> {
    const apiKey = credentials.apiKey.trim();
    if (apiKey.length < 16) {
      throw new WhatsAppProviderError("Enter a valid AiSensy Project API Key.", {
        status: 400,
        providerId: "aisensy",
      });
    }

    // Honest API boundary: AiSensy public API does not expose a non-mutating read-only ping endpoint.
    return {
      ok: true,
      statusCode: 200,
      verifiedLabel: credentials.providerAccountId || "AiSensy API Campaign Project",
      phoneNumberStatus: "connected",
      qualityRating: "green",
      messagingLimitTier: "AiSensy API Campaign v2",
      message:
        "API key format stored safely. Note: AiSensy does not offer a read-only ping API, so live delivery is confirmed when sending your first API Campaign template.",
    };
  },

  async sendTextMessage(): Promise<ProviderOutboundSendResult> {
    throw new WhatsAppProviderError(
      "AiSensy Public API triggers pre-approved API Campaigns only and does not support arbitrary free-form session text replies.",
      { status: 400, providerId: "aisensy" },
    );
  },

  async sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult> {
    const destination = normalizePhoneE164OrThrow(input.toPhone, "aisensy");
    const { bodyValues } = extractMetaComponentValues(input.components);
    const fetchFn = input.fetchImpl ?? fetch;

    const res = await fetchFn(AISENSY_CAMPAIGN_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        apiKey: input.credentials.apiKey.trim(),
        campaignName: input.templateName,
        destination,
        userName: "Customer",
        source: "NammaBhoomi",
        templateParams: bodyValues,
      }),
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    let payload: Record<string, unknown> = {};
    try {
      payload = (await res.json()) as Record<string, unknown>;
    } catch {
      throw new WhatsAppProviderError(`AiSensy API rejected request (HTTP ${res.status}).`, {
        status: res.status >= 400 && res.status < 500 ? 400 : 502,
        providerId: "aisensy",
      });
    }

    if (!res.ok || payload.errorCode) {
      const msg = String(payload.errorMessage || payload.message || "AiSensy campaign trigger failed.");
      throw new WhatsAppProviderError(redactProviderSecrets(msg, "AiSensy API rejected the campaign."), {
        status: res.status === 401 || res.status === 403 ? res.status : 400,
        providerId: "aisensy",
        providerCode: String(payload.errorCode || res.status),
      });
    }

    const providerMessageId = String(
      payload.submitted_message_id ||
        payload.aisTraceId ||
        input.idempotencyKey ||
        `aisensy_${Date.now()}`,
    ).trim();

    return {
      providerMessageId,
      acceptedAtIso: new Date().toISOString(),
    };
  },

  verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret }): boolean {
    return verifySharedOrHmacSignature({ rawBody, signatureHeader, webhookSecret });
  },

  parseWebhookPayload({ payload }): NormalizedProviderWebhookCandidate[] {
    const parsed = metaWebhookPayloadSchema.safeParse(payload);
    if (!parsed.success) return [];

    const candidates: NormalizedProviderWebhookCandidate[] = [];
    for (const entry of parsed.data.entry) {
      for (const change of entry.changes) {
        if (change.field !== "messages") continue;
        const val = change.value || {};
        const contacts = Array.isArray(val.contacts) ? (val.contacts as Array<Record<string, unknown>>) : [];
        const contactName =
          String(
            ((contacts[0]?.profile as Record<string, unknown> | undefined)?.name) || "",
          ).slice(0, 150);

        const messages = Array.isArray(val.messages) ? (val.messages as Array<Record<string, unknown>>) : [];
        for (const msg of messages) {
          const msgId = String(msg.id || "").trim();
          const senderRaw = String(msg.from || "").trim();
          const textBody =
            msg.text && typeof msg.text === "object"
              ? String((msg.text as Record<string, unknown>).body || "")
              : "";
          const msgType = normalizeWebhookMessageType(msg.type);
          const ts = toUnixSecondsString(msg.timestamp as string | number | undefined);
          const dedupKey = `aisensy:msg:${msgId || createHash("sha256").update(JSON.stringify(msg)).digest("hex").slice(0, 16)}`;

          candidates.push({
            dedupKey,
            eventType: "inbound_message",
            externalMessageId: msgId || dedupKey,
            timestampIso: new Date(Number(ts) * 1000).toISOString(),
            ephemeralInboundText: textBody.trim() || undefined,
            buildEventPayload: (customPhrases) => {
              const optOut = detectWhatsAppOptOut({ textBody, customPhrases });
              return {
                meta_message_id: msgId || dedupKey,
                sender_raw: senderRaw,
                sender_profile_name: contactName,
                message_type: msgType,
                timestamp: ts,
                opt_out_detected: optOut.matched,
                opt_out_detector: optOut.detector,
                opt_out_reason: optOut.reason,
                content_metadata: {
                  provider: "aisensy",
                  has_text: textBody.length > 0,
                  char_count: textBody.length,
                  has_media: msgType === "image" || msgType === "document",
                  media_mime_type: "",
                  has_interactive_reply: msgType === "button" || msgType === "interactive",
                  opt_out_detected: optOut.matched,
                },
              };
            },
          });
        }

        const statuses = Array.isArray(val.statuses) ? (val.statuses as Array<Record<string, unknown>>) : [];
        for (const st of statuses) {
          const msgId = String(st.id || "").trim();
          const rawStatus = String(st.status || "").toLowerCase();
          if (!msgId || !["sent", "delivered", "read", "failed"].includes(rawStatus)) continue;
          const ts = toUnixSecondsString(st.timestamp as string | number | undefined);
          const firstErr = Array.isArray(st.errors) && st.errors[0] && typeof st.errors[0] === "object"
            ? (st.errors[0] as Record<string, unknown>)
            : undefined;

          candidates.push({
            dedupKey: `aisensy:status:${rawStatus}:${msgId}`,
            eventType: "message_status",
            externalMessageId: msgId,
            timestampIso: new Date(Number(ts) * 1000).toISOString(),
            buildEventPayload: () => ({
              meta_message_id: msgId,
              recipient_raw: String(st.recipient_id || ""),
              status: rawStatus,
              timestamp: ts,
              error_code: firstErr?.code ? String(firstErr.code).slice(0, 64) : "",
              error_message: String(firstErr?.details || firstErr?.title || "").slice(0, 500),
            }),
          });
        }
      }
    }

    return candidates;
  },
};
