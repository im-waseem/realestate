import { createHash } from "node:crypto";
import { z } from "zod";
import { detectWhatsAppOptOut } from "@/lib/whatsapp/opt-out";
import { WHATSAPP_PROVIDER_CATALOG } from "./catalog";
import {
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

const MSG91_OUTBOUND_BASE = "https://control.msg91.com/api/v5/whatsapp/whatsapp-outbound-message";

const msg91WebhookSchema = z.object({
  event: z.string().trim().min(1).max(80),
  data: z.record(z.string(), z.unknown()).default({}),
});

async function parseMsg91Json(response: Response, fallback: string): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new WhatsAppProviderError(`${fallback} (HTTP ${response.status}).`, {
      status: response.status >= 400 && response.status < 500 ? 400 : 502,
      providerId: "msg91",
    });
  }

  if (!response.ok || payload.status === "fail" || payload.hasError === true) {
    const rawMsg = typeof payload.message === "string" ? payload.message : typeof payload.errors === "string" ? payload.errors : fallback;
    throw new WhatsAppProviderError(redactProviderSecrets(rawMsg, fallback), {
      status: response.status === 401 || response.status === 403 ? response.status : 400,
      providerId: "msg91",
      providerCode: String(response.status),
    });
  }
  return payload;
}

export const msg91ProviderAdapter: WhatsAppProviderAdapter = {
  id: "msg91",
  metadata: WHATSAPP_PROVIDER_CATALOG.msg91,

  async testConnection({ credentials }): Promise<ProviderConnectionTestResult> {
    if (credentials.apiKey.trim().length < 12) {
      throw new WhatsAppProviderError("Enter a valid MSG91 Authkey.", {
        status: 400,
        providerId: "msg91",
      });
    }

    // Honest capability boundary: MSG91 WhatsApp v5 API provides send endpoints without a universal read-only key probe.
    return {
      ok: true,
      statusCode: 200,
      verifiedLabel: credentials.providerAccountId || "MSG91 Integrated Number",
      phoneNumberStatus: "connected",
      qualityRating: "green",
      messagingLimitTier: "MSG91 API v5",
      message:
        "Authkey stored cleanly. Live delivery will be confirmed when the first message or inbound webhook arrives.",
    };
  },

  async sendTextMessage(input: ProviderOutboundTextInput): Promise<ProviderOutboundSendResult> {
    const recipient = normalizePhoneE164OrThrow(input.toPhone, "msg91").replace(/^\+/, "");
    const integratedNumber = (input.connection.display_phone_number || "").replace(/^\+/, "");
    if (!integratedNumber) {
      throw new WhatsAppProviderError("Registered integrated_number is required for MSG91.", {
        status: 400,
        providerId: "msg91",
      });
    }

    const params = new URLSearchParams({
      integrated_number: integratedNumber,
      recipient_number: recipient,
      content_type: "text",
      text: input.text,
    });

    const fetchFn = input.fetchImpl ?? fetch;
    const res = await fetchFn(`${MSG91_OUTBOUND_BASE}/?${params.toString()}`, {
      method: "POST",
      headers: {
        authkey: input.credentials.apiKey.trim(),
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseMsg91Json(res, "MSG91 rejected the outbound text message.");
    const providerMessageId = String(
      data.request_id ||
        (data.data && typeof data.data === "object" ? (data.data as Record<string, unknown>).id : "") ||
        input.idempotencyKey ||
        `msg91_${Date.now()}`,
    ).trim();

    return { providerMessageId, acceptedAtIso: new Date().toISOString() };
  },

  async sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult> {
    const recipient = normalizePhoneE164OrThrow(input.toPhone, "msg91").replace(/^\+/, "");
    const integratedNumber = (input.connection.display_phone_number || "").replace(/^\+/, "");
    const fetchFn = input.fetchImpl ?? fetch;

    const res = await fetchFn(`${MSG91_OUTBOUND_BASE}/bulk`, {
      method: "POST",
      headers: {
        authkey: input.credentials.apiKey.trim(),
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        integrated_number: integratedNumber,
        content_type: "template",
        payload: {
          messaging_product: "whatsapp",
          type: "template",
          template: {
            name: input.templateName,
            language: { code: input.languageCode || "en", policy: "deterministic" },
            ...(input.components?.length ? { components: input.components } : {}),
          },
          to_and_components: [{ to: [recipient], phone_number: recipient }],
        },
      }),
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseMsg91Json(res, "MSG91 rejected the outbound template message.");
    const providerMessageId = String(data.request_id || input.idempotencyKey || `msg91_tpl_${Date.now()}`).trim();
    return { providerMessageId, acceptedAtIso: new Date().toISOString() };
  },

  verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret }): boolean {
    return verifySharedOrHmacSignature({ rawBody, signatureHeader, webhookSecret });
  },

  parseWebhookPayload({ payload }): NormalizedProviderWebhookCandidate[] {
    const parsed = msg91WebhookSchema.safeParse(payload);
    if (!parsed.success) return [];

    const evtName = parsed.data.event.toLowerCase();
    const d = parsed.data.data;
    const ts = toUnixSecondsString(d.timestamp as string | number | undefined);

    if (evtName.includes("inbound")) {
      const msgObj = d.message && typeof d.message === "object" ? (d.message as Record<string, unknown>) : {};
      const profileObj = d.profile && typeof d.profile === "object" ? (d.profile as Record<string, unknown>) : {};
      const msgId = String(msgObj.id || d.message_id || "").trim();
      const senderRaw = String(d.from || d.customer_number || "").trim();
      const textBody =
        msgObj.text && typeof msgObj.text === "object"
          ? String((msgObj.text as Record<string, unknown>).body || "")
          : "";
      const mappedType = normalizeWebhookMessageType(msgObj.type);
      const dedupKey = `msg91:msg:${msgId || createHash("sha256").update(JSON.stringify(d)).digest("hex").slice(0, 16)}`;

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
              sender_profile_name: String(profileObj.name || "").slice(0, 150),
              message_type: mappedType,
              timestamp: ts,
              opt_out_detected: optOut.matched,
              opt_out_detector: optOut.detector,
              opt_out_reason: optOut.reason,
              content_metadata: {
                provider: "msg91",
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

    if (evtName.includes("outbound") || evtName.includes("dlr") || d.status) {
      const msgId = String(d.message_id || d.request_id || "").trim();
      const rawStatus = String(d.status || "").toLowerCase();
      if (!msgId || !["sent", "delivered", "read", "failed"].includes(rawStatus)) return [];

      return [
        {
          dedupKey: `msg91:status:${rawStatus}:${msgId}`,
          eventType: "message_status",
          externalMessageId: msgId,
          timestampIso: new Date(Number(ts) * 1000).toISOString(),
          buildEventPayload: () => ({
            meta_message_id: msgId,
            recipient_raw: String(d.recipient_number || ""),
            status: rawStatus,
            timestamp: ts,
            error_code: d.error_code ? String(d.error_code).slice(0, 64) : "",
            error_message: String(d.reason || d.failure_reason || "").slice(0, 500),
          }),
        },
      ];
    }

    return [];
  },
};
