import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { contactHasValidConsent } from "./contacts";
import type {
  ContactLatestConsentMap,
  WhatsAppConsentPurpose,
  WhatsAppConsentStatus,
  WhatsAppContact,
} from "./types";

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const MAX_WHATSAPP_TEXT_LENGTH = 4096;

export type WhatsAppOutboundPolicyResult =
  | { allowed: true }
  | { allowed: false; reason: string };

/**
 * Meta WhatsApp Cloud API permits free-form text replies only within 24 hours
 * of the customer's most recent inbound message.
 */
export function isWithin24HourWindow(
  lastInboundAt: string | Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastInboundAt) return false;
  const inboundTime = lastInboundAt instanceof Date ? lastInboundAt.getTime() : Date.parse(lastInboundAt);
  if (!Number.isFinite(inboundTime)) return false;
  const elapsed = now.getTime() - inboundTime;
  return elapsed >= 0 && elapsed <= TWENTY_FOUR_HOURS_MS;
}

/**
 * Validate AI-generated WhatsApp text before queuing outbound delivery.
 * Blocks empty messages, oversized payloads, leaked credential tokens, and internal delimiters.
 */
export function validateAiWhatsAppReplyText(rawText: string): {
  valid: boolean;
  text: string;
  reason?: string;
} {
  const cleaned = rawText
    .replace(/<\/?(?:untrusted_customer_message|retrieved_agency_knowledge|retrieved_customer_memory)>/gi, "")
    .trim();

  if (!cleaned) {
    return { valid: false, text: "", reason: "empty_ai_reply" };
  }
  if (/\b(sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9_-]{16,})\b/.test(cleaned)) {
    return { valid: false, text: "", reason: "suspected_secret_leak" };
  }

  const bounded =
    cleaned.length > MAX_WHATSAPP_TEXT_LENGTH
      ? `${cleaned.slice(0, MAX_WHATSAPP_TEXT_LENGTH - 3).trimEnd()}...`
      : cleaned;

  return { valid: true, text: bounded };
}

/**
 * Enforce Meta & NammaBhoomi WhatsApp outbound compliance before enqueueing/sending:
 * - Global & agency WhatsApp enabled
 * - Contact not opted out
 * - Free-form text requires active 24h customer service window
 * - Template messages require APPROVED Meta template + granted consent for the purpose
 */
export async function evaluateWhatsAppOutboundPolicy(options: {
  agencyId: string;
  contact: Pick<WhatsAppContact, "id" | "opted_out" | "last_inbound_at">;
  messageKind: "text" | "template";
  templateName?: string;
  templateLanguage?: string;
  consentPurpose?: WhatsAppConsentPurpose;
  now?: Date;
}): Promise<WhatsAppOutboundPolicyResult> {
  if (options.contact.opted_out) {
    return { allowed: false, reason: "contact_opted_out" };
  }

  const admin = createSupabaseAdminClient();
  const { data: waEnabled, error: waErr } = await admin.rpc("realty_whatsapp_enabled", {
    target_agency_id: options.agencyId,
  });
  if (waErr || waEnabled !== true) {
    return { allowed: false, reason: "whatsapp_disabled_for_agency" };
  }

  if (options.messageKind === "text") {
    if (!isWithin24HourWindow(options.contact.last_inbound_at, options.now)) {
      return { allowed: false, reason: "24h_window_expired_template_required" };
    }
    return { allowed: true };
  }

  const tplName = (options.templateName || "").trim();
  const tplLang = (options.templateLanguage || "en").trim();
  if (!tplName) {
    return { allowed: false, reason: "missing_template_name" };
  }

  const { data: templateRow } = await admin
    .from("whatsapp_templates")
    .select("id,approval_status")
    .eq("agency_id", options.agencyId)
    .eq("template_name", tplName)
    .eq("language", tplLang)
    .eq("approval_status", "APPROVED")
    .maybeSingle();

  if (!templateRow) {
    return { allowed: false, reason: "template_not_approved" };
  }

  const purpose: WhatsAppConsentPurpose = options.consentPurpose ?? "service_updates";
  const { data: consentRows } = await admin
    .from("whatsapp_contact_consents")
    .select("purpose,consent_status,consent_source,consent_text_version,consent_timestamp,revoked_at,evidence_reference")
    .eq("agency_id", options.agencyId)
    .eq("contact_id", options.contact.id)
    .eq("purpose", purpose)
    .order("consent_timestamp", { ascending: false })
    .limit(1);

  const latest = consentRows?.[0];
  const consentMap: ContactLatestConsentMap = {
    property_marketing: { consent_status: "none", consent_source: "", consent_text_version: "", consent_timestamp: null, revoked_at: null, evidence_reference: "" },
    new_property_alerts: { consent_status: "none", consent_source: "", consent_text_version: "", consent_timestamp: null, revoked_at: null, evidence_reference: "" },
    appointment_notifications: { consent_status: "none", consent_source: "", consent_text_version: "", consent_timestamp: null, revoked_at: null, evidence_reference: "" },
    service_updates: { consent_status: "none", consent_source: "", consent_text_version: "", consent_timestamp: null, revoked_at: null, evidence_reference: "" },
  };
  if (latest) {
    consentMap[purpose] = {
      consent_status: latest.consent_status as WhatsAppConsentStatus,
      consent_source: String(latest.consent_source || ""),
      consent_text_version: String(latest.consent_text_version || ""),
      consent_timestamp: latest.consent_timestamp ? String(latest.consent_timestamp) : null,
      revoked_at: latest.revoked_at ? String(latest.revoked_at) : null,
      evidence_reference: String(latest.evidence_reference || ""),
    };
  }

  if (!contactHasValidConsent(options.contact, consentMap, purpose)) {
    return { allowed: false, reason: `missing_consent_${purpose}` };
  }

  return { allowed: true };
}
