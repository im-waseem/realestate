import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { detectWhatsAppOptOut, normalizeMetaSenderPhone } from "@/lib/whatsapp/opt-out";
import { WHATSAPP_PROVIDER_CATALOG } from "./catalog";
import {
  WhatsAppProviderError,
  type NormalizedProviderWebhookCandidate,
  type ProviderConnectionTestResult,
  type ProviderOutboundSendResult,
  type ProviderOutboundTemplateInput,
  type ProviderOutboundTextInput,
  type WhatsAppProviderAdapter,
} from "./types";

const INTERAKT_API_BASE = "https://api.interakt.ai/v1/public";
const INTERAKT_TIMEOUT_MS = 10_000;

const interaktWebhookSchema = z.object({
  version: z.string().optional(),
  timestamp: z.union([z.string(), z.number()]).optional(),
  type: z.string().trim().min(1).max(80),
  data: z
    .object({
      customer: z
        .object({
          id: z.string().optional(),
          channel_phone_number: z.string().optional(),
          phone_number: z.string().optional(),
          country_code: z.string().optional(),
          traits: z.record(z.string(), z.unknown()).optional(),
        })
        .optional(),
      message: z
        .object({
          id: z.string().optional(),
          chat_message_type: z.string().optional(),
          message_status: z.string().optional(),
          message_content_type: z.string().optional(),
          message: z.unknown().optional(),
          media_url: z.string().nullable().optional(),
          received_at_utc: z.string().nullable().optional(),
          delivered_at_utc: z.string().nullable().optional(),
          seen_at_utc: z.string().nullable().optional(),
          channel_failure_reason: z.string().nullable().optional(),
          channel_error_code: z.union([z.string(), z.number()]).nullable().optional(),
          meta_data: z.record(z.string(), z.unknown()).optional(),
        })
        .optional(),
    })
    .optional(),
});

export function sanitizeInteraktErrorMessage(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  return raw
    .replace(/Basic\s+[A-Za-z0-9+/=_-]{8,}/gi, "Basic [redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, "Bearer [redacted]")
    .slice(0, 260);
}

function normalizePhoneForInterakt(phone: string): string {
  const normalized = normalizeMetaSenderPhone(phone);
  if (!normalized) {
    throw new WhatsAppProviderError("Recipient phone number must be a valid E.164 number (e.g. +919876543210).", {
      status: 400,
      providerId: "interakt",
    });
  }
  return normalized;
}

function isoToUnixSecondsString(isoOrRaw: string | number | null | undefined): string {
  if (typeof isoOrRaw === "number" && Number.isFinite(isoOrRaw) && isoOrRaw > 1_000_000_000) {
    return String(Math.floor(isoOrRaw));
  }
  if (typeof isoOrRaw === "string" && isoOrRaw.trim()) {
    const trimmed = isoOrRaw.trim();
    const parsedNum = Number(trimmed);
    if (Number.isFinite(parsedNum) && parsedNum > 1_000_000_000) {
      return String(Math.floor(parsedNum));
    }
    const ms = Date.parse(trimmed.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(trimmed) ? trimmed : `${trimmed}Z`);
    if (Number.isFinite(ms)) {
      return String(Math.floor(ms / 1000));
    }
  }
  return String(Math.floor(Date.now() / 1000));
}

function extractTemplateVariables(components?: Record<string, unknown>[]): {
  headerValues: string[];
  bodyValues: string[];
  buttonValues?: Record<string, string[]>;
} {
  const headerValues: string[] = [];
  const bodyValues: string[] = [];
  const buttonValues: Record<string, string[]> = {};

  for (const comp of components || []) {
    const compType = String(comp.type || "").toLowerCase();
    const params = Array.isArray(comp.parameters) ? (comp.parameters as Array<Record<string, unknown>>) : [];
    const textVals = params
      .map((p) => (typeof p.text === "string" ? p.text : p.payload ? String(p.payload) : ""))
      .filter(Boolean);

    if (compType === "header") {
      headerValues.push(...textVals);
    } else if (compType === "body") {
      bodyValues.push(...textVals);
    } else if (compType === "button" && textVals.length > 0) {
      const idx = String(comp.index ?? "0");
      buttonValues[idx] = textVals;
    }
  }

  return {
    headerValues,
    bodyValues,
    buttonValues: Object.keys(buttonValues).length > 0 ? buttonValues : undefined,
  };
}

function mapInteraktMessageType(contentType: string | undefined): string {
  const lower = (contentType || "").trim().toLowerCase();
  if (lower === "text" || lower === "template" || lower === "image" || lower === "document" || lower === "button" || lower === "interactive") {
    return lower;
  }
  if (lower.includes("interactive") || lower.includes("list") || lower.includes("reply")) return "interactive";
  if (lower.includes("button")) return "button";
  if (lower.includes("image") || lower.includes("photo")) return "image";
  if (lower.includes("doc") || lower.includes("pdf")) return "document";
  return "unknown";
}

async function parseInteraktJson(response: Response, fallbackError: string): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new WhatsAppProviderError(`${fallbackError} (HTTP ${response.status}).`, {
      status: response.status >= 400 && response.status < 500 ? 400 : 502,
      providerId: "interakt",
    });
  }

  if (!response.ok || payload.result === false) {
    const msg =
      typeof payload.message === "string"
        ? payload.message
        : typeof payload.detail === "string"
          ? payload.detail
          : fallbackError;
    const status =
      response.status === 401
        ? 401
        : response.status === 403
          ? 403
          : response.status === 429
            ? 429
            : response.status >= 400 && response.status < 500
              ? 400
              : 502;
    throw new WhatsAppProviderError(sanitizeInteraktErrorMessage(msg, fallbackError), {
      status,
      providerId: "interakt",
      providerCode: String(response.status),
    });
  }

  return payload;
}

export const interaktProviderAdapter: WhatsAppProviderAdapter = {
  id: "interakt",
  metadata: WHATSAPP_PROVIDER_CATALOG.interakt,

  async testConnection({ credentials, fetchImpl }): Promise<ProviderConnectionTestResult> {
    const apiKey = credentials.apiKey.trim();
    if (apiKey.length < 10) {
      throw new WhatsAppProviderError("Enter a valid Interakt Secret API Key.", {
        status: 400,
        providerId: "interakt",
      });
    }

    const fetchFn = fetchImpl ?? fetch;
    let res: Response;
    try {
      res = await fetchFn(`${INTERAKT_API_BASE}/apis/users/?offset=0&limit=1`, {
        method: "GET",
        headers: {
          Authorization: `Basic ${apiKey}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(INTERAKT_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (err) {
      throw new WhatsAppProviderError(
        err instanceof Error && err.name === "TimeoutError"
          ? "Interakt API verification timed out. Please retry."
          : "Unable to reach Interakt API (api.interakt.ai). Check connectivity and try again.",
        { status: 502, providerId: "interakt" },
      );
    }

    if (res.status === 401) {
      throw new WhatsAppProviderError(
        "Invalid Interakt Secret API Key. Copy the Secret Key from Interakt Settings -> Developer Settings.",
        { status: 401, providerId: "interakt", providerCode: "401" },
      );
    }
    if (res.status === 403) {
      throw new WhatsAppProviderError(
        "Interakt rejected the API key (HTTP 403). Confirm your Interakt plan includes Public API access (Growth, Advanced, or Enterprise).",
        { status: 403, providerId: "interakt", providerCode: "403" },
      );
    }

    await parseInteraktJson(res, "Unable to verify Interakt API credentials.");
    return {
      ok: true,
      statusCode: res.status,
      verifiedLabel: credentials.providerAccountId || "Interakt Business Account",
      phoneNumberStatus: "connected",
      qualityRating: "green",
      messagingLimitTier: "Interakt Public API",
      message: "Interakt API credentials verified successfully.",
    };
  },

  async sendTextMessage(input: ProviderOutboundTextInput): Promise<ProviderOutboundSendResult> {
    const fetchFn = input.fetchImpl ?? fetch;
    const fullPhoneNumber = normalizePhoneForInterakt(input.toPhone);
    const res = await fetchFn(`${INTERAKT_API_BASE}/message/`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${input.credentials.apiKey.trim()}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        fullPhoneNumber,
        callbackData: (input.idempotencyKey || "").slice(0, 200),
        type: "Text",
        data: {
          message: input.text,
        },
      }),
      signal: AbortSignal.timeout(INTERAKT_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseInteraktJson(res, "Interakt rejected the outbound text message.");
    const providerMessageId = String(data.id || "").trim();
    if (!providerMessageId) {
      throw new WhatsAppProviderError("Interakt did not return a message ID.", {
        status: 502,
        providerId: "interakt",
      });
    }

    return {
      providerMessageId,
      acceptedAtIso: new Date().toISOString(),
    };
  },

  async sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult> {
    const fetchFn = input.fetchImpl ?? fetch;
    const fullPhoneNumber = normalizePhoneForInterakt(input.toPhone);
    const { headerValues, bodyValues, buttonValues } = extractTemplateVariables(input.components);

    const templateBody: Record<string, unknown> = {
      name: input.templateName,
      languageCode: input.languageCode || "en",
    };
    if (headerValues.length > 0) templateBody.headerValues = headerValues;
    if (bodyValues.length > 0) templateBody.bodyValues = bodyValues;
    if (buttonValues) templateBody.buttonValues = buttonValues;

    const res = await fetchFn(`${INTERAKT_API_BASE}/message/`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${input.credentials.apiKey.trim()}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        fullPhoneNumber,
        callbackData: (input.idempotencyKey || "").slice(0, 200),
        type: "Template",
        template: templateBody,
      }),
      signal: AbortSignal.timeout(INTERAKT_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseInteraktJson(res, "Interakt rejected the outbound template message.");
    const providerMessageId = String(data.id || "").trim();
    if (!providerMessageId) {
      throw new WhatsAppProviderError("Interakt did not return a template message ID.", {
        status: 502,
        providerId: "interakt",
      });
    }

    return {
      providerMessageId,
      acceptedAtIso: new Date().toISOString(),
    };
  },

  verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret }): boolean {
    const header = signatureHeader?.trim() || "";
    const secret = webhookSecret.trim();
    if (!header || !secret) return false;

    const match = /^sha256=([0-9a-fA-F]{64})$/.exec(header);
    if (!match?.[1]) return false;

    const receivedDigest = Buffer.from(match[1], "hex");
    const expectedDigest = createHmac("sha256", secret).update(rawBody).digest();
    if (receivedDigest.length !== expectedDigest.length) return false;
    return timingSafeEqual(receivedDigest, expectedDigest);
  },

  parseWebhookPayload({ payload }): NormalizedProviderWebhookCandidate[] {
    const parsed = interaktWebhookSchema.safeParse(payload);
    if (!parsed.success) {
      return [];
    }

    const evt = parsed.data;
    const eventType = evt.type.toLowerCase();
    const customer = evt.data?.customer;
    const msg = evt.data?.message;
    const msgId = String(msg?.id || "").trim();

    if (eventType === "message_received" && msg) {
      const senderRaw = String(
        customer?.channel_phone_number ||
          `${customer?.country_code || ""}${customer?.phone_number || ""}` ||
          "",
      ).trim();
      const traits = customer?.traits || {};
      const profileName = String(traits.name || "").trim().slice(0, 150);
      const textBody = typeof msg.message === "string" ? msg.message : "";
      const mappedType = mapInteraktMessageType(msg.message_content_type);
      const timestamp = isoToUnixSecondsString(msg.received_at_utc || evt.timestamp);
      const hashSuffix = createHash("sha256")
        .update(JSON.stringify({ type: eventType, msgId, senderRaw, timestamp }))
        .digest("hex")
        .slice(0, 16);
      const dedupKey = `interakt:msg:${msgId || hashSuffix}`;

      return [
        {
          dedupKey,
          eventType: "inbound_message",
          externalMessageId: msgId,
          timestampIso: msg.received_at_utc || new Date().toISOString(),
          ephemeralInboundText: textBody.trim() || undefined,
          buildEventPayload: (customPhrases) => {
            const explicitTraitOptOut = traits.whatsapp_opted_in === false;
            const textOptOut = detectWhatsAppOptOut({ textBody, customPhrases });
            const optOutMatched = explicitTraitOptOut || textOptOut.matched;

            return {
              meta_message_id: msgId || dedupKey,
              sender_raw: senderRaw,
              sender_profile_name: profileName,
              message_type: mappedType,
              timestamp,
              opt_out_detected: optOutMatched,
              opt_out_detector: explicitTraitOptOut ? "provider_trait" : textOptOut.detector,
              opt_out_reason: explicitTraitOptOut ? "whatsapp_opted_in_false" : textOptOut.reason,
              content_metadata: {
                provider: "interakt",
                has_text: textBody.length > 0,
                char_count: textBody.length,
                has_media: Boolean(msg.media_url),
                media_mime_type: msg.media_url ? mappedType : "",
                has_interactive_reply: mappedType === "button" || mappedType === "interactive",
                opt_out_detected: optOutMatched,
              },
            };
          },
        },
      ];
    }

    const statusMap: Record<string, "sent" | "delivered" | "read" | "failed"> = {
      message_api_sent: "sent",
      message_campaign_sent: "sent",
      message_api_delivered: "delivered",
      message_campaign_delivered: "delivered",
      message_api_read: "read",
      message_campaign_read: "read",
      message_api_failed: "failed",
      message_campaign_failed: "failed",
    };

    const mappedStatus = statusMap[eventType];
    if (mappedStatus && msg) {
      const tsSource =
        mappedStatus === "read"
          ? msg.seen_at_utc || evt.timestamp
          : mappedStatus === "delivered"
            ? msg.delivered_at_utc || evt.timestamp
            : evt.timestamp;
      const timestamp = isoToUnixSecondsString(tsSource);
      const dedupKey = `interakt:status:${mappedStatus}:${msgId || createHash("sha256").update(JSON.stringify(evt)).digest("hex").slice(0, 12)}`;

      return [
        {
          dedupKey,
          eventType: "message_status",
          externalMessageId: msgId,
          timestampIso: new Date(Number(timestamp) * 1000).toISOString(),
          buildEventPayload: () => ({
            meta_message_id: msgId,
            recipient_raw: String(customer?.channel_phone_number || "").trim(),
            status: mappedStatus,
            timestamp,
            error_code:
              msg.channel_error_code !== null && msg.channel_error_code !== undefined
                ? String(msg.channel_error_code).slice(0, 64)
                : "",
            error_message: String(msg.channel_failure_reason || "").slice(0, 500),
          }),
        },
      ];
    }

    return [];
  },
};
