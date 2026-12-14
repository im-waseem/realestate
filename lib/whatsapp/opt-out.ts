import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeWhatsAppPhone } from "./phone";

export type OptOutDetectionInput = {
  textBody?: string;
  buttonPayload?: string;
  buttonText?: string;
  interactiveReplyId?: string;
  interactiveReplyTitle?: string;
  customPhrases?: string[];
  extraDetectors?: OptOutDetector[];
};

export type OptOutDetectionResult = {
  matched: boolean;
  detector: string;
  reason: string;
  normalizedSignal?: string;
};

export type OptOutDetector = (
  normalizedText: string,
  rawInput: OptOutDetectionInput,
) => OptOutDetectionResult | null;

const BUILTIN_EXACT_SIGNALS = new Set([
  "stop",
  "stop all",
  "stop messages",
  "stop updates",
  "stop alerts",
  "unsubscribe",
  "opt out",
  "optout",
  "cancel",
  "end",
  "quit",
  "remove me",
  "remove",
  "dont message",
  "do not message",
  "dont text",
  "do not text",
  // Kannada
  "ನಿಲ್ಲಿಸಿ",
  "ಬೇಡ",
  "ಸಂದೇಶ ಬೇಡ",
  "nillisi",
  "beda",
  "sandesha beda",
  // Hindi
  "रुको",
  "बंद करो",
  "band karo",
  "mat bhejo",
]);

const BUILTIN_PAYLOAD_IDS = new Set([
  "stop",
  "unsubscribe",
  "opt_out",
  "optout",
  "stop_promotions",
  "unsubscribe_marketing",
]);

const INTENT_REGEXES: Array<{ regex: RegExp; reason: string }> = [
  { regex: /^(please\s+)?(stop|unsubscribe|opt\s*-?\s*out)(\s+(sending|messages|alerts|promotions|whatsapp))?$/i, reason: "explicit_stop_intent" },
  { regex: /^(no\s+more|stop\s+sending)\s+(property\s+)?(messages|alerts|updates|promos|promotions)$/i, reason: "stop_sending_intent" },
  { regex: /^remove\s+(my\s+number|me)\s*(from\s+(your\s+)?(list|whatsapp|broadcast))?$/i, reason: "list_removal_intent" },
];

export function normalizeOptOutText(raw: string): string {
  return raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const exactKeywordDetector: OptOutDetector = (normalizedText, input) => {
  if (normalizedText && BUILTIN_EXACT_SIGNALS.has(normalizedText)) {
    return {
      matched: true,
      detector: "builtin_exact_phrase",
      reason: "matched_stop_keyword",
      normalizedSignal: normalizedText,
    };
  }

  const interactiveSignals = [
    input.buttonPayload,
    input.buttonText,
    input.interactiveReplyId,
    input.interactiveReplyTitle,
  ]
    .filter((val): val is string => Boolean(val && val.trim()))
    .map((val) => val.normalize("NFKC").trim().toLowerCase());

  for (const sig of interactiveSignals) {
    if (BUILTIN_PAYLOAD_IDS.has(sig) || BUILTIN_EXACT_SIGNALS.has(normalizeOptOutText(sig))) {
      return {
        matched: true,
        detector: "interactive_payload",
        reason: "matched_opt_out_button",
        normalizedSignal: sig,
      };
    }
  }

  return null;
};

const intentPatternDetector: OptOutDetector = (normalizedText) => {
  if (!normalizedText) return null;
  for (const rule of INTENT_REGEXES) {
    if (rule.regex.test(normalizedText)) {
      return {
        matched: true,
        detector: "intent_pattern",
        reason: rule.reason,
        normalizedSignal: normalizedText,
      };
    }
  }
  return null;
};

const configuredPhraseDetector: OptOutDetector = (normalizedText, input) => {
  if (!normalizedText || !input.customPhrases?.length) return null;
  for (const rawPhrase of input.customPhrases) {
    const clean = normalizeOptOutText(rawPhrase);
    if (!clean) continue;
    if (normalizedText === clean) {
      return {
        matched: true,
        detector: "agency_configured_phrase",
        reason: "matched_agency_opt_out_rule",
        normalizedSignal: clean,
      };
    }
  }
  return null;
};

/**
 * Evaluate inbound message text and interactive payloads through a pipeline of
 * extensible opt-out detectors (exact keywords, interactive reply IDs, intent regexes,
 * agency-configured phrases, and custom classifiers).
 */
export function detectWhatsAppOptOut(input: OptOutDetectionInput): OptOutDetectionResult {
  const normalizedText = normalizeOptOutText(input.textBody || "");
  const pipeline: OptOutDetector[] = [
    exactKeywordDetector,
    configuredPhraseDetector,
    intentPatternDetector,
    ...(input.extraDetectors || []),
  ];

  for (const detector of pipeline) {
    const match = detector(normalizedText, input);
    if (match?.matched) return match;
  }

  return {
    matched: false,
    detector: "none",
    reason: "not_opt_out",
  };
}

/**
 * Normalize WhatsApp's `wa_id` / `from` field (often digits without leading `+`)
 * into strict E.164 format.
 */
export function normalizeMetaSenderPhone(rawSender: string): string | null {
  const trimmed = rawSender.trim();
  if (!trimmed) return null;
  const direct = normalizeWhatsAppPhone(trimmed, "IN");
  if (direct.ok) return direct.e164;
  if (/^[1-9]\d{9,14}$/.test(trimmed)) {
    const intl = normalizeWhatsAppPhone(`+${trimmed}`, "IN");
    return intl.ok ? intl.e164 : null;
  }
  return null;
}

/**
 * Load agency-configured opt-out phrases from `whatsapp_automation_rules`
 * (`trigger_type = 'customer_opt_out'`). Fails closed to built-in detectors if unavailable.
 */
export async function loadAgencyOptOutPhrases(agencyId: string): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("whatsapp_automation_rules")
    .select("rule_configuration")
    .eq("agency_id", agencyId)
    .eq("trigger_type", "customer_opt_out")
    .eq("enabled", true);

  const phrases: string[] = [];
  for (const row of data || []) {
    const cfg = row.rule_configuration as Record<string, unknown> | null;
    if (Array.isArray(cfg?.phrases)) {
      for (const phrase of cfg.phrases) {
        if (typeof phrase === "string" && phrase.trim()) {
          phrases.push(phrase.trim());
        }
      }
    }
  }
  return phrases;
}

/**
 * Immediately suppress a contact across an agency's WhatsApp marketing lists
 * upon opt-out detection. Scoped strictly to `agencyId`.
 */
export async function applyWhatsAppOptOut(options: {
  agencyId: string;
  contactId: string;
  phoneNumber: string;
  metaMessageId: string;
  detector: string;
  reason: string;
}) {
  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  await admin
    .from("whatsapp_contacts")
    .update({
      opted_out: true,
      opted_out_at: nowIso,
    })
    .eq("id", options.contactId)
    .eq("agency_id", options.agencyId);

  // Revoke any currently granted consent rows for this contact in this agency.
  await admin
    .from("whatsapp_contact_consents")
    .update({
      consent_status: "revoked",
      revoked_at: nowIso,
    })
    .eq("agency_id", options.agencyId)
    .eq("contact_id", options.contactId)
    .eq("consent_status", "granted");

  // Record explicit immutable opt-out consent evidence.
  await admin.from("whatsapp_contact_consents").insert({
    agency_id: options.agencyId,
    contact_id: options.contactId,
    channel: "whatsapp",
    purpose: "property_marketing",
    consent_status: "revoked",
    consent_source: "whatsapp_stop",
    consent_text_version: "opt-out-v1",
    consent_timestamp: nowIso,
    revoked_at: nowIso,
    evidence_reference: `meta_msg:${options.metaMessageId}`.slice(0, 200),
  });

  // Skip pending/queued campaign recipients for this suppressed contact within the same agency.
  await admin
    .from("whatsapp_campaign_recipients")
    .update({
      recipient_status: "skipped",
      error_code: "OPTED_OUT",
      error_message: "Suppressed by customer WhatsApp opt-out",
    })
    .eq("agency_id", options.agencyId)
    .eq("contact_id", options.contactId)
    .in("recipient_status", ["pending", "queued"]);

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_role: "system",
    event_type: "whatsapp.contact_opted_out",
    entity_type: "whatsapp_contact",
    entity_id: options.contactId,
    metadata: {
      phone_last4: options.phoneNumber.slice(-4),
      meta_message_id: options.metaMessageId,
      detector: options.detector,
      reason: options.reason,
    },
  });
}
