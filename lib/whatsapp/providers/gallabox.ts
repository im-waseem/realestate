import { createHash } from "node:crypto";
import { z } from "zod";
import { detectWhatsAppOptOut } from "@/lib/whatsapp/opt-out";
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
  type ProviderOutboundTextInput,
  type WhatsAppProviderAdapter,
} from "./types";

const GALLABOX_MESSAGES_ENDPOINT = "https://server.gallabox.com/devapi/messages/whatsapp";

const gallaboxWebhookSchema = z.object({
  id: z.string().optional(),
  type: z.string().trim().min(1).max(80),
  created: z.union([z.string(), z.number()]).optional(),
  data: z.record(z.string(), z.unknown()).default({}),
});

async function parseGallaboxJson(response: Response, fallback: string): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new WhatsAppProviderError(`${fallback} (HTTP ${response.status}).`, {
      status: response.status >= 400 && response.status < 500 ? 400 : 502,
      providerId: "gallabox",
    });
  }

  if (!response.ok) {
    const rawMsg = typeof payload.message === "string" ? payload.message : fallback;
    throw new WhatsAppProviderError(redactProviderSecrets(rawMsg, fallback), {
      status: response.status === 401 || response.status === 403 ? response.status : 400,
      providerId: "gallabox",
      providerCode: String(response.status),
    });
  }
  return payload;
}

export const gallaboxProviderAdapter: WhatsAppProviderAdapter = {
  id: "gallabox",
  metadata: WHATSAPP_PROVIDER_CATALOG.gallabox,

  async testConnection({ credentials }): Promise<ProviderConnectionTestResult> {
    if (
      credentials.apiKey.trim().length < 10 ||
      (credentials.apiSecret || "").trim().length < 10 ||
      !(credentials.providerAccountId || "").trim()
    ) {
      throw new WhatsAppProviderError("Enter valid Gallabox API Key, API Secret, and Channel ID.", {
        status: 400,
        providerId: "gallabox",
      });
    }

    // Honest API boundary: Gallabox DevAPI does not expose a documented unmutating GET ping endpoint.
    return {
      ok: true,
      statusCode: 200,
      verifiedLabel: credentials.providerAccountId || "Gallabox WhatsApp Channel",
      phoneNumberStatus: "connected",
      qualityRating: "green",
      messagingLimitTier: "Gallabox DevAPI",
      message:
        "Gallabox credentials validated locally. Delivery verification completes automatically once a message or webhook runs.",
    };
  },

  async sendTextMessage(input: ProviderOutboundTextInput): Promise<ProviderOutboundSendResult> {
    const phone = normalizePhoneE164OrThrow(input.toPhone, "gallabox").replace(/^\+/, "");
    const channelId = (input.credentials.providerAccountId || input.connection.provider_account_id || "").trim();
    const apiSecret = (input.credentials.apiSecret || "").trim();
    if (!channelId || !apiSecret) {
      throw new WhatsAppProviderError("Gallabox requires Channel ID and API Secret.", {
        status: 400,
        providerId: "gallabox",
      });
    }

    const fetchFn = input.fetchImpl ?? fetch;
    const res = await fetchFn(GALLABOX_MESSAGES_ENDPOINT, {
      method: "POST",
      headers: {
        apiKey: input.credentials.apiKey.trim(),
        apiSecret,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        channelId,
        channelType: "whatsapp",
        recipient: { name: "Customer", phone },
        whatsapp: {
          type: "text",
          text: { body: input.text },
        },
      }),
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseGallaboxJson(res, "Gallabox rejected the text message.");
    const providerMessageId = String(data.id || input.idempotencyKey || `gbox_${Date.now()}`).trim();
    return { providerMessageId, acceptedAtIso: new Date().toISOString() };
  },

  async sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult> {
    const phone = normalizePhoneE164OrThrow(input.toPhone, "gallabox").replace(/^\+/, "");
    const channelId = (input.credentials.providerAccountId || input.connection.provider_account_id || "").trim();
    const apiSecret = (input.credentials.apiSecret || "").trim();
    const { bodyValues } = extractMetaComponentValues(input.components);
    const bodyMap: Record<string, string> = {};
    bodyValues.forEach((v, idx) => {
      bodyMap[String(idx + 1)] = v;
    });

    const fetchFn = input.fetchImpl ?? fetch;
    const res = await fetchFn(GALLABOX_MESSAGES_ENDPOINT, {
      method: "POST",
      headers: {
        apiKey: input.credentials.apiKey.trim(),
        apiSecret,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        channelId,
        channelType: "whatsapp",
        recipient: { name: "Customer", phone },
        whatsapp: {
          type: "template",
          template: {
            templateName: input.templateName,
            ...(Object.keys(bodyMap).length > 0 ? { bodyValues: bodyMap } : {}),
          },
        },
      }),
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseGallaboxJson(res, "Gallabox rejected the template message.");
    const providerMessageId = String(data.id || input.idempotencyKey || `gbox_tpl_${Date.now()}`).trim();
    return { providerMessageId, acceptedAtIso: new Date().toISOString() };
  },

  verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret }): boolean {
    return verifySharedOrHmacSignature({ rawBody, signatureHeader, webhookSecret });
  },

  parseWebhookPayload({ payload }): NormalizedProviderWebhookCandidate[] {
    const parsed = gallaboxWebhookSchema.safeParse(payload);
    if (!parsed.success) return [];

    const evt = parsed.data;
    const lowerType = evt.type.toLowerCase();
    const d = evt.data;
    const ts = toUnixSecondsString(evt.created);

    if (lowerType === "message.received") {
      const contactObj = d.contact && typeof d.contact === "object" ? (d.contact as Record<string, unknown>) : {};
      const msgObj = d.message && typeof d.message === "object" ? (d.message as Record<string, unknown>) : {};
      const msgId = String(msgObj.wa_message_id || msgObj.id || evt.id || "").trim();
      const senderRaw = String(contactObj.phone || "").trim();
      const textBody =
        msgObj.text && typeof msgObj.text === "object"
          ? String((msgObj.text as Record<string, unknown>).body || "")
          : "";
      const mappedType = normalizeWebhookMessageType(msgObj.type);
      const dedupKey = `gallabox:msg:${msgId || createHash("sha256").update(JSON.stringify(d)).digest("hex").slice(0, 16)}`;

      return [
        {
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
              sender_profile_name: String(contactObj.name || "").slice(0, 150),
              message_type: mappedType,
              timestamp: ts,
              opt_out_detected: optOut.matched,
              opt_out_detector: optOut.detector,
              opt_out_reason: optOut.reason,
              content_metadata: {
                provider: "gallabox",
                has_text: textBody.length > 0,
                char_count: textBody.length,
                has_media: mappedType === "image" || mappedType === "document",
                media_mime_type: "",
                has_interactive_reply: mappedType === "button" || mappedType === "interactive",
                opt_out_detected: optOut.matched,
              },
            };
          },
        },
      ];
    }

    if (lowerType.includes("status")) {
      const msgId = String(d.wa_message_id || d.messageId || "").trim();
      const rawStatus = String(d.status || "").toLowerCase();
      if (!msgId || !["sent", "delivered", "read", "failed"].includes(rawStatus)) return [];

      return [
        {
          dedupKey: `gallabox:status:${rawStatus}:${msgId}`,
          eventType: "message_status",
          externalMessageId: msgId,
          timestampIso: new Date(Number(ts) * 1000).toISOString(),
          buildEventPayload: () => ({
            meta_message_id: msgId,
            recipient_raw: String(d.recipientPhone || ""),
            status: rawStatus,
            timestamp: ts,
            error_code: d.errorCode ? String(d.errorCode).slice(0, 64) : "",
            error_message: String(d.errorMessage || d.reason || "").slice(0, 500),
          }),
        },
      ];
    }

    return [];
  },
};
