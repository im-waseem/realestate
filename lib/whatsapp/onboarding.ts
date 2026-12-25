import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { currentUser, requireAgencyFeature } from "@/lib/auth";
import { DEMO_MODE } from "@/lib/demo/config";
import type { User } from "@/lib/db";
import { hasAgencyFeature } from "@/lib/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getWhatsAppConfigStatus,
  getWhatsAppPublicSignupConfig,
  getWhatsAppServerConfig,
  type WhatsAppConfigStatus,
} from "./config";
import { decryptWhatsAppToken, encryptWhatsAppToken } from "./crypto";
import {
  exchangeEmbeddedSignupCode,
  fetchConnectionHealth,
  MetaGraphApiError,
  subscribeWabaWebhook,
  unsubscribeWabaWebhook,
  verifyWabaAndPhoneOwnership,
  type MetaFetchLike,
} from "./meta-client";
import type { WhatsAppConnectionSafe } from "./types";

export const SAFE_WHATSAPP_CONNECTION_COLUMNS =
  "id,agency_id,provider,connection_label,provider_account_id,webhook_secret_key_version,webhook_path_token,provider_config,is_primary,meta_business_id,waba_id,phone_number_id,display_phone_number,verified_name,token_key_version,token_expires_at,connection_status,phone_number_status,quality_rating,messaging_limit_tier,webhook_subscribed,last_sync_at,last_error,connected_by,disconnected_by,created_at,updated_at,disconnected_at" as const;

const ONBOARDING_STATE_TTL_MS = 15 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;

const rateLimitBuckets = new Map<string, number[]>();

export function resetWhatsAppRateLimitForTests() {
  rateLimitBuckets.clear();
}

export class WhatsAppServiceError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "WhatsAppServiceError";
    this.status = status;
  }
}

export type WhatsAppAuditSummary = {
  id: string;
  event_type: string;
  entity_type: string;
  entity_id: string;
  actor_role: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type WhatsAppStatusResponse = {
  migrationMissing: boolean;
  globalEnabled: boolean;
  agencyFeatureEnabled: boolean;
  canManage: boolean;
  configStatus: WhatsAppConfigStatus;
  publicConfig: {
    ready: boolean;
    appId: string;
    configId: string;
    graphApiVersion: string;
  };
  connections: WhatsAppConnectionSafe[];
  auditLogs: WhatsAppAuditSummary[];
};

const connectPayloadSchema = z.object({
  reconnectConnectionId: z.string().uuid().optional(),
});

export const completeSignupPayloadSchema = z.object({
  onboardingState: z.string().trim().min(20).max(2048),
  code: z.string().trim().min(10, "Meta authorization code is required.").max(4096),
  wabaId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{3,64}$/, "Valid WhatsApp Business Account ID is required."),
  phoneNumberId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{3,64}$/, "Valid WhatsApp Phone Number ID is required."),
  businessId: z.string().trim().regex(/^[A-Za-z0-9_-]{0,64}$/).optional().default(""),
  signupEvent: z
    .enum(["FINISH", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"])
    .optional()
    .default("FINISH"),
});

export const onboardingDiagnosticPayloadSchema = z.object({
  onboardingState: z.string().trim().min(20).max(2048),
  eventType: z.enum(["WA_EMBEDDED_SIGNUP", "FB_LOGIN"]),
  eventName: z.string().trim().min(1).max(64),
  hasWabaId: z.boolean(),
  hasPhoneNumberId: z.boolean(),
  hasBusinessId: z.boolean().optional().default(false),
  currentStep: z.string().trim().max(80).optional().default(""),
  presentDataKeys: z
    .array(
      z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9_]{1,40}$/)
        .refine((k) => !/(code|token|secret|password|auth)/i.test(k)),
    )
    .max(20)
    .optional()
    .default([]),
});

export const disconnectPayloadSchema = z.object({
  connectionId: z.string().uuid("A valid connection ID is required."),
});

export const setPrimaryPayloadSchema = z.object({
  connectionId: z.string().uuid("A valid connection ID is required."),
});

type OnboardingStatePayload = {
  nonce: string;
  userId: string;
  agencyId: string;
  reconnectConnectionId: string | null;
  iat: number;
  exp: number;
};

export function sanitizeWhatsAppConnection(
  row: Record<string, unknown>,
): WhatsAppConnectionSafe {
  const clean = { ...row };
  delete clean.encrypted_access_token;
  delete clean.encrypted_webhook_secret;
  return clean as unknown as WhatsAppConnectionSafe;
}

function isMissingMigrationError(message: string | undefined) {
  return Boolean(
    message &&
      /(whatsapp_connections|platform_settings|whatsapp_audit_logs).*(schema cache|does not exist|could not find the table)/i.test(
        message,
      ),
  );
}

function checkRateLimit(agencyId: string, action: string) {
  const key = `${agencyId}:${action}`;
  const now = Date.now();
  const recent = (rateLimitBuckets.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    throw new WhatsAppServiceError(
      "Too many WhatsApp integration requests. Please wait a few minutes and try again.",
      429,
    );
  }
  recent.push(now);
  rateLimitBuckets.set(key, recent);
}

function deriveStateSigningKey(encryptionKey: string): Buffer {
  return createHash("sha256")
    .update("nammabhoomi:whatsapp:onboarding:v1:")
    .update(encryptionKey)
    .digest();
}

export function createOnboardingStateToken(options: {
  userId: string;
  agencyId: string;
  reconnectConnectionId?: string | null;
  encryptionKey: string;
  nowMs?: number;
}): { token: string; nonce: string; expiresAt: string } {
  const now = options.nowMs ?? Date.now();
  const nonce = randomUUID();
  const payload: OnboardingStatePayload = {
    nonce,
    userId: options.userId,
    agencyId: options.agencyId,
    reconnectConnectionId: options.reconnectConnectionId || null,
    iat: now,
    exp: now + ONBOARDING_STATE_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", deriveStateSigningKey(options.encryptionKey))
    .update(encodedPayload)
    .digest("base64url");

  return {
    token: `${encodedPayload}.${signature}`,
    nonce,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function verifyOnboardingStateToken(options: {
  token: string;
  expectedUserId: string;
  expectedAgencyId: string;
  encryptionKey: string;
  nowMs?: number;
}): OnboardingStatePayload {
  const parts = options.token.split(".");
  if (parts.length !== 2) {
    throw new WhatsAppServiceError("Invalid Meta onboarding session state.", 400);
  }
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    throw new WhatsAppServiceError("Invalid Meta onboarding session state.", 400);
  }

  const expectedSig = createHmac("sha256", deriveStateSigningKey(options.encryptionKey))
    .update(encodedPayload)
    .digest("base64url");

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    throw new WhatsAppServiceError("Invalid Meta onboarding session signature.", 403);
  }

  let payload: OnboardingStatePayload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as OnboardingStatePayload;
  } catch {
    throw new WhatsAppServiceError("Malformed Meta onboarding session state.", 400);
  }

  const now = options.nowMs ?? Date.now();
  if (!payload.nonce || typeof payload.exp !== "number" || now > payload.exp) {
    throw new WhatsAppServiceError("Meta onboarding session expired. Click Connect with Meta to restart.", 400);
  }
  if (payload.userId !== options.expectedUserId || payload.agencyId !== options.expectedAgencyId) {
    throw new WhatsAppServiceError("Meta onboarding session does not match your active agency workspace.", 403);
  }

  return payload;
}

async function fetchGlobalWhatsAppEnabled(): Promise<{
  globalEnabled: boolean;
  migrationMissing: boolean;
}> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "whatsapp_enabled")
    .maybeSingle();

  if (error) {
    if (isMissingMigrationError(error.message)) {
      return { globalEnabled: true, migrationMissing: true };
    }
    throw new WhatsAppServiceError(`Unable to verify platform WhatsApp setting: ${error.message}`, 500);
  }

  const value = data?.value as Record<string, unknown> | null | undefined;
  return {
    globalEnabled: value?.enabled !== false,
    migrationMissing: false,
  };
}

const getCachedGlobalWhatsAppEnabled = unstable_cache(
  fetchGlobalWhatsAppEnabled,
  ["platform-settings:whatsapp-enabled"],
  { revalidate: 30, tags: ["platform-settings"] },
);

const resolveGlobalWhatsAppEnabled = cache(async function resolveGlobalWhatsAppEnabled(): Promise<{
  globalEnabled: boolean;
  migrationMissing: boolean;
}> {
  if (process.env.VITEST) return fetchGlobalWhatsAppEnabled();
  return getCachedGlobalWhatsAppEnabled();
});

export async function requireAuthorizedWhatsAppUser(options: {
  requireAdmin: boolean;
}): Promise<{ user: User; agencyId: string }> {
  if (DEMO_MODE) {
    throw new WhatsAppServiceError("WhatsApp Business integration is unavailable in demo mode.", 403);
  }

  const user = await currentUser();
  if (!user) {
    throw new WhatsAppServiceError("Sign in to your agency workspace first.", 401);
  }
  if (!user.agency_id || !["agency_admin", "agent"].includes(user.role)) {
    throw new WhatsAppServiceError("An approved agency member account is required.", 403);
  }
  if (user.agency_status !== "approved" || user.agency_is_active === false) {
    throw new WhatsAppServiceError("Your agency workspace must be active and approved before using WhatsApp integrations.", 403);
  }
  if (options.requireAdmin && user.role !== "agency_admin") {
    throw new WhatsAppServiceError("Only agency administrators can connect, modify, or disconnect WhatsApp.", 403);
  }

  const { globalEnabled, migrationMissing } = await resolveGlobalWhatsAppEnabled();
  if (migrationMissing) {
    throw new WhatsAppServiceError(
      "Apply sql/migrations/20270103_whatsapp_multi_tenant.sql to Supabase before using WhatsApp integrations.",
      503,
    );
  }
  if (!globalEnabled) {
    throw new WhatsAppServiceError("WhatsApp integration is currently disabled platform-wide.", 403);
  }
  if (!hasAgencyFeature(user, "whatsapp")) {
    throw new WhatsAppServiceError("WhatsApp Business integration is not enabled for this agency.", 403);
  }

  return { user, agencyId: user.agency_id };
}

/**
 * Shared guard for WhatsApp dashboard pages so platform-wide disablement or
 * inactive agencies cannot render workspace controls.
 */
export async function isGlobalWhatsAppEnabled(): Promise<boolean> {
  const { globalEnabled, migrationMissing } = await resolveGlobalWhatsAppEnabled();
  return !migrationMissing && globalEnabled;
}

export async function requireWhatsAppDashboardAccess(): Promise<{ user: User; agencyId: string }> {
  const user = await requireAgencyFeature("whatsapp");
  if (!user.agency_id || user.agency_is_active === false || !(await isGlobalWhatsAppEnabled())) {
    notFound();
  }
  return { user, agencyId: user.agency_id };
}

async function writeWhatsAppAuditLog(entry: {
  agencyId: string;
  actorId: string;
  actorRole: string;
  eventType: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}) {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("whatsapp_audit_logs").insert({
    agency_id: entry.agencyId,
    actor_id: entry.actorId,
    actor_role: entry.actorRole,
    event_type: entry.eventType,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    metadata: entry.metadata ?? {},
  });
  if (error) {
    throw new WhatsAppServiceError(`Unable to record WhatsApp audit event: ${error.message}`, 500);
  }
}

export async function recordWhatsAppOnboardingDiagnostic(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}) {
  checkRateLimit(options.agencyId, "diagnostic");
  const parsed = onboardingDiagnosticPayloadSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(
      parsed.error.issues[0]?.message || "Invalid WhatsApp onboarding diagnostic payload.",
      400,
    );
  }

  const input = parsed.data;
  const serverConfig = getWhatsAppServerConfig();
  const verifiedState = verifyOnboardingStateToken({
    token: input.onboardingState,
    expectedUserId: options.user.id,
    expectedAgencyId: options.agencyId,
    encryptionKey: serverConfig.encryptionKey,
  });

  const safeMetadata = {
    event_type: input.eventType,
    event_name: input.eventName,
    has_waba_id: input.hasWabaId,
    has_phone_number_id: input.hasPhoneNumberId,
    has_business_id: input.hasBusinessId,
    ...(input.currentStep ? { current_step: input.currentStep } : {}),
    ...(input.presentDataKeys.length > 0 ? { present_data_keys: input.presentDataKeys } : {}),
  };

  console.info(
    JSON.stringify({
      service: "whatsapp_embedded_signup_diagnostic",
      ts: new Date().toISOString(),
      agency_id: options.agencyId,
      ...safeMetadata,
    }),
  );

  await writeWhatsAppAuditLog({
    agencyId: options.agencyId,
    actorId: options.user.id,
    actorRole: options.user.role,
    eventType: "whatsapp.signup_diagnostic",
    entityType: "onboarding_session",
    entityId: verifiedState.nonce,
    metadata: safeMetadata,
  });

  return { recorded: true };
}

export async function startWhatsAppOnboarding(options: {
  user: User;
  agencyId: string;
  rawBody?: unknown;
}) {
  checkRateLimit(options.agencyId, "connect");
  const parsedBody = connectPayloadSchema.safeParse(options.rawBody ?? {});
  if (!parsedBody.success) {
    throw new WhatsAppServiceError(parsedBody.error.issues[0]?.message || "Invalid onboarding request.", 400);
  }

  const configStatus = getWhatsAppConfigStatus();
  if (!configStatus.embeddedSignupReady) {
    throw new WhatsAppServiceError(
      `Meta Embedded Signup is not configured on the server. Missing: ${configStatus.missingVars.join(", ")}.`,
      503,
    );
  }

  const serverConfig = getWhatsAppServerConfig();
  const publicConfig = getWhatsAppPublicSignupConfig();
  const reconnectConnectionId = parsedBody.data.reconnectConnectionId ?? null;

  if (reconnectConnectionId) {
    const admin = createSupabaseAdminClient();
    const { data: existing, error } = await admin
      .from("whatsapp_connections")
      .select("id,agency_id")
      .eq("id", reconnectConnectionId)
      .eq("agency_id", options.agencyId)
      .maybeSingle();

    if (error) {
      throw new WhatsAppServiceError(`Unable to inspect existing WhatsApp connection: ${error.message}`, 500);
    }
    if (!existing) {
      throw new WhatsAppServiceError("WhatsApp connection not found for your agency.", 404);
    }
  }

  const state = createOnboardingStateToken({
    userId: options.user.id,
    agencyId: options.agencyId,
    reconnectConnectionId,
    encryptionKey: serverConfig.encryptionKey,
  });

  await writeWhatsAppAuditLog({
    agencyId: options.agencyId,
    actorId: options.user.id,
    actorRole: options.user.role,
    eventType: reconnectConnectionId ? "whatsapp.reconnect_started" : "whatsapp.onboarding_started",
    entityType: "onboarding_session",
    entityId: state.nonce,
    metadata: {
      reconnect_connection_id: reconnectConnectionId,
      expires_at: state.expiresAt,
    },
  });

  return {
    onboardingState: state.token,
    expiresAt: state.expiresAt,
    reconnectConnectionId,
    publicConfig,
  };
}

export async function completeWhatsAppEmbeddedSignup(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
  fetchImpl?: MetaFetchLike;
}): Promise<{ connection: WhatsAppConnectionSafe; reconnected: boolean }> {
  checkRateLimit(options.agencyId, "complete-signup");
  const parsed = completeSignupPayloadSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    const rawObj =
      options.rawBody && typeof options.rawBody === "object" && !Array.isArray(options.rawBody)
        ? (options.rawBody as Record<string, unknown>)
        : {};
    const hasCode = typeof rawObj.code === "string" && rawObj.code.trim().length >= 10;
    const hasWabaId = typeof rawObj.wabaId === "string" && /^[A-Za-z0-9_-]{3,64}$/.test(rawObj.wabaId.trim());
    const hasPhoneNumberId =
      typeof rawObj.phoneNumberId === "string" && /^[A-Za-z0-9_-]{3,64}$/.test(rawObj.phoneNumberId.trim());
    console.warn(
      JSON.stringify({
        service: "whatsapp_complete_signup_rejected",
        ts: new Date().toISOString(),
        agency_id: options.agencyId,
        has_code: hasCode,
        has_waba_id: hasWabaId,
        has_phone_number_id: hasPhoneNumberId,
      }),
    );
    if (!hasCode && hasWabaId) {
      throw new WhatsAppServiceError(
        "WhatsApp Business Account was selected, but Meta did not return an authorization code. Click Connect with Meta to retry.",
        400,
      );
    }
    if (hasCode && !hasWabaId) {
      throw new WhatsAppServiceError(
        "Meta login succeeded, but backend did not receive a WhatsApp Business Account ID (wabaId). Retry Connect with Meta and select your WABA.",
        400,
      );
    }
    if (hasCode && hasWabaId && !hasPhoneNumberId) {
      throw new WhatsAppServiceError(
        "WhatsApp Business Account ID was received, but backend did not receive a WhatsApp Phone Number ID.",
        400,
      );
    }
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid Meta signup completion payload.", 400);
  }

  const input = parsed.data;
  const serverConfig = getWhatsAppServerConfig();
  const verifiedState = verifyOnboardingStateToken({
    token: input.onboardingState,
    expectedUserId: options.user.id,
    expectedAgencyId: options.agencyId,
    encryptionKey: serverConfig.encryptionKey,
  });

  const admin = createSupabaseAdminClient();

  // Enforce single-use onboarding state to prevent replay attacks across requests.
  const { data: consumedEvent, error: replayCheckError } = await admin
    .from("whatsapp_audit_logs")
    .select("id")
    .eq("entity_type", "onboarding_session")
    .eq("entity_id", verifiedState.nonce)
    .eq("event_type", "whatsapp.onboarding_consumed")
    .maybeSingle();

  if (replayCheckError) {
    throw new WhatsAppServiceError(`Unable to verify onboarding session replay guard: ${replayCheckError.message}`, 500);
  }
  if (consumedEvent) {
    throw new WhatsAppServiceError(
      "This Meta onboarding session has already been used. Click Connect with Meta to start a fresh session.",
      409,
    );
  }

  await writeWhatsAppAuditLog({
    agencyId: options.agencyId,
    actorId: options.user.id,
    actorRole: options.user.role,
    eventType: "whatsapp.onboarding_consumed",
    entityType: "onboarding_session",
    entityId: verifiedState.nonce,
    metadata: {
      signup_event: input.signupEvent,
      waba_id: input.wabaId,
      phone_number_id: input.phoneNumberId,
    },
  });

  // Exchange authorization code for Meta Business Integration token server-side.
  let tokenExchange: { accessToken: string; tokenExpiresAt: string | null };
  try {
    tokenExchange = await exchangeEmbeddedSignupCode({
      code: input.code,
      config: serverConfig,
      fetchImpl: options.fetchImpl,
    });
  } catch (error) {
    if (error instanceof MetaGraphApiError) {
      await writeWhatsAppAuditLog({
        agencyId: options.agencyId,
        actorId: options.user.id,
        actorRole: options.user.role,
        eventType: "whatsapp.code_exchange_failed",
        entityType: "onboarding_session",
        entityId: verifiedState.nonce,
        metadata: {
          has_waba_id: true,
          has_phone_number_id: true,
          meta_code: error.metaCode ?? null,
          meta_subcode: error.metaSubcode ?? null,
          reason: error.message.slice(0, 200),
        },
      });
      throw new WhatsAppServiceError(
        `Meta rejected the authorization code exchange: ${error.message} Check META_APP_SECRET and ensure the popup session was not reused.`,
        error.status,
      );
    }
    throw error;
  }

  // Verify WABA and Phone Number ownership through Meta Graph API.
  let verifiedAccount;
  try {
    verifiedAccount = await verifyWabaAndPhoneOwnership({
      wabaId: input.wabaId,
      phoneNumberId: input.phoneNumberId,
      accessToken: tokenExchange.accessToken,
      config: serverConfig,
      fetchImpl: options.fetchImpl,
    });
  } catch (error) {
    if (error instanceof MetaGraphApiError) {
      await writeWhatsAppAuditLog({
        agencyId: options.agencyId,
        actorId: options.user.id,
        actorRole: options.user.role,
        eventType: "whatsapp.ownership_verification_failed",
        entityType: "onboarding_session",
        entityId: verifiedState.nonce,
        metadata: {
          waba_id: input.wabaId,
          phone_number_id: input.phoneNumberId,
          meta_code: error.metaCode ?? null,
          meta_subcode: error.metaSubcode ?? null,
          reason: error.message.slice(0, 200),
        },
      });
      throw new WhatsAppServiceError(
        `Meta code exchange succeeded, but WABA or phone ownership verification failed: ${error.message}`,
        error.status,
      );
    }
    throw error;
  }

  // Check for existing active WABA / Phone Number ownership across ALL agencies.
  const { data: matchingRows, error: lookupError } = await admin
    .from("whatsapp_connections")
    .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
    .or(`waba_id.eq.${verifiedAccount.wabaId},phone_number_id.eq.${verifiedAccount.phoneNumberId}`);

  if (lookupError) {
    throw new WhatsAppServiceError(`Unable to check existing WhatsApp connections: ${lookupError.message}`, 500);
  }

  const allMatches = (matchingRows || []) as WhatsAppConnectionSafe[];
  const activeOtherAgency = allMatches.find(
    (row) => row.agency_id !== options.agencyId && row.connection_status !== "disconnected",
  );
  if (activeOtherAgency) {
    await writeWhatsAppAuditLog({
      agencyId: options.agencyId,
      actorId: options.user.id,
      actorRole: options.user.role,
      eventType: "whatsapp.duplicate_ownership_blocked",
      entityType: "whatsapp_connection",
      entityId: verifiedAccount.phoneNumberId,
      metadata: {
        waba_id: verifiedAccount.wabaId,
        phone_number_id: verifiedAccount.phoneNumberId,
      },
    });
    throw new WhatsAppServiceError(
      "This WhatsApp Business Account or phone number is already connected to another agency.",
      409,
    );
  }

  let targetConnection: WhatsAppConnectionSafe | undefined;
  if (verifiedState.reconnectConnectionId) {
    const { data: reconnectRow, error: reconnectLookupError } = await admin
      .from("whatsapp_connections")
      .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
      .eq("id", verifiedState.reconnectConnectionId)
      .eq("agency_id", options.agencyId)
      .maybeSingle();

    if (reconnectLookupError) {
      throw new WhatsAppServiceError(`Unable to load WhatsApp connection to reconnect: ${reconnectLookupError.message}`, 500);
    }
    if (!reconnectRow) {
      throw new WhatsAppServiceError("The WhatsApp connection selected for reconnection was not found.", 404);
    }
    const conflictingSameAgency = allMatches.find(
      (row) =>
        row.agency_id === options.agencyId &&
        row.id !== reconnectRow.id &&
        row.connection_status !== "disconnected",
    );
    if (conflictingSameAgency) {
      throw new WhatsAppServiceError(
        "This WhatsApp Business Account or phone number is already active in another connection for your agency.",
        409,
      );
    }
    targetConnection = reconnectRow as WhatsAppConnectionSafe;
  } else {
    const exactActiveSameAgency = allMatches.find(
      (row) =>
        row.agency_id === options.agencyId &&
        row.connection_status !== "disconnected" &&
        row.waba_id === verifiedAccount.wabaId &&
        row.phone_number_id === verifiedAccount.phoneNumberId,
    );
    if (exactActiveSameAgency) {
      targetConnection = exactActiveSameAgency;
    } else {
      const sameAgencyWabaConflict = allMatches.find(
        (row) =>
          row.agency_id === options.agencyId &&
          row.connection_status !== "disconnected" &&
          (row.waba_id === verifiedAccount.wabaId || row.phone_number_id === verifiedAccount.phoneNumberId),
      );
      if (sameAgencyWabaConflict) {
        throw new WhatsAppServiceError(
          "This WhatsApp Business Account is already connected in your workspace. Use Reconnect on that connection or connect a separate WABA.",
          409,
        );
      }
      targetConnection = allMatches.find(
        (row) =>
          row.agency_id === options.agencyId &&
          row.connection_status === "disconnected" &&
          row.waba_id === verifiedAccount.wabaId &&
          row.phone_number_id === verifiedAccount.phoneNumberId,
      );
    }
  }

  // Subscribe app to the WABA webhook using the verified access token.
  const webhookResult = await subscribeWabaWebhook({
    wabaId: verifiedAccount.wabaId,
    accessToken: tokenExchange.accessToken,
    config: serverConfig,
    fetchImpl: options.fetchImpl,
  });

  const connectionId = targetConnection?.id ?? randomUUID();
  const isReconnect = Boolean(targetConnection);

  // Check whether this agency already has an active primary connection.
  const { data: activeAgencyConnections, error: agencyConnsError } = await admin
    .from("whatsapp_connections")
    .select("id,is_primary,connection_status")
    .eq("agency_id", options.agencyId)
    .neq("connection_status", "disconnected");

  if (agencyConnsError) {
    throw new WhatsAppServiceError(`Unable to inspect existing agency connections: ${agencyConnsError.message}`, 500);
  }

  const hasOtherPrimary = (activeAgencyConnections || []).some(
    (row) => row.id !== connectionId && row.is_primary,
  );
  const isPrimary = targetConnection?.is_primary || !hasOtherPrimary;

  const encrypted = encryptWhatsAppToken(tokenExchange.accessToken, {
    aad: `${options.agencyId}:${connectionId}`,
  });

  const nowIso = new Date().toISOString();
  const writeValues = {
    agency_id: options.agencyId,
    provider: "meta_cloud" as const,
    is_primary: isPrimary,
    meta_business_id: input.businessId || "",
    waba_id: verifiedAccount.wabaId,
    phone_number_id: verifiedAccount.phoneNumberId,
    display_phone_number: verifiedAccount.displayPhoneNumber,
    verified_name: verifiedAccount.verifiedName || verifiedAccount.wabaName,
    encrypted_access_token: encrypted.ciphertext,
    token_key_version: encrypted.keyVersion,
    token_expires_at: tokenExchange.tokenExpiresAt,
    connection_status: "connected" as const,
    phone_number_status: verifiedAccount.phoneNumberStatus,
    quality_rating: verifiedAccount.qualityRating,
    messaging_limit_tier: verifiedAccount.messagingLimitTier,
    webhook_subscribed: webhookResult.subscribed,
    last_sync_at: nowIso,
    last_error: webhookResult.subscribed ? "" : webhookResult.error || "Webhook subscription pending.",
    connected_by: options.user.id,
    disconnected_by: null,
    disconnected_at: null,
  };

  let savedRow: Record<string, unknown> | null = null;
  if (targetConnection) {
    const { data, error } = await admin
      .from("whatsapp_connections")
      .update(writeValues)
      .eq("id", connectionId)
      .eq("agency_id", options.agencyId)
      .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
      .single();
    if (error) {
      throw new WhatsAppServiceError(`Unable to update WhatsApp connection: ${error.message}`, 500);
    }
    savedRow = data as unknown as Record<string, unknown>;
  } else {
    const { data, error } = await admin
      .from("whatsapp_connections")
      .insert({ id: connectionId, ...writeValues })
      .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
      .single();
    if (error) {
      throw new WhatsAppServiceError(`Unable to save WhatsApp connection: ${error.message}`, 500);
    }
    savedRow = data as unknown as Record<string, unknown>;
  }

  await writeWhatsAppAuditLog({
    agencyId: options.agencyId,
    actorId: options.user.id,
    actorRole: options.user.role,
    eventType: isReconnect ? "whatsapp.reconnected" : "whatsapp.connected",
    entityType: "whatsapp_connection",
    entityId: connectionId,
    metadata: {
      waba_id: verifiedAccount.wabaId,
      phone_number_id: verifiedAccount.phoneNumberId,
      display_phone_number: verifiedAccount.displayPhoneNumber,
      phone_number_status: verifiedAccount.phoneNumberStatus,
      quality_rating: verifiedAccount.qualityRating,
      webhook_subscribed: webhookResult.subscribed,
      signup_event: input.signupEvent,
      is_primary: isPrimary,
    },
  });

  return {
    connection: sanitizeWhatsAppConnection(savedRow),
    reconnected: isReconnect,
  };
}

export async function getWhatsAppIntegrationStatus(options: {
  user: User;
  agencyId: string;
  refresh?: boolean;
  fetchImpl?: MetaFetchLike;
}): Promise<WhatsAppStatusResponse> {
  const configStatus = getWhatsAppConfigStatus();
  const publicConfig = getWhatsAppPublicSignupConfig();
  const agencyFeatureEnabled = hasAgencyFeature(options.user, "whatsapp");
  const canManage = options.user.role === "agency_admin";

  const { globalEnabled, migrationMissing } = await resolveGlobalWhatsAppEnabled();
  if (migrationMissing) {
    return {
      migrationMissing: true,
      globalEnabled,
      agencyFeatureEnabled,
      canManage,
      configStatus,
      publicConfig,
      connections: [],
      auditLogs: [],
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: rows, error } = await admin
    .from("whatsapp_connections")
    .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
    .eq("agency_id", options.agencyId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingMigrationError(error.message)) {
      return {
        migrationMissing: true,
        globalEnabled,
        agencyFeatureEnabled,
        canManage,
        configStatus,
        publicConfig,
        connections: [],
        auditLogs: [],
      };
    }
    throw new WhatsAppServiceError(`Unable to load WhatsApp connections: ${error.message}`, 500);
  }

  let connections = ((rows || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection);

  if (options.refresh && canManage && configStatus.embeddedSignupReady) {
    const serverConfig = getWhatsAppServerConfig();
    const { data: secretRows } = await admin
      .from("whatsapp_connections")
      .select("id,provider,waba_id,phone_number_id,connection_status,encrypted_access_token")
      .eq("agency_id", options.agencyId)
      .neq("connection_status", "disconnected");

    const nowIso = new Date().toISOString();
    for (const secretRow of secretRows || []) {
      if (secretRow.provider !== "meta_cloud" || !secretRow.encrypted_access_token) continue;
      try {
        const token = decryptWhatsAppToken(secretRow.encrypted_access_token, {
          aad: `${options.agencyId}:${secretRow.id}`,
        });
        const health = await fetchConnectionHealth({
          wabaId: secretRow.waba_id,
          phoneNumberId: secretRow.phone_number_id,
          accessToken: token,
          config: serverConfig,
          fetchImpl: options.fetchImpl,
        });
        await admin
          .from("whatsapp_connections")
          .update({
            connection_status: health.connectionStatus,
            ...(health.displayPhoneNumber ? { display_phone_number: health.displayPhoneNumber } : {}),
            ...(health.verifiedName ? { verified_name: health.verifiedName } : {}),
            ...(health.phoneNumberStatus ? { phone_number_status: health.phoneNumberStatus } : {}),
            ...(health.qualityRating ? { quality_rating: health.qualityRating } : {}),
            ...(health.messagingLimitTier !== undefined
              ? { messaging_limit_tier: health.messagingLimitTier }
              : {}),
            ...(health.webhookSubscribed !== undefined
              ? { webhook_subscribed: health.webhookSubscribed }
              : {}),
            last_sync_at: nowIso,
            last_error: health.error || "",
          })
          .eq("id", secretRow.id)
          .eq("agency_id", options.agencyId);
      } catch (err) {
        await admin
          .from("whatsapp_connections")
          .update({
            connection_status: "error",
            last_sync_at: nowIso,
            last_error: err instanceof Error ? err.message.slice(0, 200) : "Unable to verify stored credential.",
          })
          .eq("id", secretRow.id)
          .eq("agency_id", options.agencyId);
      }
    }

    const { data: refreshedRows } = await admin
      .from("whatsapp_connections")
      .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
      .eq("agency_id", options.agencyId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: false });
    connections = ((refreshedRows || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection);
  }

  let auditLogs: WhatsAppAuditSummary[] = [];
  if (canManage) {
    const { data: auditRows } = await admin
      .from("whatsapp_audit_logs")
      .select("id,event_type,entity_type,entity_id,actor_role,metadata,created_at")
      .eq("agency_id", options.agencyId)
      .neq("event_type", "whatsapp.onboarding_consumed")
      .order("created_at", { ascending: false })
      .limit(10);
    auditLogs = (auditRows || []) as WhatsAppAuditSummary[];
  }

  return {
    migrationMissing: false,
    globalEnabled,
    agencyFeatureEnabled,
    canManage,
    configStatus,
    publicConfig,
    connections,
    auditLogs,
  };
}

export async function disconnectWhatsAppConnection(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
  fetchImpl?: MetaFetchLike;
}): Promise<{ disconnectedId: string; connections: WhatsAppConnectionSafe[] }> {
  checkRateLimit(options.agencyId, "disconnect");
  const parsed = disconnectPayloadSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Valid connection ID is required.", 400);
  }

  const { connectionId } = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: existing, error: fetchError } = await admin
    .from("whatsapp_connections")
    .select("id,agency_id,provider,waba_id,phone_number_id,connection_status,encrypted_access_token")
    .eq("id", connectionId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (fetchError) {
    throw new WhatsAppServiceError(`Unable to load WhatsApp connection: ${fetchError.message}`, 500);
  }
  if (!existing) {
    throw new WhatsAppServiceError("WhatsApp connection not found.", 404);
  }

  // Stop queued jobs & pause scheduled/queued campaigns strictly scoped to this connection & agency.
  await admin
    .from("whatsapp_job_queue")
    .update({ status: "cancelled", last_error: "WhatsApp connection disconnected" })
    .eq("agency_id", options.agencyId)
    .eq("connection_id", connectionId)
    .eq("status", "queued");

  await admin
    .from("whatsapp_campaigns")
    .update({ campaign_status: "paused" })
    .eq("agency_id", options.agencyId)
    .eq("connection_id", connectionId)
    .in("campaign_status", ["scheduled", "queued"]);

  // Best-effort unsubscribe from Meta webhooks if connection is Meta Cloud & server config/token are intact.
  let metaUnsubscribed = false;
  if (
    existing.provider === "meta_cloud" &&
    existing.encrypted_access_token &&
    getWhatsAppConfigStatus().embeddedSignupReady
  ) {
    try {
      const serverConfig = getWhatsAppServerConfig();
      const token = decryptWhatsAppToken(existing.encrypted_access_token, {
        aad: `${options.agencyId}:${connectionId}`,
      });
      const result = await unsubscribeWabaWebhook({
        wabaId: existing.waba_id,
        accessToken: token,
        config: serverConfig,
        fetchImpl: options.fetchImpl,
      });
      metaUnsubscribed = result.unsubscribed;
    } catch {
      // Never block disconnection if remote token decryption/revocation fails.
    }
  }

  const nowIso = new Date().toISOString();
  const { error: updateError } = await admin
    .from("whatsapp_connections")
    .update({
      connection_status: "disconnected",
      is_primary: false,
      webhook_subscribed: false,
      encrypted_access_token: "",
      encrypted_webhook_secret: "",
      token_expires_at: null,
      disconnected_by: options.user.id,
      disconnected_at: nowIso,
      last_error: "",
    })
    .eq("id", connectionId)
    .eq("agency_id", options.agencyId);

  if (updateError) {
    throw new WhatsAppServiceError(`Unable to disconnect WhatsApp account: ${updateError.message}`, 500);
  }

  // Promote another active connection for this agency if the primary connection was removed.
  const { data: remainingActive } = await admin
    .from("whatsapp_connections")
    .select("id,is_primary")
    .eq("agency_id", options.agencyId)
    .neq("connection_status", "disconnected")
    .order("created_at", { ascending: false });

  if (remainingActive && remainingActive.length > 0 && !remainingActive.some((row) => row.is_primary)) {
    await admin
      .from("whatsapp_connections")
      .update({ is_primary: true })
      .eq("id", remainingActive[0]!.id)
      .eq("agency_id", options.agencyId);
  }

  await writeWhatsAppAuditLog({
    agencyId: options.agencyId,
    actorId: options.user.id,
    actorRole: options.user.role,
    eventType: "whatsapp.disconnected",
    entityType: "whatsapp_connection",
    entityId: connectionId,
    metadata: {
      waba_id: existing.waba_id,
      phone_number_id: existing.phone_number_id,
      meta_unsubscribed: metaUnsubscribed,
    },
  });

  const { data: updatedRows } = await admin
    .from("whatsapp_connections")
    .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
    .eq("agency_id", options.agencyId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: false });

  return {
    disconnectedId: connectionId,
    connections: ((updatedRows || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection),
  };
}

export async function setPrimaryWhatsAppConnection(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<{ connections: WhatsAppConnectionSafe[] }> {
  const parsed = setPrimaryPayloadSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Valid connection ID is required.", 400);
  }
  const { connectionId } = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: target, error: targetError } = await admin
    .from("whatsapp_connections")
    .select("id,agency_id,connection_status")
    .eq("id", connectionId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (targetError) {
    throw new WhatsAppServiceError(`Unable to update primary WhatsApp connection: ${targetError.message}`, 500);
  }
  if (!target || target.connection_status === "disconnected") {
    throw new WhatsAppServiceError("Active WhatsApp connection not found.", 404);
  }

  await admin
    .from("whatsapp_connections")
    .update({ is_primary: false })
    .eq("agency_id", options.agencyId)
    .neq("id", connectionId)
    .eq("is_primary", true);

  const { error: setError } = await admin
    .from("whatsapp_connections")
    .update({ is_primary: true })
    .eq("id", connectionId)
    .eq("agency_id", options.agencyId);

  if (setError) {
    throw new WhatsAppServiceError(`Unable to set primary WhatsApp connection: ${setError.message}`, 500);
  }

  await writeWhatsAppAuditLog({
    agencyId: options.agencyId,
    actorId: options.user.id,
    actorRole: options.user.role,
    eventType: "whatsapp.primary_changed",
    entityType: "whatsapp_connection",
    entityId: connectionId,
  });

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
