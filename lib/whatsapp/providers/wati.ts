import { createHash } from "node:crypto";
import { z } from "zod";
import { detectWhatsAppOptOut } from "@/lib/whatsapp/opt-out";
import { WHATSAPP_PROVIDER_CATALOG } from "./catalog";
import {
  assertSafeProviderHttpsUrl,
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

const watiWebhookSchema = z.object({
  eventType: z.string().trim().min(1).max(80),
  id: z.string().optional(),
  localMessageId: z.string().nullable().optional(),
  whatsappMessageId: z.string().nullable().optional(),
  waId: z.string().optional(),
  senderName: z.string().optional(),
  senderPhone: z.string().optional(),
  text: z.string().nullable().optional(),
  type: z.string().optional(),
  data: z.unknown().optional(),
  timestamp: z.union([z.string(), z.number()]).optional(),
  statusString: z.string().optional(),
  failedCode: z.union([z.string(), z.number()]).nullable().optional(),
  failedDetail: z.string().nullable().optional(),
  owner: z.boolean().optional(),
});

async function parseWatiJson(response: Response, fallback: string): Promise<Record<string, unknown>> {
  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new WhatsAppProviderError(`${fallback} (HTTP ${response.status}).`, {
      status: response.status >= 400 && response.status < 500 ? 400 : 502,
      providerId: "wati",
    });
  }

  if (!response.ok || payload.result === false) {
    const rawMsg =
      typeof payload.info === "string"
        ? payload.info
        : typeof payload.message === "string"
          ? payload.message
          : fallback;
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
    throw new WhatsAppProviderError(redactProviderSecrets(rawMsg, fallback), {
      status,
      providerId: "wati",
      providerCode: String(response.status),
    });
  }

  return payload;
}

export const watiProviderAdapter: WhatsAppProviderAdapter = {
  id: "wati",
  metadata: WHATSAPP_PROVIDER_CATALOG.wati,

  async testConnection({ credentials, fetchImpl }): Promise<ProviderConnectionTestResult> {
    const baseUrl = assertSafeProviderHttpsUrl(credentials.apiBaseUrl || "", "wati");
    const token = credentials.apiKey.trim();
    if (token.length < 10) {
      throw new WhatsAppProviderError("Enter a valid WATI Bearer API token.", {
        status: 400,
        providerId: "wati",
      });
    }

    const fetchFn = fetchImpl ?? fetch;
    let res: Response;
    try {
      res = await fetchFn(`${baseUrl}/api/v1/getMessageTemplates?pageSize=1&pageNumber=1`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (err) {
      throw new WhatsAppProviderError(
        err instanceof Error && err.name === "TimeoutError"
          ? "WATI API verification timed out."
          : "Unable to reach your WATI API endpoint URL.",
        { status: 502, providerId: "wati" },
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw new WhatsAppProviderError(
        "WATI rejected your Bearer token. Copy a token with API permissions from WATI Developers -> API keys.",
        { status: res.status, providerId: "wati", providerCode: String(res.status) },
      );
    }

    await parseWatiJson(res, "Unable to verify WATI workspace credentials.");
    return {
      ok: true,
      statusCode: res.status,
      verifiedLabel: credentials.providerAccountId || "WATI Workspace",
      phoneNumberStatus: "connected",
      qualityRating: "green",
      messagingLimitTier: "WATI API",
      message: "WATI API endpoint and Bearer token verified cleanly.",
    };
  },

  async sendTextMessage(input: ProviderOutboundTextInput): Promise<ProviderOutboundSendResult> {
    const baseUrl = assertSafeProviderHttpsUrl(input.credentials.apiBaseUrl || "", "wati");
    const e164 = normalizePhoneE164OrThrow(input.toPhone, "wati");
    const waDigits = e164.replace(/^\+/, "");
    const fetchFn = input.fetchImpl ?? fetch;

    const url = `${baseUrl}/api/v1/sendSessionMessage/${encodeURIComponent(waDigits)}?messageText=${encodeURIComponent(input.text)}`;
    const res = await fetchFn(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.credentials.apiKey.trim()}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseWatiJson(res, "WATI rejected the session message.");
    const msgObj = (data.message && typeof data.message === "object" ? data.message : {}) as Record<string, unknown>;
    const providerMessageId =
      String(msgObj.whatsappMessageId || msgObj.id || data.id || input.idempotencyKey || `wati_${Date.now()}`).trim();

    return {
      providerMessageId,
      acceptedAtIso: new Date().toISOString(),
    };
  },

  async sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult> {
    const baseUrl = assertSafeProviderHttpsUrl(input.credentials.apiBaseUrl || "", "wati");
    const e164 = normalizePhoneE164OrThrow(input.toPhone, "wati");
    const waDigits = e164.replace(/^\+/, "");
    const { bodyValues } = extractMetaComponentValues(input.components);
    const parameters = bodyValues.map((value, idx) => ({
      name: String(idx + 1),
      value,
    }));

    const fetchFn = input.fetchImpl ?? fetch;
    const res = await fetchFn(
      `${baseUrl}/api/v2/sendTemplateMessage?whatsappNumber=${encodeURIComponent(waDigits)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.credentials.apiKey.trim()}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          template_name: input.templateName,
          broadcast_name: (input.idempotencyKey || "nammabhoomi").slice(0, 80),
          whatsappNumber: waDigits,
          parameters,
        }),
        signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
        cache: "no-store",
      },
    );

    const data = await parseWatiJson(res, "WATI rejected the template message.");
    const receivers = Array.isArray(data.receivers) ? (data.receivers as Array<Record<string, unknown>>) : [];
    const firstId = receivers[0]?.localMessageId || receivers[0]?.whatsappMessageId;
    const providerMessageId = String(firstId || data.id || input.idempotencyKey || `wati_tpl_${Date.now()}`).trim();

    return {
      providerMessageId,
      acceptedAtIso: new Date().toISOString(),
    };
  },

  async fetchTemplates({ credentials, fetchImpl }): Promise<ProviderSyncedTemplate[]> {
    const baseUrl = assertSafeProviderHttpsUrl(credentials.apiBaseUrl || "", "wati");
    const fetchFn = fetchImpl ?? fetch;
    const res = await fetchFn(`${baseUrl}/api/v1/getMessageTemplates?pageSize=100&pageNumber=1`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${credentials.apiKey.trim()}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(PROVIDER_HTTP_TIMEOUT_MS),
      cache: "no-store",
    });

    const data = await parseWatiJson(res, "Unable to fetch templates from WATI.");
    const rawList = Array.isArray(data.messageTemplates)
      ? (data.messageTemplates as Array<Record<string, unknown>>)
      : [];

    const templates: ProviderSyncedTemplate[] = [];
    for (const row of rawList) {
      const name = String(row.elementName || row.name || "").trim();
      if (!name) continue;
      const langObj = row.language && typeof row.language === "object" ? (row.language as Record<string, unknown>) : null;
      const language = String(langObj?.value || row.language || "en").trim().slice(0, 20);
      const bodyText = String(row.body || row.bodyOriginal || "").trim();
      templates.push({
        externalTemplateId: String(row.id || name).slice(0, 128),
        templateName: name.slice(0, 512),
        category: normalizeTemplateCategory(row.category),
        language: language || "en",
        approvalStatus: normalizeTemplateApprovalStatus(row.status),
        rejectionReason: String(row.rejectedReason || "").slice(0, 1000),
        components: bodyText ? [{ type: "BODY", text: bodyText }] : [],
      });
    }
    return templates;
  },

  verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret }): boolean {
    return verifySharedOrHmacSignature({ rawBody, signatureHeader, webhookSecret });
  },

  parseWebhookPayload({ payload }): NormalizedProviderWebhookCandidate[] {
    const parsed = watiWebhookSchema.safeParse(payload);
    if (!parsed.success) return [];
    const evt = parsed.data;
    const lowerEvent = evt.eventType.toLowerCase();
    const msgId = String(evt.whatsappMessageId || evt.localMessageId || evt.id || "").trim();
    const timestamp = toUnixSecondsString(evt.timestamp);

    if (lowerEvent === "message" && evt.owner !== true) {
      const senderRaw = String(evt.waId || evt.senderPhone || "").trim();
      const textBody = typeof evt.text === "string" ? evt.text : "";
      const mappedType = normalizeWebhookMessageType(evt.type || "text");
      const hashSuffix = createHash("sha256")
        .update(JSON.stringify({ msgId, senderRaw, timestamp }))
        .digest("hex")
        .slice(0, 16);
      const dedupKey = `wati:msg:${msgId || hashSuffix}`;

      return [
        {
          dedupKey,
          eventType: "inbound_message",
          externalMessageId: msgId || dedupKey,
          timestampIso: new Date(Number(timestamp) * 1000).toISOString(),
          ephemeralInboundText: textBody.trim() || undefined,
          buildEventPayload: (customPhrases) => {
            const optOut = detectWhatsAppOptOut({ textBody, customPhrases });
            return {
              meta_message_id: msgId || dedupKey,
              sender_raw: senderRaw,
              sender_profile_name: String(evt.senderName || "").slice(0, 150),
              message_type: mappedType,
              timestamp,
              opt_out_detected: optOut.matched,
              opt_out_detector: optOut.detector,
              opt_out_reason: optOut.reason,
              content_metadata: {
                provider: "wati",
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

    let mappedStatus: "sent" | "delivered" | "read" | "failed" | null = null;
    if (lowerEvent.includes("failed")) mappedStatus = "failed";
    else if (lowerEvent.includes("read")) mappedStatus = "read";
    else if (lowerEvent.includes("delivered") || lowerEvent.includes("delidered")) mappedStatus = "delivered";
    else if (lowerEvent.includes("sent")) mappedStatus = "sent";

    if (mappedStatus && msgId) {
      return [
        {
          dedupKey: `wati:status:${mappedStatus}:${msgId}`,
          eventType: "message_status",
          externalMessageId: msgId,
          timestampIso: new Date(Number(timestamp) * 1000).toISOString(),
          buildEventPayload: () => ({
            meta_message_id: msgId,
            recipient_raw: String(evt.waId || "").trim(),
            status: mappedStatus,
            timestamp,
            error_code: evt.failedCode !== undefined && evt.failedCode !== null ? String(evt.failedCode).slice(0, 64) : "",
            error_message: String(evt.failedDetail || "").slice(0, 500),
          }),
        },
      ];
    }

    return [];
  },
};
