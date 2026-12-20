import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { SITE_URL } from "@/lib/site-config";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getWhatsAppConfigStatus } from "@/lib/whatsapp/config";
import { encryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import {
  SAFE_WHATSAPP_CONNECTION_COLUMNS,
  sanitizeWhatsAppConnection,
  WhatsAppServiceError,
} from "@/lib/whatsapp/onboarding";
import { normalizeMetaSenderPhone } from "@/lib/whatsapp/opt-out";
import type { WhatsAppConnectionSafe, WhatsAppProviderId, WhatsAppTemplate } from "@/lib/whatsapp/types";
import { assertSafeProviderHttpsUrl } from "./helpers";
import {
  decryptConnectionProviderCredentials,
  getWhatsAppProviderAdapter,
  isSupportedWhatsAppProvider,
} from "./registry";
import { WhatsAppProviderError } from "./types";

const testProviderSchema = z.object({
  provider: z.string().trim().min(2).max(40),
  apiKey: z.string().trim().min(10, "Enter a valid provider API key.").max(2048),
  apiSecret: z.string().trim().max(2048).optional().default(""),
  apiBaseUrl: z.string().trim().max(300).optional().default(""),
  webhookSecret: z.string().trim().max(512).optional().default(""),
  providerAccountId: z.string().trim().max(128).optional().default(""),
});

const connectProviderSchema = z.object({
  provider: z.string().trim().min(2).max(40),
  connectionLabel: z.string().trim().max(100).optional().default(""),
  displayPhoneNumber: z.string().trim().min(8, "Enter a valid WhatsApp Business phone number.").max(40),
  apiKey: z.string().trim().min(10, "Enter a valid provider API key.").max(2048),
  apiSecret: z.string().trim().max(2048).optional().default(""),
  apiBaseUrl: z.string().trim().max(300).optional().default(""),
  webhookSecret: z.string().trim().min(8, "Enter a webhook secret key (at least 8 characters).").max(512),
  providerAccountId: z.string().trim().max(128).optional().default(""),
  reconnectConnectionId: z.string().uuid().optional(),
  makePrimary: z.boolean().optional(),
});

const renameConnectionSchema = z.object({
  connectionId: z.string().uuid("Valid connection ID is required."),
  connectionLabel: z.string().trim().min(2, "Label must be at least 2 characters.").max(100),
});

const connectionIdOnlySchema = z.object({
  connectionId: z.string().uuid("Valid connection ID is required."),
});

const manualTemplateSchema = z.object({
  connectionId: z.string().uuid("Select a connected WhatsApp provider account."),
  templateName: z
    .string()
    .trim()
    .min(2)
    .max(512)
    .regex(/^[a-z0-9_]+$/, "Template name must contain only lowercase letters, numbers, and underscores."),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  language: z.string().trim().min(2).max(20),
  bodyText: z.string().trim().min(3, "Provide sample body text so team members can preview this template.").max(1024),
});

export function buildProviderWebhookUrl(
  provider: WhatsAppProviderId,
  webhookPathToken: string,
  baseUrl?: string,
): string {
  const origin = (baseUrl || process.env.APP_BASE_URL?.trim() || SITE_URL).replace(/\/+$/, "");
  return `${origin}/api/webhooks/whatsapp/provider/${encodeURIComponent(provider)}/${encodeURIComponent(webhookPathToken)}`;
}

function handleProviderConnectError(err: unknown, fallback: string): never {
  if (err instanceof WhatsAppServiceError) throw err;
  if (err instanceof WhatsAppProviderError) {
    throw new WhatsAppServiceError(err.message, err.status);
  }
  throw new WhatsAppServiceError(err instanceof Error ? err.message : fallback, 500);
}

export async function testProviderCredentials(options: {
  rawBody: unknown;
  fetchImpl?: typeof fetch;
}) {
  const parsed = testProviderSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid credentials payload.", 400);
  }

  const input = parsed.data;
  if (!isSupportedWhatsAppProvider(input.provider) || input.provider === "meta_cloud") {
    const adapter = getWhatsAppProviderAdapter(input.provider as WhatsAppProviderId);
    // Will throw 501 for unsupported providers cleanly
    return adapter.testConnection({
      credentials: { apiKey: input.apiKey },
      fetchImpl: options.fetchImpl,
    });
  }

  const adapter = getWhatsAppProviderAdapter(input.provider as WhatsAppProviderId);
  const safeBaseUrl = input.apiBaseUrl
    ? assertSafeProviderHttpsUrl(input.apiBaseUrl, input.provider as WhatsAppProviderId)
    : undefined;
  try {
    return await adapter.testConnection({
      credentials: {
        apiKey: input.apiKey,
        apiSecret: input.apiSecret || undefined,
        apiBaseUrl: safeBaseUrl,
        webhookSecret: input.webhookSecret || undefined,
        providerAccountId: input.providerAccountId || undefined,
      },
      fetchImpl: options.fetchImpl,
    });
  } catch (err) {
    handleProviderConnectError(err, "Unable to verify provider credentials.");
  }
}

export async function connectWhatsAppProviderAccount(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
  appBaseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  connection: WhatsAppConnectionSafe;
  connections: WhatsAppConnectionSafe[];
  webhookUrl: string;
}> {
  if (!getWhatsAppConfigStatus().encryptionReady) {
    throw new WhatsAppServiceError(
      "Server encryption key (WHATSAPP_TOKEN_ENCRYPTION_KEY) is not configured yet.",
      503,
    );
  }

  const parsed = connectProviderSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid connection settings.", 400);
  }
  const input = parsed.data;

  if (!isSupportedWhatsAppProvider(input.provider) || input.provider === "meta_cloud") {
    // Call registry to emit clean 501 for coming_soon providers or guide Meta to Embedded Signup
    if (input.provider === "meta_cloud") {
      throw new WhatsAppServiceError("Use Connect with Meta Embedded Signup for Meta Cloud API.", 400);
    }
    getWhatsAppProviderAdapter(input.provider as WhatsAppProviderId);
  }

  const e164Phone = normalizeMetaSenderPhone(input.displayPhoneNumber);
  if (!e164Phone) {
    throw new WhatsAppServiceError(
      "Enter a valid WhatsApp Business phone number with country code (e.g. +919845011223).",
      400,
    );
  }
  const digits = e164Phone.replace(/^\+/, "");
  const syntheticPhoneId = `${input.provider}:${digits}`.slice(0, 64);
  const syntheticWabaId = `${input.provider}:${(input.providerAccountId || digits).replace(/\s+/g, "-").toLowerCase()}`.slice(0, 64);

  const adapter = getWhatsAppProviderAdapter(input.provider as WhatsAppProviderId);
  const safeBaseUrl = input.apiBaseUrl
    ? assertSafeProviderHttpsUrl(input.apiBaseUrl, input.provider as WhatsAppProviderId)
    : undefined;

  let testResult;
  try {
    testResult = await adapter.testConnection({
      credentials: {
        apiKey: input.apiKey,
        apiSecret: input.apiSecret || undefined,
        apiBaseUrl: safeBaseUrl,
        webhookSecret: input.webhookSecret,
        providerAccountId: input.providerAccountId || undefined,
      },
      fetchImpl: options.fetchImpl,
    });
  } catch (err) {
    handleProviderConnectError(err, "Provider credential verification failed.");
  }

  const admin = createSupabaseAdminClient();

  // Prevent duplicate active phone ownership across agencies or duplicate active provider connections
  const { data: conflictingRows } = await admin
    .from("whatsapp_connections")
    .select("id,agency_id,provider,phone_number_id,display_phone_number,connection_status")
    .neq("connection_status", "disconnected")
    .or(`phone_number_id.eq.${syntheticPhoneId},display_phone_number.eq.${e164Phone}`);

  const activeConflicts = (conflictingRows || []).filter(
    (row) => row.id !== input.reconnectConnectionId,
  );
  if (activeConflicts.length > 0) {
    const ownedByOtherAgency = activeConflicts.some((row) => row.agency_id !== options.agencyId);
    if (ownedByOtherAgency) {
      await admin.from("whatsapp_audit_logs").insert({
        agency_id: options.agencyId,
        actor_id: options.user.id,
        actor_role: options.user.role,
        event_type: "whatsapp.duplicate_ownership_blocked",
        entity_type: "whatsapp_connection",
        entity_id: syntheticPhoneId,
        metadata: { provider: input.provider, phone_number: e164Phone },
      });
      throw new WhatsAppServiceError(
        "This WhatsApp Business phone number is already connected to another NammaBhoomi agency.",
        409,
      );
    }
    throw new WhatsAppServiceError(
      `Phone number ${e164Phone} is already connected in this workspace.`,
      409,
    );
  }

  // Check existing active connections so we NEVER silently override an existing primary connection
  const { data: existingActive } = await admin
    .from("whatsapp_connections")
    .select("id,is_primary")
    .eq("agency_id", options.agencyId)
    .neq("connection_status", "disconnected");

  const connectionId = input.reconnectConnectionId || randomUUID();
  const hasPrimaryAlready = (existingActive || []).some((row) => row.is_primary && row.id !== connectionId);
  const shouldBePrimary = Boolean(input.makePrimary) || !hasPrimaryAlready;

  if (shouldBePrimary && hasPrimaryAlready) {
    await admin
      .from("whatsapp_connections")
      .update({ is_primary: false })
      .eq("agency_id", options.agencyId)
      .eq("is_primary", true)
      .neq("id", connectionId);
  }

  const aad = `${options.agencyId}:${connectionId}`;
  const rawAccessSecret = input.apiSecret
    ? JSON.stringify({ apiKey: input.apiKey, apiSecret: input.apiSecret })
    : input.apiKey;
  const encryptedApi = encryptWhatsAppToken(rawAccessSecret, { aad });
  const encryptedWebhook = encryptWhatsAppToken(input.webhookSecret, { aad });
  const webhookPathToken = randomBytes(24).toString("hex");
  const nowIso = new Date().toISOString();

  const label = (input.connectionLabel || `${adapter.metadata.name} (${e164Phone})`).trim().slice(0, 100);
  const rowPayload = {
    id: connectionId,
    agency_id: options.agencyId,
    provider: input.provider as WhatsAppProviderId,
    connection_label: label,
    provider_account_id: input.providerAccountId.trim().slice(0, 128),
    is_primary: shouldBePrimary,
    meta_business_id: "",
    waba_id: syntheticWabaId,
    phone_number_id: syntheticPhoneId,
    display_phone_number: e164Phone,
    verified_name: (testResult.verifiedLabel || label).slice(0, 150),
    encrypted_access_token: encryptedApi.ciphertext,
    token_key_version: encryptedApi.keyVersion,
    encrypted_webhook_secret: encryptedWebhook.ciphertext,
    webhook_secret_key_version: encryptedWebhook.keyVersion,
    webhook_path_token: webhookPathToken,
    provider_config: {
      authMode: adapter.metadata.authMode,
      ...(safeBaseUrl ? { apiBaseUrl: safeBaseUrl } : {}),
    },
    token_expires_at: null,
    connection_status: "connected" as const,
    phone_number_status: testResult.phoneNumberStatus || "connected",
    quality_rating: testResult.qualityRating || "green",
    messaging_limit_tier: testResult.messagingLimitTier || adapter.metadata.name,
    webhook_subscribed: true,
    last_sync_at: nowIso,
    last_error: "",
    connected_by: options.user.id,
    disconnected_by: null,
    disconnected_at: null,
  };

  if (input.reconnectConnectionId) {
    const { data: existingTarget } = await admin
      .from("whatsapp_connections")
      .select("id")
      .eq("id", input.reconnectConnectionId)
      .eq("agency_id", options.agencyId)
      .maybeSingle();

    if (!existingTarget) {
      throw new WhatsAppServiceError("Target connection not found in your agency.", 404);
    }

    const { error: updErr } = await admin
      .from("whatsapp_connections")
      .update(rowPayload)
      .eq("id", input.reconnectConnectionId)
      .eq("agency_id", options.agencyId);

    if (updErr) {
      throw new WhatsAppServiceError(`Unable to update provider connection: ${updErr.message}`, 500);
    }
  } else {
    const { error: insErr } = await admin.from("whatsapp_connections").insert(rowPayload);
    if (insErr) {
      throw new WhatsAppServiceError(`Unable to save provider connection: ${insErr.message}`, 500);
    }
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: input.reconnectConnectionId ? "whatsapp.reconnected" : "whatsapp.connected",
    entity_type: "whatsapp_connection",
    entity_id: connectionId,
    metadata: {
      provider: input.provider as WhatsAppProviderId,
      display_phone_number: e164Phone,
      connection_label: label,
      is_primary: shouldBePrimary,
    },
  });

  const { data: allRows } = await admin
    .from("whatsapp_connections")
    .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
    .eq("agency_id", options.agencyId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false });

  const connections = ((allRows || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection);
  const connection = connections.find((c) => c.id === connectionId);
  if (!connection) {
    throw new WhatsAppServiceError("Saved connection could not be reloaded.", 500);
  }

  return {
    connection,
    connections,
    webhookUrl: buildProviderWebhookUrl(
      input.provider as WhatsAppProviderId,
      webhookPathToken,
      options.appBaseUrl,
    ),
  };
}

export async function renameWhatsAppConnection(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<{ connections: WhatsAppConnectionSafe[] }> {
  const parsed = renameConnectionSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Valid connection label required.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { data: updated, error } = await admin
    .from("whatsapp_connections")
    .update({ connection_label: parsed.data.connectionLabel })
    .eq("id", parsed.data.connectionId)
    .eq("agency_id", options.agencyId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new WhatsAppServiceError(`Unable to rename connection: ${error.message}`, 500);
  }
  if (!updated) {
    throw new WhatsAppServiceError("WhatsApp connection not found in your agency.", 404);
  }

  const { data: rows } = await admin
    .from("whatsapp_connections")
    .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
    .eq("agency_id", options.agencyId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false });

  return {
    connections: ((rows || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection),
  };
}

export async function testSavedWhatsAppConnection(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
  fetchImpl?: typeof fetch;
}): Promise<{
  testResult: { ok: boolean; message: string };
  connections: WhatsAppConnectionSafe[];
}> {
  const parsed = connectionIdOnlySchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Valid connection ID required.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { data: connRow, error } = await admin
    .from("whatsapp_connections")
    .select("*")
    .eq("id", parsed.data.connectionId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (error || !connRow) {
    throw new WhatsAppServiceError("WhatsApp connection not found in your agency.", 404);
  }
  if (connRow.connection_status === "disconnected") {
    throw new WhatsAppServiceError("Reconnect this WhatsApp connection before testing.", 409);
  }

  const providerId = connRow.provider as WhatsAppProviderId;
  const adapter = getWhatsAppProviderAdapter(providerId);
  const credentials = decryptConnectionProviderCredentials(connRow);

  const nowIso = new Date().toISOString();
  let testResult: { ok: boolean; message: string };
  try {
    const res = await adapter.testConnection({
      credentials,
      connection: connRow,
      fetchImpl: options.fetchImpl,
    });
    testResult = { ok: res.ok, message: res.message };

    await admin
      .from("whatsapp_connections")
      .update({
        connection_status: res.ok ? "connected" : "error",
        quality_rating: res.qualityRating || connRow.quality_rating,
        phone_number_status: res.phoneNumberStatus || connRow.phone_number_status,
        last_sync_at: nowIso,
        last_error: res.ok ? "" : res.message.slice(0, 500),
      })
      .eq("id", connRow.id)
      .eq("agency_id", options.agencyId);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Connection health test failed.";
    testResult = { ok: false, message: errMsg };
    await admin
      .from("whatsapp_connections")
      .update({
        connection_status: "error",
        last_sync_at: nowIso,
        last_error: errMsg.slice(0, 500),
      })
      .eq("id", connRow.id)
      .eq("agency_id", options.agencyId);
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.provider_tested",
    entity_type: "whatsapp_connection",
    entity_id: connRow.id,
    metadata: { provider: providerId, ok: testResult.ok },
  });

  const { data: rows } = await admin
    .from("whatsapp_connections")
    .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
    .eq("agency_id", options.agencyId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false });

  return {
    testResult,
    connections: ((rows || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection),
  };
}

export async function registerManualProviderTemplate(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<{ template: WhatsAppTemplate }> {
  const parsed = manualTemplateSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid template details.", 400);
  }

  const input = parsed.data;
  const admin = createSupabaseAdminClient();
  const { data: connRow } = await admin
    .from("whatsapp_connections")
    .select("id,agency_id,provider,connection_status")
    .eq("id", input.connectionId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (!connRow || connRow.connection_status === "disconnected") {
    throw new WhatsAppServiceError("Active WhatsApp connection not found.", 404);
  }

  const adapter = getWhatsAppProviderAdapter(connRow.provider as WhatsAppProviderId);
  if (adapter.metadata.capabilities.templateSync) {
    throw new WhatsAppServiceError(
      `${adapter.metadata.name} supports official template sync — use Sync templates instead of manual entry.`,
      400,
    );
  }

  const nowIso = new Date().toISOString();
  const components = [{ type: "BODY", text: input.bodyText }];
  const { data: existing } = await admin
    .from("whatsapp_templates")
    .select("id")
    .eq("agency_id", options.agencyId)
    .eq("connection_id", connRow.id)
    .eq("template_name", input.templateName)
    .eq("language", input.language)
    .maybeSingle();

  let saved: WhatsAppTemplate | null = null;
  if (existing?.id) {
    const { data, error } = await admin
      .from("whatsapp_templates")
      .update({
        category: input.category,
        components,
        approval_status: "APPROVED",
        last_synced_at: nowIso,
      })
      .eq("id", existing.id)
      .eq("agency_id", options.agencyId)
      .select("*")
      .single();
    if (error) throw new WhatsAppServiceError(error.message, 500);
    saved = data as WhatsAppTemplate;
  } else {
    const { data, error } = await admin
      .from("whatsapp_templates")
      .insert({
        agency_id: options.agencyId,
        connection_id: connRow.id,
        meta_template_id: `${connRow.provider}:${input.templateName}`,
        template_name: input.templateName,
        category: input.category,
        language: input.language,
        components,
        approval_status: "APPROVED",
        rejection_reason: "",
        last_synced_at: nowIso,
      })
      .select("*")
      .single();
    if (error) throw new WhatsAppServiceError(error.message, 500);
    saved = data as WhatsAppTemplate;
  }

  return { template: saved };
}
