import "server-only";
import type { WhatsAppServerConfig } from "./config";

export type MetaFetchLike = typeof fetch;

export class MetaGraphApiError extends Error {
  readonly status: number;
  readonly metaCode?: number;
  readonly metaSubcode?: number;

  constructor(
    message: string,
    status = 502,
    options: { metaCode?: number; metaSubcode?: number } = {},
  ) {
    super(message);
    this.name = "MetaGraphApiError";
    this.status = status;
    this.metaCode = options.metaCode;
    this.metaSubcode = options.metaSubcode;
  }
}

type MetaErrorPayload = {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
  };
};

type MetaAccessTokenPayload = MetaErrorPayload & {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
};

type MetaWabaPayload = MetaErrorPayload & {
  id?: string;
  name?: string;
  currency?: string;
  timezone_id?: string;
  account_review_status?: string;
  business_verification_status?: string;
  ownership_type?: string;
};

type MetaPhoneNumberRecord = {
  id?: string;
  display_phone_number?: string;
  verified_name?: string;
  quality_rating?: string;
  status?: string;
  code_verification_status?: string;
  name_status?: string;
  messaging_limit_tier?: string;
  platform_type?: string;
};

type MetaPhoneNumbersListPayload = MetaErrorPayload & {
  data?: MetaPhoneNumberRecord[];
  paging?: { next?: string };
};

type MetaDebugTokenPayload = MetaErrorPayload & {
  data?: {
    is_valid?: boolean;
    granular_scopes?: Array<{
      scope?: string;
      target_ids?: string[];
    }>;
  };
};

type MetaMeBusinessesPayload = MetaErrorPayload & {
  businesses?: {
    data?: Array<{
      id?: string;
      owned_whatsapp_business_accounts?: { data?: Array<{ id?: string }> };
      client_whatsapp_business_accounts?: { data?: Array<{ id?: string }> };
    }>;
  };
};

type MetaSubscribedAppsPayload = MetaErrorPayload & {
  success?: boolean;
  data?: Array<{ whatsapp_business_api_data?: { id?: string; name?: string } }>;
};

export type VerifiedMetaWhatsAppAccount = {
  wabaId: string;
  wabaName: string;
  accountReviewStatus: string;
  businessVerificationStatus: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  verifiedName: string;
  phoneNumberStatus: string;
  qualityRating: string;
  messagingLimitTier: string;
  codeVerificationStatus: string;
  nameStatus: string;
};

const GRAPH_BASE_URL = "https://graph.facebook.com";

function sanitizeMetaErrorMessage(message: string | undefined, fallback: string) {
  if (!message) return fallback;
  // Never echo potential bearer tokens or secrets from third-party error strings.
  return message.replace(/EAA[A-Za-z0-9_-]{16,}/g, "[redacted-token]").slice(0, 260);
}

async function parseMetaJson<T extends MetaErrorPayload>(
  response: Response,
  fallbackError: string,
): Promise<T> {
  let payload: T;
  try {
    payload = (await response.json()) as T;
  } catch {
    throw new MetaGraphApiError(
      `${fallbackError} (HTTP ${response.status}).`,
      response.status >= 400 && response.status < 500 ? 400 : 502,
    );
  }

  if (!response.ok || payload?.error) {
    const code = payload?.error?.code;
    const subcode = payload?.error?.error_subcode;
    const mappedStatus =
      response.status === 401 || code === 190
        ? 401
        : response.status === 403 || code === 10 || (code !== undefined && code >= 200 && code < 300)
          ? 403
          : response.status >= 400 && response.status < 500
            ? 400
            : 502;
    throw new MetaGraphApiError(
      sanitizeMetaErrorMessage(payload?.error?.message, fallbackError),
      mappedStatus,
      { metaCode: code, metaSubcode: subcode },
    );
  }

  return payload;
}

/**
 * Exchange a Meta Embedded Signup v4 authorization code from `FB.login` (`response_type: "code"`)
 * for a Business Integration access token on the server.
 * Note: For JS SDK `FB.login` codes, `redirect_uri` is intentionally omitted per Meta v4 docs
 * to avoid subcode 36008 mismatch errors.
 */
export async function exchangeEmbeddedSignupCode(options: {
  code: string;
  config: WhatsAppServerConfig;
  fetchImpl?: MetaFetchLike;
}): Promise<{ accessToken: string; tokenExpiresAt: string | null }> {
  const fetchFn = options.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    client_id: options.config.appId,
    client_secret: options.config.appSecret,
    code: options.code,
  });

  const response = await fetchFn(
    `${GRAPH_BASE_URL}/${options.config.graphApiVersion}/oauth/access_token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      cache: "no-store",
    },
  );

  const data = await parseMetaJson<MetaAccessTokenPayload>(
    response,
    "Meta rejected the WhatsApp authorization code exchange.",
  );

  const accessToken = data.access_token?.trim();
  if (!accessToken) {
    throw new MetaGraphApiError("Meta did not return a WhatsApp access token.", 502);
  }

  const expiresIn =
    typeof data.expires_in === "number" && Number.isFinite(data.expires_in) && data.expires_in > 0
      ? data.expires_in
      : null;

  return {
    accessToken,
    tokenExpiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
  };
}

/**
 * Fallback discovery when Meta Embedded Signup completes with an OAuth authorization code
 * (`FB.login` `authResponse.code`) but omits `waba_id` from client-side `WA_EMBEDDED_SIGNUP`
 * `postMessage` events. Uses `/debug_token` `granular_scopes` and `/me?fields=businesses{...}`
 * per Meta Embedded Signup v4 guidelines.
 */
export async function resolveWabaIdFromToken(options: {
  accessToken: string;
  config: WhatsAppServerConfig;
  fetchImpl?: MetaFetchLike;
}): Promise<string> {
  const fetchFn = options.fetchImpl ?? fetch;
  const base = `${GRAPH_BASE_URL}/${options.config.graphApiVersion}`;
  const appToken = `${options.config.appId}|${options.config.appSecret}`;

  try {
    const debugRes = await fetchFn(
      `${base}/debug_token?input_token=${encodeURIComponent(options.accessToken)}&access_token=${encodeURIComponent(appToken)}`,
      { headers: { Accept: "application/json" }, cache: "no-store" },
    );
    if (debugRes.ok) {
      const debugPayload = (await debugRes.json()) as MetaDebugTokenPayload;
      const scopes = debugPayload.data?.granular_scopes || [];
      for (const scopeName of ["whatsapp_business_management", "whatsapp_business_messaging"]) {
        const match = scopes.find(
          (entry) => entry.scope === scopeName && Array.isArray(entry.target_ids) && entry.target_ids.length > 0,
        );
        const targetId = match?.target_ids?.find((id) => typeof id === "string" && id.trim().length > 0);
        if (targetId) return targetId.trim();
      }
    }
  } catch {
    // Fall through to /me lookup.
  }

  try {
    const meRes = await fetchFn(
      `${base}/me?fields=${encodeURIComponent("businesses{owned_whatsapp_business_accounts{id},client_whatsapp_business_accounts{id}}")}`,
      {
        headers: {
          Authorization: `Bearer ${options.accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
      },
    );
    if (meRes.ok) {
      const mePayload = (await meRes.json()) as MetaMeBusinessesPayload;
      for (const biz of mePayload.businesses?.data || []) {
        const ownedId = biz.owned_whatsapp_business_accounts?.data?.[0]?.id;
        if (ownedId) return ownedId.trim();
        const clientId = biz.client_whatsapp_business_accounts?.data?.[0]?.id;
        if (clientId) return clientId.trim();
      }
    }
  } catch {
    // Fall through to structured error.
  }

  throw new MetaGraphApiError(
    "Meta authorized login, but no WhatsApp Business Account ID was shared. In the Connect with Meta popup, select or create a WhatsApp Business Account and grant whatsapp_business_management & whatsapp_business_messaging permissions.",
    400,
  );
}

/**
 * Verify that the authorized token can access the supplied WABA ID and that the
 * supplied (or primary) phone_number_id belongs to that WABA on Meta Graph API.
 */
export async function verifyWabaAndPhoneOwnership(options: {
  wabaId: string;
  phoneNumberId?: string;
  accessToken: string;
  config: WhatsAppServerConfig;
  fetchImpl?: MetaFetchLike;
}): Promise<VerifiedMetaWhatsAppAccount> {
  const fetchFn = options.fetchImpl ?? fetch;
  const headers = {
    Authorization: `Bearer ${options.accessToken}`,
    Accept: "application/json",
  };
  const base = `${GRAPH_BASE_URL}/${options.config.graphApiVersion}`;

  const wabaRes = await fetchFn(
    `${base}/${encodeURIComponent(options.wabaId)}?fields=id,name,currency,timezone_id,account_review_status,business_verification_status,ownership_type`,
    { headers, cache: "no-store" },
  );
  const waba = await parseMetaJson<MetaWabaPayload>(
    wabaRes,
    "Unable to verify WhatsApp Business Account ownership with Meta.",
  );

  if (!waba.id || waba.id !== options.wabaId) {
    throw new MetaGraphApiError(
      "Meta returned an unexpected WhatsApp Business Account identifier.",
      403,
    );
  }

  let matchedPhone: MetaPhoneNumberRecord | undefined;
  let firstPhone: MetaPhoneNumberRecord | undefined;
  let nextUrl: string | undefined =
    `${base}/${encodeURIComponent(options.wabaId)}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,status,code_verification_status,name_status,messaging_limit_tier,platform_type&limit=100`;

  for (let page = 0; page < 5 && nextUrl; page += 1) {
    const phonesRes: Response = await fetchFn(nextUrl, { headers, cache: "no-store" });
    const phonesData: MetaPhoneNumbersListPayload = await parseMetaJson<MetaPhoneNumbersListPayload>(
      phonesRes,
      "Unable to inspect WhatsApp phone numbers under the authorized WABA.",
    );
    const entries = phonesData.data || [];
    if (!firstPhone && entries.length > 0) {
      firstPhone = entries[0];
    }
    if (options.phoneNumberId) {
      matchedPhone = entries.find((entry) => entry.id === options.phoneNumberId);
      if (matchedPhone) break;
    } else if (firstPhone) {
      matchedPhone = firstPhone;
      break;
    }
    nextUrl = phonesData.paging?.next;
  }

  if (!matchedPhone?.id) {
    throw new MetaGraphApiError(
      options.phoneNumberId
        ? "The selected WhatsApp phone number does not belong to the authorized WhatsApp Business Account."
        : "Your WhatsApp Business Account was authorized, but it does not have any WhatsApp phone number registered yet. Add a phone number in Meta WhatsApp Manager and reconnect.",
      403,
    );
  }

  return {
    wabaId: waba.id,
    wabaName: (waba.name || "").slice(0, 150),
    accountReviewStatus: (waba.account_review_status || "unknown").slice(0, 40),
    businessVerificationStatus: (waba.business_verification_status || "unknown").slice(0, 40),
    phoneNumberId: matchedPhone.id,
    displayPhoneNumber: (matchedPhone.display_phone_number || "").slice(0, 40),
    verifiedName: (matchedPhone.verified_name || "").slice(0, 150),
    phoneNumberStatus: (matchedPhone.status || "unknown").toLowerCase().slice(0, 40),
    qualityRating: (matchedPhone.quality_rating || "unknown").toLowerCase().slice(0, 40),
    messagingLimitTier: (matchedPhone.messaging_limit_tier || "").slice(0, 64),
    codeVerificationStatus: (matchedPhone.code_verification_status || "").slice(0, 40),
    nameStatus: (matchedPhone.name_status || "").slice(0, 40),
  };
}

/**
 * Subscribe NammaBhoomi's Meta App to receive webhook notifications for an agency's WABA.
 */
export async function subscribeWabaWebhook(options: {
  wabaId: string;
  accessToken: string;
  config: WhatsAppServerConfig;
  fetchImpl?: MetaFetchLike;
}): Promise<{ subscribed: boolean; error?: string }> {
  const fetchFn = options.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(
      `${GRAPH_BASE_URL}/${options.config.graphApiVersion}/${encodeURIComponent(options.wabaId)}/subscribed_apps`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
      },
    );
    const payload = await parseMetaJson<MetaSubscribedAppsPayload>(
      res,
      "Unable to subscribe this WABA to NammaBhoomi webhooks.",
    );
    return { subscribed: payload.success === true };
  } catch (error) {
    return {
      subscribed: false,
      error: error instanceof Error ? error.message : "Webhook subscription failed.",
    };
  }
}

/**
 * Best-effort webhook unsubscription during agency disconnection.
 */
export async function unsubscribeWabaWebhook(options: {
  wabaId: string;
  accessToken: string;
  config: WhatsAppServerConfig;
  fetchImpl?: MetaFetchLike;
}): Promise<{ unsubscribed: boolean; error?: string }> {
  const fetchFn = options.fetchImpl ?? fetch;
  try {
    const res = await fetchFn(
      `${GRAPH_BASE_URL}/${options.config.graphApiVersion}/${encodeURIComponent(options.wabaId)}/subscribed_apps`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${options.accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
      },
    );
    const payload = await parseMetaJson<MetaSubscribedAppsPayload>(
      res,
      "Unable to unsubscribe this WABA from webhooks.",
    );
    return { unsubscribed: payload.success === true };
  } catch (error) {
    return {
      unsubscribed: false,
      error: error instanceof Error ? error.message : "Webhook unsubscription failed.",
    };
  }
}

/**
 * Refresh live phone readiness, quality rating, webhook subscription, and token validity
 * from Meta Graph API for an existing agency connection.
 */
export async function fetchConnectionHealth(options: {
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
  config: WhatsAppServerConfig;
  fetchImpl?: MetaFetchLike;
}): Promise<{
  connectionStatus: "connected" | "permission_revoked" | "token_expired" | "error";
  displayPhoneNumber?: string;
  verifiedName?: string;
  phoneNumberStatus?: string;
  qualityRating?: string;
  messagingLimitTier?: string;
  webhookSubscribed?: boolean;
  error?: string;
}> {
  const fetchFn = options.fetchImpl ?? fetch;
  const headers = {
    Authorization: `Bearer ${options.accessToken}`,
    Accept: "application/json",
  };
  const base = `${GRAPH_BASE_URL}/${options.config.graphApiVersion}`;

  try {
    const [phoneRes, subscribedRes] = await Promise.all([
      fetchFn(
        `${base}/${encodeURIComponent(options.phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating,status,messaging_limit_tier`,
        { headers, cache: "no-store" },
      ),
      fetchFn(
        `${base}/${encodeURIComponent(options.wabaId)}/subscribed_apps`,
        { headers, cache: "no-store" },
      ),
    ]);

    const phone = await parseMetaJson<MetaPhoneNumberRecord & MetaErrorPayload>(
      phoneRes,
      "Unable to refresh WhatsApp phone number health.",
    );
    const subscribed = await parseMetaJson<MetaSubscribedAppsPayload>(
      subscribedRes,
      "Unable to inspect WABA webhook subscription.",
    );

    const hasAppSubscription = Array.isArray(subscribed.data)
      ? subscribed.data.some((item) => {
          const subscribedAppId = item?.whatsapp_business_api_data?.id;
          return !subscribedAppId || subscribedAppId === options.config.appId;
        }) && subscribed.data.length > 0
      : Boolean(subscribed.success);

    return {
      connectionStatus: "connected",
      displayPhoneNumber: phone.display_phone_number?.slice(0, 40),
      verifiedName: phone.verified_name?.slice(0, 150),
      phoneNumberStatus: phone.status?.toLowerCase().slice(0, 40) || "unknown",
      qualityRating: phone.quality_rating?.toLowerCase().slice(0, 40) || "unknown",
      messagingLimitTier: phone.messaging_limit_tier?.slice(0, 64) || "",
      webhookSubscribed: hasAppSubscription,
    };
  } catch (error) {
    if (error instanceof MetaGraphApiError) {
      if (error.metaCode === 190 || error.status === 401) {
        return { connectionStatus: "token_expired", error: error.message };
      }
      if (error.status === 403 || error.metaCode === 10 || error.metaCode === 200) {
        return { connectionStatus: "permission_revoked", error: error.message };
      }
      return { connectionStatus: "error", error: error.message };
    }
    return {
      connectionStatus: "error",
      error: error instanceof Error ? error.message : "Health check failed.",
    };
  }
}

export type MetaTemplateSummary = {
  metaTemplateId: string;
  templateName: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  language: string;
  components: Record<string, unknown>[];
  approvalStatus:
    | "APPROVED"
    | "PENDING"
    | "REJECTED"
    | "PAUSED"
    | "DISABLED"
    | "IN_APPEAL"
    | "LIMIT_EXCEEDED"
    | "DELETED";
  rejectionReason: string;
};

type MetaTemplatesListPayload = MetaErrorPayload & {
  data?: Array<{
    id?: string;
    name?: string;
    category?: string;
    language?: string;
    status?: string;
    rejected_reason?: string;
    components?: Record<string, unknown>[];
  }>;
  paging?: { next?: string };
};

type MetaCreateTemplatePayload = MetaErrorPayload & {
  id?: string;
  status?: string;
  category?: string;
};

function mapMetaTemplateStatus(raw: string | undefined): MetaTemplateSummary["approvalStatus"] {
  const upper = (raw || "").trim().toUpperCase();
  if (upper === "APPROVED") return "APPROVED";
  if (upper === "REJECTED") return "REJECTED";
  if (upper === "PAUSED" || upper === "FLAGGED") return "PAUSED";
  if (upper === "DISABLED") return "DISABLED";
  if (upper === "IN_APPEAL") return "IN_APPEAL";
  if (upper === "LIMIT_EXCEEDED") return "LIMIT_EXCEEDED";
  if (upper === "DELETED" || upper === "ARCHIVED") return "DELETED";
  return "PENDING";
}

function mapMetaTemplateCategory(raw: string | undefined): MetaTemplateSummary["category"] {
  const upper = (raw || "").trim().toUpperCase();
  if (upper === "UTILITY") return "UTILITY";
  if (upper === "AUTHENTICATION") return "AUTHENTICATION";
  return "MARKETING";
}

/**
 * Fetch WhatsApp Business message templates belonging to a single WABA via Graph API.
 */
export async function fetchWabaTemplates(options: {
  wabaId: string;
  accessToken: string;
  config: WhatsAppServerConfig;
  fetchImpl?: MetaFetchLike;
}): Promise<MetaTemplateSummary[]> {
  const fetchFn = options.fetchImpl ?? fetch;
  const headers = {
    Authorization: `Bearer ${options.accessToken}`,
    Accept: "application/json",
  };
  let nextUrl: string | undefined =
    `${GRAPH_BASE_URL}/${options.config.graphApiVersion}/${encodeURIComponent(options.wabaId)}/message_templates?fields=id,name,category,language,status,rejected_reason,components&limit=100`;

  const collected: MetaTemplateSummary[] = [];
  for (let page = 0; page < 5 && nextUrl; page += 1) {
    const res: Response = await fetchFn(nextUrl, { headers, cache: "no-store" });
    const data: MetaTemplatesListPayload = await parseMetaJson<MetaTemplatesListPayload>(
      res,
      "Unable to fetch message templates from Meta.",
    );

    for (const row of data.data || []) {
      const name = (row.name || "").trim();
      if (!name) continue;
      collected.push({
        metaTemplateId: String(row.id || "").slice(0, 128),
        templateName: name.slice(0, 512),
        category: mapMetaTemplateCategory(row.category),
        language: (row.language || "en").trim().slice(0, 20),
        components: Array.isArray(row.components) ? row.components : [],
        approvalStatus: mapMetaTemplateStatus(row.status),
        rejectionReason: String(row.rejected_reason || "").slice(0, 1000),
      });
    }

    nextUrl = data.paging?.next;
  }

  return collected;
}

/**
 * Submit a new WhatsApp message template for Meta review on the agency's WABA.
 * Never assumes approval — persists Meta's actual returned status (defaulting to PENDING).
 */
export async function createWabaTemplate(options: {
  wabaId: string;
  accessToken: string;
  config: WhatsAppServerConfig;
  payload: {
    name: string;
    category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
    language: string;
    components: Record<string, unknown>[];
  };
  fetchImpl?: MetaFetchLike;
}): Promise<{ metaTemplateId: string; approvalStatus: MetaTemplateSummary["approvalStatus"] }> {
  const fetchFn = options.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${GRAPH_BASE_URL}/${options.config.graphApiVersion}/${encodeURIComponent(options.wabaId)}/message_templates`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(options.payload),
      cache: "no-store",
    },
  );

  const data = await parseMetaJson<MetaCreateTemplatePayload>(
    res,
    "Meta rejected the message template submission.",
  );

  return {
    metaTemplateId: String(data.id || "").slice(0, 128),
    approvalStatus: mapMetaTemplateStatus(data.status),
  };
}

type MetaSendMessagePayload = MetaErrorPayload & {
  messages?: Array<{ id?: string }>;
};

/**
 * Send a free-form WhatsApp text message within the 24-hour customer service window.
 */
export async function sendWhatsAppTextMessage(options: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  text: string;
  config: Pick<WhatsAppServerConfig, "graphApiVersion">;
  fetchImpl?: MetaFetchLike;
}): Promise<{ metaMessageId: string }> {
  const fetchFn = options.fetchImpl ?? fetch;
  const to = options.toPhone.replace(/^\+/, "").trim();
  const res = await fetchFn(
    `${GRAPH_BASE_URL}/${options.config.graphApiVersion}/${encodeURIComponent(options.phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body: options.text },
      }),
      cache: "no-store",
    },
  );

  const data = await parseMetaJson<MetaSendMessagePayload>(
    res,
    "Meta rejected the outbound WhatsApp text message.",
  );
  const metaMessageId = String(data.messages?.[0]?.id || "").trim();
  if (!metaMessageId) {
    throw new MetaGraphApiError("Meta did not return a WhatsApp message ID.", 502);
  }
  return { metaMessageId };
}

/**
 * Send a pre-approved Meta WhatsApp template message (valid outside the 24-hour window with consent).
 */
export async function sendWhatsAppTemplateMessage(options: {
  phoneNumberId: string;
  accessToken: string;
  toPhone: string;
  templateName: string;
  languageCode: string;
  components?: Record<string, unknown>[];
  config: Pick<WhatsAppServerConfig, "graphApiVersion">;
  fetchImpl?: MetaFetchLike;
}): Promise<{ metaMessageId: string }> {
  const fetchFn = options.fetchImpl ?? fetch;
  const to = options.toPhone.replace(/^\+/, "").trim();
  const res = await fetchFn(
    `${GRAPH_BASE_URL}/${options.config.graphApiVersion}/${encodeURIComponent(options.phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "template",
        template: {
          name: options.templateName,
          language: { code: options.languageCode },
          ...(options.components?.length ? { components: options.components } : {}),
        },
      }),
      cache: "no-store",
    },
  );

  const data = await parseMetaJson<MetaSendMessagePayload>(
    res,
    "Meta rejected the outbound WhatsApp template message.",
  );
  const metaMessageId = String(data.messages?.[0]?.id || "").trim();
  if (!metaMessageId) {
    throw new MetaGraphApiError("Meta did not return a WhatsApp message ID.", 502);
  }
  return { metaMessageId };
}
