import { createHash } from "node:crypto";
import { z } from "zod";
import { detectWhatsAppOptOut } from "@/lib/whatsapp/opt-out";
import { WHATSAPP_PROVIDER_CATALOG } from "./catalog";
import {
  extractMetaComponentValues,
  normalizePhoneE164OrThrow,
  normalizeTemplateApprovalStatus,
  normalizeTemplateCategory,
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
  type ProviderSyncedTemplate,
  type WhatsAppProviderAdapter,
} from "./types";

const GUPSHUP_BASE = "https://api.gupshup.io/wa";

const gupshupV2Schema = z.object({
  app: z.string().optional(),
  timestamp: z.union([z.string(), z.number()]).optional(),
  version: z.union([z.number(), z.string()]).optional(),
  type: z.string().trim().min(1).max(60),
  payload: z.record(z.string(), z.unknown()).default({}),
});

async function parseGupshupJson(response: Response, fallback: string): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new WhatsAppProviderError(`${fallback} (HTTP ${response.status}).`, {
      status: response.status >= 400 && response.status < 500 ? 400 : 502,
      providerId: "gupshup",
    });
  }

  if (!response.ok || payload.status === "error") {
    const rawMsg = typeof payload.message === "string" ? payload.message : fallback;
    throw new WhatsAppProviderError(redactProviderSecrets(rawMsg, fallback), {
      status: response.status === 401 || response.status === 403 ? response.status : 400,
      providerId: "gupshup",
      providerCode: String(response.status),
    });
  }
  return payload;
}

export const gupshupProviderAdapter: WhatsAppProviderAdapter = {
  id: "gupshup",
  metadata: WHATSAPP_PROVIDER_CATALOG.gupshup,

  async testConnection({ credentials, fetchImpl }): Promise<ProviderConnectionTestResult> {
    const apiKey = credentials.apiKey.trim();
    const appName = (credentials.providerAccountId || "").trim();
    if (apiKey.length < 10 || !appName) {
      throw new WhatsAppProviderError("Enter both your Gupshup API Key and Gupshup App Name.", {
        status: 400,
        providerId: "gupshup",
      });
    }

    const fetchFn = fetchImpl ?? fetch;
    const res = await fetchFn(`${GUPSHUP_BASE}/app/${encodeURIComponent(appName)}/template`, {
      method: "GET",
      headers: {
        apikey: apiKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    if (res.status === 401 || res.status === 403) {
      throw new WhatsAppProviderError("Gupshup rejected your API Key or App Name.", {
        status: res.status,
        providerId: "gupshup",
        providerCode: String(res.status),
      });
    }

    await parseGupshupJson(res, "Unable to verify Gupshup app and API Key.");
    return {
      ok: true,
      statusCode: res.status,
      verifiedLabel: appName,
      phoneNumberStatus: "connected",
      qualityRating: "green",
      messagingLimitTier: "Gupshup WhatsApp API",
      message: `Gupshup App "${appName}" and API Key verified cleanly.`,
    };
  },

  async sendTextMessage(input: ProviderOutboundTextInput): Promise<ProviderOutboundSendResult> {
    const dest = normalizePhoneE164OrThrow(input.toPhone, "gupshup").replace(/^\+/, "");
    const sourceDigits = (input.connection.display_phone_number || "").replace(/^\+/, "");
    const appName = (input.credentials.providerAccountId || input.connection.provider_account_id || "").trim();
    if (!sourceDigits || !appName) {
      throw new WhatsAppProviderError("Gupshup connection requires both source phone number and App Name.", {
        status: 400,
        providerId: "gupshup",
      });
    }

    const bodyParams = new URLSearchParams({
      channel: "whatsapp",
      source: sourceDigits,
      "src.name": appName,
      destination: dest,
      message: JSON.stringify({ type: "text", text: input.text }),
    });

    const fetchFn = input.fetchImpl ?? fetch;
    const res = await fetchFn(`${GUPSHUP_BASE}/api/v1/msg`, {
      method: "POST",
      headers: {
        apikey: input.credentials.apiKey.trim(),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: bodyParams.toString(),
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseGupshupJson(res, "Gupshup rejected the outbound message.");
    const providerMessageId = String(data.messageId || input.idempotencyKey || "").trim();
    if (!providerMessageId) {
      throw new WhatsAppProviderError("Gupshup did not return a messageId.", {
        status: 502,
        providerId: "gupshup",
      });
    }

    return { providerMessageId, acceptedAtIso: new Date().toISOString() };
  },

  async sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult> {
    const dest = normalizePhoneE164OrThrow(input.toPhone, "gupshup").replace(/^\+/, "");
    const sourceDigits = (input.connection.display_phone_number || "").replace(/^\+/, "");
    const appName = (input.credentials.providerAccountId || input.connection.provider_account_id || "").trim();
    const { bodyValues } = extractMetaComponentValues(input.components);

    const bodyParams = new URLSearchParams({
      source: sourceDigits,
      ...(appName ? { "src.name": appName } : {}),
      destination: dest,
      template: JSON.stringify({ id: input.templateName, params: bodyValues }),
    });

    const fetchFn = input.fetchImpl ?? fetch;
    const res = await fetchFn(`${GUPSHUP_BASE}/api/v1/template/msg`, {
      method: "POST",
      headers: {
        apikey: input.credentials.apiKey.trim(),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: bodyParams.toString(),
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseGupshupJson(res, "Gupshup rejected the template message.");
    const providerMessageId = String(data.messageId || input.idempotencyKey || "").trim();
    if (!providerMessageId) {
      throw new WhatsAppProviderError("Gupshup did not return a template messageId.", {
        status: 502,
        providerId: "gupshup",
      });
    }
    return { providerMessageId, acceptedAtIso: new Date().toISOString() };
  },

  async fetchTemplates({ credentials, fetchImpl }): Promise<ProviderSyncedTemplate[]> {
    const appName = (credentials.providerAccountId || "").trim();
    if (!appName) {
      throw new WhatsAppProviderError("Gupshup App Name is required to fetch templates.", {
        status: 400,
        providerId: "gupshup",
      });
    }

    const fetchFn = fetchImpl ?? fetch;
    const res = await fetchFn(`${GUPSHUP_BASE}/app/${encodeURIComponent(appName)}/template`, {
      method: "GET",
      headers: {
        apikey: credentials.apiKey.trim(),
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseGupshupJson(res, "Unable to fetch Gupshup templates.");
    const rows = Array.isArray(data.templates) ? (data.templates as Array<Record<string, unknown>>) : [];
    const results: ProviderSyncedTemplate[] = [];
    for (const row of rows) {
      const name = String(row.elementName || row.id || "").trim();
      if (!name) continue;
      results.push({
        externalTemplateId: String(row.id || name).slice(0, 128),
        templateName: String(row.id || name).slice(0, 512),
        category: normalizeTemplateCategory(row.category),
        language: String(row.languageCode || "en").slice(0, 20),
        approvalStatus: normalizeTemplateApprovalStatus(row.status),
        rejectionReason: String(row.reason || "").slice(0, 1000),
        components: row.data ? [{ type: "BODY", text: String(row.data) }] : [],
      });
    }
    return results;
  },

  verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret }): boolean {
    return verifySharedOrHmacSignature({ rawBody, signatureHeader, webhookSecret });
  },

  parseWebhookPayload({ payload }): NormalizedProviderWebhookCandidate[] {
    const parsed = gupshupV2Schema.safeParse(payload);
    if (!parsed.success) return [];

    const evt = parsed.data;
    const p = evt.payload;
    const ts = toUnixSecondsString(evt.timestamp);

    if (evt.type === "message") {
      const msgId = String(p.id || "").trim();
      const senderObj = p.sender && typeof p.sender === "object" ? (p.sender as Record<string, unknown>) : {};
      const senderRaw = String(p.source || senderObj.phone || "").trim();
      const inner = p.payload && typeof p.payload === "object" ? (p.payload as Record<string, unknown>) : {};
      const textBody = typeof inner.text === "string" ? inner.text : "";
      const mappedType = normalizeWebhookMessageType(p.type);
      const dedupKey = `gupshup:msg:${msgId || createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 16)}`;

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
              sender_profile_name: String(senderObj.name || "").slice(0, 150),
              message_type: mappedType,
              timestamp: ts,
              opt_out_detected: optOut.matched,
              opt_out_detector: optOut.detector,
              opt_out_reason: optOut.reason,
              content_metadata: {
                provider: "gupshup",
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

    if (evt.type === "message-event") {
      const msgId = String(p.gsId || p.id || "").trim();
      const rawStatus = String(p.type || "").toLowerCase();
      const mappedStatus =
        rawStatus === "submitted"
          ? "sent"
          : ["sent", "delivered", "read", "failed"].includes(rawStatus)
            ? rawStatus
            : null;
      if (!msgId || !mappedStatus) return [];
      const errInner = p.payload && typeof p.payload === "object" ? (p.payload as Record<string, unknown>) : {};

      return [
        {
          dedupKey: `gupshup:status:${mappedStatus}:${msgId}`,
          eventType: "message_status",
          externalMessageId: msgId,
          timestampIso: new Date(Number(ts) * 1000).toISOString(),
          buildEventPayload: () => ({
            meta_message_id: msgId,
            recipient_raw: String(p.destination || ""),
            status: mappedStatus,
            timestamp: ts,
            error_code: errInner.code ? String(errInner.code).slice(0, 64) : "",
            error_message: String(errInner.reason || "").slice(0, 500),
          }),
        },
      ];
    }

    return [];
  },
};
