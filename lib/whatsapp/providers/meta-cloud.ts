import { getWhatsAppServerConfig } from "@/lib/whatsapp/config";
import {
  fetchConnectionHealth,
  fetchWabaTemplates,
  MetaGraphApiError,
  sendWhatsAppTemplateMessage,
  sendWhatsAppTextMessage,
} from "@/lib/whatsapp/meta-client";
import { verifyMetaWebhookSignature } from "@/lib/whatsapp/webhooks";
import { WHATSAPP_PROVIDER_CATALOG } from "./catalog";
import {
  WhatsAppProviderError,
  type ProviderConnectionTestResult,
  type ProviderOutboundSendResult,
  type ProviderOutboundTemplateInput,
  type ProviderOutboundTextInput,
  type ProviderSyncedTemplate,
  type WhatsAppProviderAdapter,
} from "./types";

function mapMetaError(err: unknown, fallback: string): WhatsAppProviderError {
  if (err instanceof WhatsAppProviderError) return err;
  if (err instanceof MetaGraphApiError) {
    return new WhatsAppProviderError(err.message, {
      status: err.status,
      providerId: "meta_cloud",
      providerCode: err.metaCode !== undefined ? String(err.metaCode) : undefined,
    });
  }
  return new WhatsAppProviderError(
    err instanceof Error ? err.message : fallback,
    { status: 502, providerId: "meta_cloud" },
  );
}

export const metaCloudProviderAdapter: WhatsAppProviderAdapter = {
  id: "meta_cloud",
  metadata: WHATSAPP_PROVIDER_CATALOG.meta_cloud,

  async testConnection({ credentials, connection, fetchImpl }): Promise<ProviderConnectionTestResult> {
    if (!connection) {
      throw new WhatsAppProviderError(
        "Connect Meta Cloud API using Embedded Signup first.",
        { status: 400, providerId: "meta_cloud" },
      );
    }
    try {
      const serverConfig = getWhatsAppServerConfig();
      const health = await fetchConnectionHealth({
        wabaId: connection.waba_id,
        phoneNumberId: connection.phone_number_id,
        accessToken: credentials.apiKey,
        config: serverConfig,
        fetchImpl,
      });
      return {
        ok: health.connectionStatus === "connected",
        statusCode: 200,
        verifiedLabel: health.verifiedName,
        messagingLimitTier: health.messagingLimitTier,
        qualityRating: health.qualityRating,
        phoneNumberStatus: health.phoneNumberStatus,
        message: health.error || "Connected cleanly to Meta WhatsApp Cloud API.",
      };
    } catch (err) {
      throw mapMetaError(err, "Unable to verify Meta Cloud API connection.");
    }
  },

  async sendTextMessage(input: ProviderOutboundTextInput): Promise<ProviderOutboundSendResult> {
    const graphApiVersion = input.graphApiVersion || getWhatsAppServerConfig().graphApiVersion;
    try {
      const res = await sendWhatsAppTextMessage({
        phoneNumberId: input.connection.phone_number_id,
        accessToken: input.credentials.apiKey,
        toPhone: input.toPhone,
        text: input.text,
        config: { graphApiVersion },
        fetchImpl: input.fetchImpl,
      });
      return {
        providerMessageId: res.metaMessageId,
        acceptedAtIso: new Date().toISOString(),
      };
    } catch (err) {
      throw mapMetaError(err, "Meta rejected the outbound text message.");
    }
  },

  async sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult> {
    const graphApiVersion = input.graphApiVersion || getWhatsAppServerConfig().graphApiVersion;
    try {
      const res = await sendWhatsAppTemplateMessage({
        phoneNumberId: input.connection.phone_number_id,
        accessToken: input.credentials.apiKey,
        toPhone: input.toPhone,
        templateName: input.templateName,
        languageCode: input.languageCode,
        components: input.components,
        config: { graphApiVersion },
        fetchImpl: input.fetchImpl,
      });
      return {
        providerMessageId: res.metaMessageId,
        acceptedAtIso: new Date().toISOString(),
      };
    } catch (err) {
      throw mapMetaError(err, "Meta rejected the outbound template message.");
    }
  },

  async fetchTemplates({ connection, credentials, fetchImpl }): Promise<ProviderSyncedTemplate[]> {
    try {
      const serverConfig = getWhatsAppServerConfig();
      const templates = await fetchWabaTemplates({
        wabaId: connection.waba_id,
        accessToken: credentials.apiKey,
        config: serverConfig,
        fetchImpl,
      });
      return templates.map((t) => ({
        externalTemplateId: t.metaTemplateId,
        templateName: t.templateName,
        category: t.category,
        language: t.language,
        approvalStatus: t.approvalStatus,
        rejectionReason: t.rejectionReason,
        components: t.components,
      }));
    } catch (err) {
      throw mapMetaError(err, "Unable to fetch Meta templates.");
    }
  },

  verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret }): boolean {
    return verifyMetaWebhookSignature({
      rawBody,
      signatureHeader,
      appSecret: webhookSecret,
    });
  },

  parseWebhookPayload() {
    // Meta Cloud webhook parsing lives in lib/whatsapp/webhooks.ts (metaWebhookPayloadSchema)
    return [];
  },
};
