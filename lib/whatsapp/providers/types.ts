import type {
  WhatsAppConnection,
  WhatsAppProviderId,
  WhatsAppTemplateApprovalStatus,
  WhatsAppTemplateCategory,
} from "@/lib/whatsapp/types";

export type ProviderSupportTier = "native_meta" | "supported" | "coming_soon";

export type ProviderAuthMode = "embedded_signup" | "api_key";

export type WhatsAppProviderCapabilities = {
  textMessaging: boolean;
  templateMessaging: boolean;
  inboundWebhooks: boolean;
  deliveryReceipts: boolean;
  readReceipts: boolean;
  mediaMetadata: boolean;
  templateSync: boolean;
  autoWebhookSetup: boolean;
  connectionTest: boolean;
  webhookSignatureVerification: boolean;
};

export type ProviderSetupFieldKey =
  | "apiKey"
  | "apiSecret"
  | "webhookSecret"
  | "displayPhoneNumber"
  | "providerAccountId"
  | "connectionLabel"
  | "apiBaseUrl";

export type ProviderSetupFieldSpec = {
  key: ProviderSetupFieldKey;
  label: string;
  placeholder: string;
  helpText: string;
  required: boolean;
  secret: boolean;
};

export type ProviderSetupStep = {
  title: string;
  detail: string;
};

export type WhatsAppProviderCatalogEntry = {
  id: WhatsAppProviderId;
  name: string;
  tagline: string;
  supportTier: ProviderSupportTier;
  authMode: ProviderAuthMode;
  rolloutPhase: "Core" | "Phase 1" | "Phase 2" | "Phase 3";
  docsUrl: string;
  authSummary: string;
  webhookAuthMode: "hmac_sha256" | "hmac_or_shared_secret";
  webhookEventsLabel: string;
  capabilities: WhatsAppProviderCapabilities;
  setupSteps: ProviderSetupStep[];
  unsupportedNotes: string[];
  setupFields: ProviderSetupFieldSpec[];
  troubleshootingSteps: string[];
};

export type DecryptedProviderCredentials = {
  apiKey: string;
  apiSecret?: string;
  webhookSecret?: string;
  apiBaseUrl?: string;
  providerAccountId?: string;
};

export type ProviderConnectionTestResult = {
  ok: boolean;
  statusCode?: number;
  verifiedLabel?: string;
  messagingLimitTier?: string;
  qualityRating?: string;
  phoneNumberStatus?: string;
  message: string;
};

export type ProviderOutboundTextInput = {
  connection: WhatsAppConnection;
  credentials: DecryptedProviderCredentials;
  toPhone: string;
  text: string;
  idempotencyKey?: string;
  fetchImpl?: typeof fetch;
  graphApiVersion?: string;
};

export type ProviderOutboundTemplateInput = {
  connection: WhatsAppConnection;
  credentials: DecryptedProviderCredentials;
  toPhone: string;
  templateName: string;
  languageCode: string;
  components?: Record<string, unknown>[];
  idempotencyKey?: string;
  fetchImpl?: typeof fetch;
  graphApiVersion?: string;
};

export type ProviderOutboundSendResult = {
  providerMessageId: string;
  acceptedAtIso: string;
};

export type ProviderSyncedTemplate = {
  externalTemplateId: string;
  templateName: string;
  category: WhatsAppTemplateCategory;
  language: string;
  approvalStatus: WhatsAppTemplateApprovalStatus;
  rejectionReason: string;
  components: Record<string, unknown>[];
};

export type NormalizedProviderWebhookCandidate = {
  dedupKey: string;
  eventType: "inbound_message" | "message_status";
  externalMessageId: string;
  timestampIso: string;
  ephemeralInboundText?: string;
  buildEventPayload: (customOptOutPhrases: string[]) => Record<string, unknown>;
};

export class WhatsAppProviderError extends Error {
  readonly status: number;
  readonly providerId: WhatsAppProviderId;
  readonly providerCode?: string;

  constructor(
    message: string,
    options: { status?: number; providerId: WhatsAppProviderId; providerCode?: string },
  ) {
    super(message);
    this.name = "WhatsAppProviderError";
    this.status = options.status ?? 502;
    this.providerId = options.providerId;
    this.providerCode = options.providerCode;
  }
}

export interface WhatsAppProviderAdapter {
  readonly id: WhatsAppProviderId;
  readonly metadata: WhatsAppProviderCatalogEntry;

  testConnection(input: {
    credentials: DecryptedProviderCredentials;
    connection?: WhatsAppConnection;
    fetchImpl?: typeof fetch;
  }): Promise<ProviderConnectionTestResult>;

  sendTextMessage(input: ProviderOutboundTextInput): Promise<ProviderOutboundSendResult>;

  sendTemplateMessage(input: ProviderOutboundTemplateInput): Promise<ProviderOutboundSendResult>;

  fetchTemplates?(input: {
    connection: WhatsAppConnection;
    credentials: DecryptedProviderCredentials;
    fetchImpl?: typeof fetch;
  }): Promise<ProviderSyncedTemplate[]>;

  verifyWebhookSignature(input: {
    rawBody: Buffer;
    signatureHeader: string | null;
    webhookSecret: string;
  }): boolean;

  parseWebhookPayload(input: {
    payload: unknown;
  }): NormalizedProviderWebhookCandidate[];
}
