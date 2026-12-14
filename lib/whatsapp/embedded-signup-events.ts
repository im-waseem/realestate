export const EMBEDDED_SIGNUP_TERMINAL_EVENTS = [
  "FINISH",
  "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
  "FINISH_ONLY_WABA",
  "CANCEL",
  "ERROR",
] as const;

export type EmbeddedSignupEventName = (typeof EMBEDDED_SIGNUP_TERMINAL_EVENTS)[number];

export type ParsedEmbeddedSignupEvent = {
  type: "WA_EMBEDDED_SIGNUP";
  event: EmbeddedSignupEventName | string;
  wabaId: string;
  phoneNumberId: string;
  businessId: string;
  currentStep: string;
  errorMessage: string;
  presentDataKeys: string[];
};

export type EmbeddedSignupDiagnosticPayload = {
  eventType: "WA_EMBEDDED_SIGNUP" | "FB_LOGIN";
  eventName: string;
  hasWabaId: boolean;
  hasPhoneNumberId: boolean;
  hasBusinessId: boolean;
  currentStep?: string;
  presentDataKeys?: string[];
};

const TRUSTED_META_ORIGIN_HOSTS = new Set([
  "facebook.com",
  "www.facebook.com",
  "web.facebook.com",
  "business.facebook.com",
  "m.facebook.com",
]);

/**
 * Strictly validate Meta popup postMessage origins (HTTPS + exact Meta Facebook hostnames).
 */
export function isTrustedMetaOrigin(origin: string): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" && TRUSTED_META_ORIGIN_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function firstStringValue(...candidates: unknown[]): string {
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
    if (Array.isArray(candidate)) {
      for (const item of candidate) {
        if (typeof item === "string" && item.trim().length > 0) {
          return item.trim();
        }
      }
    }
  }
  return "";
}

function collectSafeDataKeys(nested: Record<string, unknown>): string[] {
  return Object.keys(nested)
    .filter(
      (key) =>
        /^[A-Za-z0-9_]{1,40}$/.test(key) &&
        !/(code|token|secret|password|auth)/i.test(key) &&
        nested[key] !== undefined &&
        nested[key] !== null &&
        nested[key] !== "",
    )
    .sort()
    .slice(0, 20);
}

/**
 * Safely parse a window.message payload emitted by Meta Embedded Signup v4 without
 * mutating, forwarding, or logging any OAuth codes, tokens, or secrets.
 */
export function parseEmbeddedSignupMessage(data: unknown): ParsedEmbeddedSignupEvent | null {
  let raw: unknown = data;
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (!trimmed.startsWith("{")) return null;
    try {
      raw = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  if (record.type !== "WA_EMBEDDED_SIGNUP") {
    return null;
  }

  const eventName = typeof record.event === "string" ? record.event.trim() : "";
  if (!eventName) {
    return null;
  }

  const nested =
    record.data && typeof record.data === "object" && !Array.isArray(record.data)
      ? (record.data as Record<string, unknown>)
      : {};

  return {
    type: "WA_EMBEDDED_SIGNUP",
    event: eventName,
    wabaId: firstStringValue(
      nested.waba_id,
      nested.wabaId,
      nested.messaging_account_id,
      nested.messaging_account_ids,
      nested.waba_ids,
    ),
    phoneNumberId: firstStringValue(
      nested.phone_number_id,
      nested.phoneNumberId,
      nested.phone_number_ids,
    ),
    businessId: firstStringValue(
      nested.business_id,
      nested.businessId,
      nested.business_ids,
    ),
    currentStep: firstStringValue(nested.current_step, nested.currentStep),
    errorMessage: firstStringValue(nested.error_message, nested.errorMessage),
    presentDataKeys: collectSafeDataKeys(nested),
  };
}

/**
 * Build a stable deduplication key so repeated identical postMessage events from the
 * same Meta popup session are ignored safely.
 */
export function buildEmbeddedSignupEventKey(
  onboardingState: string,
  parsed: ParsedEmbeddedSignupEvent,
): string {
  return [
    onboardingState.slice(0, 24),
    parsed.event,
    parsed.wabaId,
    parsed.phoneNumberId,
    parsed.currentStep,
  ].join(":");
}

/**
 * Produce a safe diagnostic record containing only presence flags and event names —
 * never OAuth authorization codes, access tokens, or secrets.
 */
export function buildSafeSignupDiagnostic(
  parsed: Pick<
    ParsedEmbeddedSignupEvent,
    "type" | "event" | "wabaId" | "phoneNumberId" | "businessId" | "currentStep"
  > & { presentDataKeys?: string[] },
): EmbeddedSignupDiagnosticPayload {
  return {
    eventType: parsed.type,
    eventName: parsed.event,
    hasWabaId: parsed.wabaId.length > 0,
    hasPhoneNumberId: parsed.phoneNumberId.length > 0,
    hasBusinessId: parsed.businessId.length > 0,
    ...(parsed.currentStep ? { currentStep: parsed.currentStep.slice(0, 80) } : {}),
    ...(parsed.presentDataKeys && parsed.presentDataKeys.length > 0
      ? { presentDataKeys: parsed.presentDataKeys }
      : {}),
  };
}

export const LOGIN_CANCELLED_MESSAGE =
  "Facebook login was cancelled before completing WhatsApp Business authorization. Confirm popup permissions and retry Connect with Meta.";

export const MISSING_FINISH_EVENT_ERROR =
  "Meta login succeeded, but WhatsApp account selection was not completed.";

export const MISSING_WABA_ON_FINISH_ERROR =
  "Meta Embedded Signup finished without a WhatsApp Business Account ID. Verify your Meta Login for Business configuration uses WhatsApp Embedded Signup with WhatsApp Cloud API, WhatsApp accounts asset access, and whatsapp_business_management + whatsapp_business_messaging permissions, then retry Connect with Meta.";

export const MISSING_PHONE_ON_FINISH_ERROR =
  "Your WhatsApp Business Account was selected, but no WhatsApp Phone Number ID was completed. Add or verify a business phone number in Meta WhatsApp Manager and retry Connect with Meta.";
