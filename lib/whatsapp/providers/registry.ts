import "server-only";
import { decryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import type { WhatsAppConnection, WhatsAppProviderId } from "@/lib/whatsapp/types";
import { aisensyProviderAdapter } from "./aisensy";
import { WHATSAPP_PROVIDER_CATALOG } from "./catalog";
import { gallaboxProviderAdapter } from "./gallabox";
import { gupshupProviderAdapter } from "./gupshup";
import { interaktProviderAdapter } from "./interakt";
import { metaCloudProviderAdapter } from "./meta-cloud";
import { msg91ProviderAdapter } from "./msg91";
import {
  WhatsAppProviderError,
  type DecryptedProviderCredentials,
  type WhatsAppProviderAdapter,
} from "./types";
import { watiProviderAdapter } from "./wati";

const ACTIVE_ADAPTERS: Record<WhatsAppProviderId, WhatsAppProviderAdapter> = {
  meta_cloud: metaCloudProviderAdapter,
  interakt: interaktProviderAdapter,
  wati: watiProviderAdapter,
  aisensy: aisensyProviderAdapter,
  gupshup: gupshupProviderAdapter,
  msg91: msg91ProviderAdapter,
  gallabox: gallaboxProviderAdapter,
};

export function isSupportedWhatsAppProvider(providerId: string): providerId is WhatsAppProviderId {
  return providerId in ACTIVE_ADAPTERS;
}

export function getWhatsAppProviderAdapter(providerId: WhatsAppProviderId): WhatsAppProviderAdapter {
  const adapter = ACTIVE_ADAPTERS[providerId];
  if (!adapter) {
    throw new WhatsAppProviderError(`Unsupported WhatsApp provider: ${providerId}`, {
      status: 400,
      providerId,
    });
  }
  return adapter;
}

export function decryptConnectionProviderCredentials(
  connection: Pick<
    WhatsAppConnection,
    | "id"
    | "agency_id"
    | "provider"
    | "encrypted_access_token"
    | "encrypted_webhook_secret"
    | "provider_account_id"
    | "provider_config"
  >,
): DecryptedProviderCredentials {
  if (!connection.encrypted_access_token) {
    throw new WhatsAppProviderError("WhatsApp provider credentials are missing or disconnected.", {
      status: 409,
      providerId: connection.provider,
    });
  }

  const aad = `${connection.agency_id}:${connection.id}`;
  const rawAccessSecret = decryptWhatsAppToken(connection.encrypted_access_token, { aad });
  let apiKey = rawAccessSecret;
  let apiSecret: string | undefined;

  if (rawAccessSecret.startsWith("{")) {
    try {
      const parsed = JSON.parse(rawAccessSecret) as { apiKey?: unknown; apiSecret?: unknown };
      if (typeof parsed.apiKey === "string") {
        apiKey = parsed.apiKey;
      }
      if (typeof parsed.apiSecret === "string") {
        apiSecret = parsed.apiSecret;
      }
    } catch {
      // Fall back to raw string when not JSON
    }
  }

  const webhookSecret = connection.encrypted_webhook_secret
    ? decryptWhatsAppToken(connection.encrypted_webhook_secret, { aad })
    : undefined;

  const cfg = (connection.provider_config || {}) as Record<string, unknown>;
  return {
    apiKey,
    apiSecret,
    webhookSecret,
    apiBaseUrl: typeof cfg.apiBaseUrl === "string" ? cfg.apiBaseUrl : undefined,
    providerAccountId: connection.provider_account_id || undefined,
  };
}

export function getProviderCapabilityNotice(providerId: WhatsAppProviderId) {
  return WHATSAPP_PROVIDER_CATALOG[providerId];
}
