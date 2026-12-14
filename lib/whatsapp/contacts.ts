import "server-only";
import { z } from "zod";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { applyWhatsAppOptOut, normalizeMetaSenderPhone } from "./opt-out";
import { WhatsAppServiceError } from "./onboarding";
import { normalizeWhatsAppPhone } from "./phone";
import {
  CONSENT_PURPOSES,
  CONSENT_SOURCES,
  CUSTOMER_TYPES,
  type ContactLatestConsentMap,
  type CsvImportPreviewRow,
  type EnrichedWhatsAppContact,
  type WhatsAppConsentPurpose,
  type WhatsAppContact,
  type WhatsAppContactConsent,
} from "./types";

export {
  CONSENT_PURPOSES,
  CONSENT_SOURCES,
  CUSTOMER_TYPES,
  type ContactLatestConsentMap,
  type CsvImportPreviewRow,
  type EnrichedWhatsAppContact,
};

const MAX_CSV_BYTES = 1024 * 1024; // 1 MB
const MAX_CSV_ROWS = 2000;

export const contactUpsertSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1, "Contact name is required.").max(150),
    phone: z.string().trim().min(7, "Phone number is required.").max(30),
    customer_type: z.enum(CUSTOMER_TYPES).default("buyer"),
    tags: z.array(z.string().trim().min(1).max(40)).max(25).default([]),
    preferred_locations: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    budget_min: z.number().nonnegative().nullable().optional().default(null),
    budget_max: z.number().nonnegative().nullable().optional().default(null),
    property_type: z.string().trim().max(60).optional().default(""),
    bedrooms: z.number().int().min(0).max(20).nullable().optional().default(null),
    linked_lead_id: z.string().trim().max(120).nullable().optional().default(null),
  })
  .refine((v) => v.budget_min === null || v.budget_max === null || v.budget_max >= v.budget_min, {
    message: "Maximum budget must be at least minimum budget.",
    path: ["budget_max"],
  });

export const consentActionSchema = z.object({
  contactId: z.string().uuid("Valid contact ID is required."),
  purpose: z.enum(CONSENT_PURPOSES),
  action: z.enum(["grant", "revoke"]),
  consentSource: z.enum([...CONSENT_SOURCES, "whatsapp_stop"] as const).default("admin_recorded"),
  consentTextVersion: z.string().trim().min(1).max(40).default("v1"),
  evidenceReference: z.string().trim().max(500).default(""),
  reoptInConfirmed: z.boolean().optional().default(false),
  suppressContact: z.boolean().optional().default(false),
});

export const contactFilterSchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  customerType: z.string().trim().optional().default(""),
  optedOut: z.enum(["all", "active", "opted_out"]).optional().default("all"),
  preferredLocation: z.string().trim().max(80).optional().default(""),
  budgetMin: z.number().nonnegative().nullable().optional().default(null),
  budgetMax: z.number().nonnegative().nullable().optional().default(null),
  propertyType: z.string().trim().max(60).optional().default(""),
  bedrooms: z.number().int().min(0).max(20).nullable().optional().default(null),
  tag: z.string().trim().max(40).optional().default(""),
  consentPurpose: z.enum(CONSENT_PURPOSES).or(z.literal("")).optional().default(""),
  page: z.number().int().min(1).max(500).optional().default(1),
  pageSize: z.number().int().min(5).max(100).optional().default(25),
});

export type ContactFilterInput = z.infer<typeof contactFilterSchema>;

function emptyConsentMap(): ContactLatestConsentMap {
  return {
    property_marketing: {
      consent_status: "none",
      consent_source: "",
      consent_text_version: "",
      consent_timestamp: null,
      revoked_at: null,
      evidence_reference: "",
    },
    new_property_alerts: {
      consent_status: "none",
      consent_source: "",
      consent_text_version: "",
      consent_timestamp: null,
      revoked_at: null,
      evidence_reference: "",
    },
    appointment_notifications: {
      consent_status: "none",
      consent_source: "",
      consent_text_version: "",
      consent_timestamp: null,
      revoked_at: null,
      evidence_reference: "",
    },
    service_updates: {
      consent_status: "none",
      consent_source: "",
      consent_text_version: "",
      consent_timestamp: null,
      revoked_at: null,
      evidence_reference: "",
    },
  };
}

function normalizeList(items: string[]) {
  return [...new Set(items.map((v) => v.trim()).filter(Boolean))];
}

function extractPropertyPreferences(prefs: Record<string, unknown> | null | undefined): {
  property_type: string;
  bedrooms: number | null;
} {
  const propType = typeof prefs?.property_type === "string" ? prefs.property_type.trim() : "";
  const rawBeds = prefs?.bedrooms;
  const bedrooms =
    typeof rawBeds === "number" && Number.isInteger(rawBeds) && rawBeds >= 0 ? rawBeds : null;
  return { property_type: propType, bedrooms };
}

export function contactHasValidConsent(
  contact: Pick<WhatsAppContact, "opted_out">,
  consents: ContactLatestConsentMap,
  purpose: WhatsAppConsentPurpose,
): boolean {
  if (contact.opted_out) return false;
  return consents[purpose]?.consent_status === "granted";
}

function matchesContactFilters(
  contact: EnrichedWhatsAppContact,
  filters: Partial<ContactFilterInput>,
): boolean {
  if (filters.optedOut === "active" && contact.opted_out) return false;
  if (filters.optedOut === "opted_out" && !contact.opted_out) return false;

  if (filters.customerType && contact.customer_type !== filters.customerType) {
    return false;
  }

  if (filters.search) {
    const q = filters.search.toLowerCase();
    const hay = `${contact.name} ${contact.phone_number} ${contact.tags.join(" ")} ${contact.preferred_locations.join(" ")}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }

  if (filters.preferredLocation) {
    const locQ = filters.preferredLocation.toLowerCase();
    const hasLoc = contact.preferred_locations.some((loc) => loc.toLowerCase().includes(locQ));
    if (!hasLoc) return false;
  }

  if (filters.tag) {
    const tagQ = filters.tag.toLowerCase();
    if (!contact.tags.some((t) => t.toLowerCase() === tagQ)) return false;
  }

  if (filters.budgetMin !== null && filters.budgetMin !== undefined) {
    const upper = contact.budget_max ?? contact.budget_min;
    if (upper === null || Number(upper) < filters.budgetMin) return false;
  }

  if (filters.budgetMax !== null && filters.budgetMax !== undefined) {
    const lower = contact.budget_min ?? contact.budget_max;
    if (lower === null || Number(lower) > filters.budgetMax) return false;
  }

  const prefs = extractPropertyPreferences(contact.property_preferences);
  if (filters.propertyType) {
    if (prefs.property_type.toLowerCase() !== filters.propertyType.toLowerCase()) return false;
  }

  if (filters.bedrooms !== null && filters.bedrooms !== undefined) {
    if (prefs.bedrooms !== filters.bedrooms) return false;
  }

  if (filters.consentPurpose) {
    if (!contactHasValidConsent(contact, contact.consents, filters.consentPurpose)) {
      return false;
    }
  }

  return true;
}

async function buildEnrichedContacts(agencyId: string): Promise<EnrichedWhatsAppContact[]> {
  const admin = createSupabaseAdminClient();

  const [contactsRes, consentsRes, leadsRes, staffRes, messagesRes] = await Promise.all([
    admin
      .from("whatsapp_contacts")
      .select("*")
      .eq("agency_id", agencyId)
      .order("updated_at", { ascending: false }),
    admin
      .from("whatsapp_contact_consents")
      .select("*")
      .eq("agency_id", agencyId)
      .order("created_at", { ascending: false }),
    admin
      .from("leads")
      .select("id,name,phone,status,assigned_to")
      .eq("agency_id", agencyId),
    admin
      .from("profiles")
      .select("id,name")
      .eq("agency_id", agencyId)
      .eq("is_active", true),
    admin
      .from("whatsapp_messages")
      .select("contact_id,direction,message_type,delivery_status,content_metadata,received_at,sent_at,created_at")
      .eq("agency_id", agencyId)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  if (contactsRes.error) {
    throw new WhatsAppServiceError(`Unable to load WhatsApp contacts: ${contactsRes.error.message}`, 500);
  }

  const contacts = (contactsRes.data || []) as WhatsAppContact[];
  const consents = (consentsRes.data || []) as WhatsAppContactConsent[];
  const leads = (leadsRes.data || []) as Array<{
    id: string;
    name: string;
    phone: string;
    status: string;
    assigned_to: string | null;
  }>;
  const staffMap = new Map(((staffRes.data || []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
  const leadById = new Map(leads.map((l) => [l.id, l]));

  const historyByContact = new Map<string, WhatsAppContactConsent[]>();
  const latestMapByContact = new Map<string, ContactLatestConsentMap>();
  for (const row of consents) {
    const list = historyByContact.get(row.contact_id) || [];
    list.push(row);
    historyByContact.set(row.contact_id, list);

    const map = latestMapByContact.get(row.contact_id) || emptyConsentMap();
    if (map[row.purpose]?.consent_status === "none") {
      map[row.purpose] = {
        consent_status: row.consent_status,
        consent_source: row.consent_source,
        consent_text_version: row.consent_text_version,
        consent_timestamp: row.consent_timestamp,
        revoked_at: row.revoked_at,
        evidence_reference: row.evidence_reference,
      };
    }
    latestMapByContact.set(row.contact_id, map);
  }

  const latestMsgByContact = new Map<
    string,
    EnrichedWhatsAppContact["latestMessage"]
  >();
  for (const m of (messagesRes.data || []) as Array<{
    contact_id: string | null;
    direction: "inbound" | "outbound";
    message_type: string;
    delivery_status: string;
    content_metadata: Record<string, unknown> | null;
    received_at: string | null;
    sent_at: string | null;
    created_at: string;
  }>) {
    if (!m.contact_id || latestMsgByContact.has(m.contact_id)) continue;
    latestMsgByContact.set(m.contact_id, {
      direction: m.direction,
      message_type: m.message_type,
      delivery_status: m.delivery_status,
      timestamp: m.received_at || m.sent_at || m.created_at,
      opt_out_detected: Boolean(m.content_metadata?.opt_out_detected),
    });
  }

  return contacts.map((contact) => {
    const lead = contact.linked_lead_id ? leadById.get(contact.linked_lead_id) ?? null : null;
    const effectiveAssignee = contact.assigned_to || lead?.assigned_to || null;
    return {
      ...contact,
      consents: latestMapByContact.get(contact.id) || emptyConsentMap(),
      consentHistory: (historyByContact.get(contact.id) || []).slice(0, 12),
      linkedLead: lead
        ? {
            id: lead.id,
            name: lead.name,
            status: lead.status,
            assigned_to: lead.assigned_to,
          }
        : null,
      assigneeName: effectiveAssignee ? staffMap.get(effectiveAssignee) ?? null : null,
      latestMessage: latestMsgByContact.get(contact.id) || null,
    };
  });
}

export async function listWhatsAppContacts(options: {
  agencyId: string;
  rawFilters?: Partial<ContactFilterInput>;
}) {
  const parsed = contactFilterSchema.safeParse(options.rawFilters ?? {});
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid contact filters.", 400);
  }
  const filters = parsed.data;
  const all = await buildEnrichedContacts(options.agencyId);
  const filtered = all.filter((c) => matchesContactFilters(c, filters));

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / filters.pageSize));
  const safePage = Math.min(filters.page, totalPages);
  const start = (safePage - 1) * filters.pageSize;
  const contacts = filtered.slice(start, start + filters.pageSize);

  return {
    contacts,
    totalCount,
    totalContactsInWorkspace: all.length,
    optedOutCount: all.filter((c) => c.opted_out).length,
    marketingEligibleCount: all.filter((c) => contactHasValidConsent(c, c.consents, "property_marketing")).length,
    page: safePage,
    pageSize: filters.pageSize,
    totalPages,
  };
}

/**
 * Evaluate strict agency-scoped audience segmentation without exposing opted-out
 * contacts or contacts missing explicit purpose-specific consent.
 */
export async function segmentWhatsAppContacts(options: {
  agencyId: string;
  purpose: WhatsAppConsentPurpose;
  filters?: Partial<ContactFilterInput>;
}) {
  const all = await buildEnrichedContacts(options.agencyId);
  const criteriaWithoutConsent = { ...(options.filters || {}), optedOut: "all" as const, consentPurpose: "" as const };
  const matchingAttributes = all.filter((c) => matchesContactFilters(c, criteriaWithoutConsent));

  let excludedOptedOutCount = 0;
  let excludedMissingConsentCount = 0;
  const eligible: EnrichedWhatsAppContact[] = [];

  for (const contact of matchingAttributes) {
    if (contact.opted_out) {
      excludedOptedOutCount += 1;
      continue;
    }
    if (contact.consents[options.purpose]?.consent_status !== "granted") {
      excludedMissingConsentCount += 1;
      continue;
    }
    eligible.push(contact);
  }

  return {
    purpose: options.purpose,
    matchedAttributeCount: matchingAttributes.length,
    eligibleCount: eligible.length,
    excludedOptedOutCount,
    excludedMissingConsentCount,
    eligibleContacts: eligible,
  };
}

async function findMatchingLeadByPhoneMap(agencyId: string) {
  const admin = createSupabaseAdminClient();
  const { data: leads } = await admin
    .from("leads")
    .select("id,name,phone,assigned_to")
    .eq("agency_id", agencyId)
    .order("created_at", { ascending: false });

  const map = new Map<string, { id: string; name: string; assigned_to: string | null }>();
  for (const lead of (leads || []) as Array<{ id: string; name: string; phone: string; assigned_to: string | null }>) {
    const normalized = normalizeMetaSenderPhone(lead.phone);
    if (normalized && !map.has(normalized)) {
      map.set(normalized, { id: lead.id, name: lead.name, assigned_to: lead.assigned_to });
    }
  }
  return map;
}

export async function upsertWhatsAppContact(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<{ contact: WhatsAppContact; created: boolean }> {
  const parsed = contactUpsertSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid contact fields.", 400);
  }
  const input = parsed.data;
  const phoneCheck = normalizeWhatsAppPhone(input.phone, "IN");
  if (!phoneCheck.ok) {
    throw new WhatsAppServiceError(phoneCheck.error, 400);
  }

  const admin = createSupabaseAdminClient();
  if (input.id) {
    const { data: ownedContact } = await admin
      .from("whatsapp_contacts")
      .select("id")
      .eq("id", input.id)
      .eq("agency_id", options.agencyId)
      .maybeSingle();
    if (!ownedContact) {
      throw new WhatsAppServiceError("WhatsApp contact not found.", 404);
    }
  }

  let linkedLeadId = input.linked_lead_id || null;
  if (linkedLeadId) {
    const { data: leadRow } = await admin
      .from("leads")
      .select("id,agency_id")
      .eq("id", linkedLeadId)
      .eq("agency_id", options.agencyId)
      .maybeSingle();
    if (!leadRow) {
      throw new WhatsAppServiceError("Linked CRM enquiry not found in your agency.", 404);
    }
  } else {
    const leadMap = await findMatchingLeadByPhoneMap(options.agencyId);
    linkedLeadId = leadMap.get(phoneCheck.e164)?.id ?? null;
  }

  const { data: duplicateByPhone } = await admin
    .from("whatsapp_contacts")
    .select("id")
    .eq("agency_id", options.agencyId)
    .eq("phone_number", phoneCheck.e164)
    .maybeSingle();

  if (duplicateByPhone && duplicateByPhone.id !== input.id) {
    throw new WhatsAppServiceError(
      `A contact with phone number ${phoneCheck.e164} already exists in your agency.`,
      409,
    );
  }

  const fields = {
    agency_id: options.agencyId,
    phone_number: phoneCheck.e164,
    name: input.name,
    customer_type: input.customer_type,
    tags: normalizeList(input.tags),
    preferred_locations: normalizeList(input.preferred_locations),
    budget_min: input.budget_min,
    budget_max: input.budget_max,
    property_preferences: {
      ...(input.property_type ? { property_type: input.property_type } : {}),
      ...(input.bedrooms !== null ? { bedrooms: input.bedrooms } : {}),
    },
    linked_lead_id: linkedLeadId,
  };

  if (input.id) {
    const { data: updated, error } = await admin
      .from("whatsapp_contacts")
      .update(fields)
      .eq("id", input.id)
      .eq("agency_id", options.agencyId)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new WhatsAppServiceError(`Unable to update WhatsApp contact: ${error.message}`, 500);
    }
    if (!updated) {
      throw new WhatsAppServiceError("WhatsApp contact not found.", 404);
    }
    return { contact: updated as WhatsAppContact, created: false };
  }

  const { data: inserted, error } = await admin
    .from("whatsapp_contacts")
    .insert({ ...fields, source: "manual" })
    .select("*")
    .single();

  if (error || !inserted) {
    throw new WhatsAppServiceError(`Unable to create WhatsApp contact: ${error?.message || "unknown error"}`, 500);
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.contact_created",
    entity_type: "whatsapp_contact",
    entity_id: (inserted as WhatsAppContact).id,
    metadata: { linked_lead_id: linkedLeadId },
  });

  return { contact: inserted as WhatsAppContact, created: true };
}

export async function recordOrRevokeWhatsAppConsent(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<{ contact: WhatsAppContact; consent: WhatsAppContactConsent | null }> {
  const parsed = consentActionSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid consent payload.", 400);
  }
  const input = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: contactRow, error: contactErr } = await admin
    .from("whatsapp_contacts")
    .select("*")
    .eq("id", input.contactId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (contactErr) {
    throw new WhatsAppServiceError(`Unable to load contact: ${contactErr.message}`, 500);
  }
  if (!contactRow) {
    throw new WhatsAppServiceError("WhatsApp contact not found in your agency.", 404);
  }

  const contact = contactRow as WhatsAppContact;
  const nowIso = new Date().toISOString();

  if (input.action === "revoke") {
    await admin
      .from("whatsapp_contact_consents")
      .update({ consent_status: "revoked", revoked_at: nowIso })
      .eq("agency_id", options.agencyId)
      .eq("contact_id", contact.id)
      .eq("purpose", input.purpose)
      .eq("consent_status", "granted");

    const { data: insertedConsent, error: insertErr } = await admin
      .from("whatsapp_contact_consents")
      .insert({
        agency_id: options.agencyId,
        contact_id: contact.id,
        channel: "whatsapp",
        purpose: input.purpose,
        consent_status: "revoked",
        consent_source: input.consentSource,
        consent_text_version: input.consentTextVersion,
        consent_timestamp: nowIso,
        revoked_at: nowIso,
        evidence_reference: input.evidenceReference,
        recorded_by: options.user.id,
      })
      .select("*")
      .single();

    if (insertErr) {
      throw new WhatsAppServiceError(`Unable to revoke consent: ${insertErr.message}`, 500);
    }

    if (input.suppressContact || input.purpose === "property_marketing") {
      await applyWhatsAppOptOut({
        agencyId: options.agencyId,
        contactId: contact.id,
        phoneNumber: contact.phone_number,
        metaMessageId: `manual_revoke:${options.user.id}`,
        detector: "consent_ledger_revoke",
        reason: `revoked_${input.purpose}`,
      });
    }

    const { data: refreshedContact } = await admin
      .from("whatsapp_contacts")
      .select("*")
      .eq("id", contact.id)
      .eq("agency_id", options.agencyId)
      .single();

    return {
      contact: (refreshedContact || contact) as WhatsAppContact,
      consent: (insertedConsent || null) as WhatsAppContactConsent | null,
    };
  }

  // Action === "grant"
  if (!input.evidenceReference.trim()) {
    throw new WhatsAppServiceError(
      "Consent evidence reference is required before recording WhatsApp opt-in consent.",
      400,
    );
  }
  if (input.consentSource === "whatsapp_stop") {
    throw new WhatsAppServiceError("Opt-out source cannot be used to grant consent.", 400);
  }
  if (contact.opted_out && !input.reoptInConfirmed) {
    throw new WhatsAppServiceError(
      "This contact previously opted out. Confirm explicit customer re-opt-in with fresh evidence before granting consent.",
      409,
    );
  }

  if (contact.opted_out && input.reoptInConfirmed) {
    await admin
      .from("whatsapp_contacts")
      .update({ opted_out: false, opted_out_at: null })
      .eq("id", contact.id)
      .eq("agency_id", options.agencyId);
  }

  const { data: insertedConsent, error: insertErr } = await admin
    .from("whatsapp_contact_consents")
    .insert({
      agency_id: options.agencyId,
      contact_id: contact.id,
      channel: "whatsapp",
      purpose: input.purpose,
      consent_status: "granted",
      consent_source: input.consentSource,
      consent_text_version: input.consentTextVersion,
      consent_timestamp: nowIso,
      evidence_reference: input.evidenceReference.trim(),
      recorded_by: options.user.id,
    })
    .select("*")
    .single();

  if (insertErr) {
    throw new WhatsAppServiceError(`Unable to record consent: ${insertErr.message}`, 500);
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.consent_granted",
    entity_type: "whatsapp_contact",
    entity_id: contact.id,
    metadata: {
      purpose: input.purpose,
      source: input.consentSource,
      text_version: input.consentTextVersion,
    },
  });

  const { data: refreshedContact } = await admin
    .from("whatsapp_contacts")
    .select("*")
    .eq("id", contact.id)
    .eq("agency_id", options.agencyId)
    .single();

  return {
    contact: (refreshedContact || contact) as WhatsAppContact,
    consent: (insertedConsent || null) as WhatsAppContactConsent | null,
  };
}

function parseCsvMatrix(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      currentRow.push(field.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function normalizeHeaderName(raw: string) {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

function parseOptionalNonNegNumber(raw: string): { ok: true; value: number | null } | { ok: false } {
  if (!raw.trim()) return { ok: true, value: null };
  const n = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) return { ok: false };
  return { ok: true, value: n };
}

export async function previewWhatsAppCsvImport(options: {
  agencyId: string;
  csvText: string;
}) {
  if (Buffer.byteLength(options.csvText, "utf8") > MAX_CSV_BYTES) {
    throw new WhatsAppServiceError("CSV file exceeds the 1 MB maximum upload size.", 413);
  }

  const matrix = parseCsvMatrix(options.csvText);
  if (matrix.length < 2) {
    throw new WhatsAppServiceError("CSV must contain a header row and at least one contact row.", 400);
  }
  if (matrix.length - 1 > MAX_CSV_ROWS) {
    throw new WhatsAppServiceError(`CSV import supports up to ${MAX_CSV_ROWS} contacts per batch.`, 400);
  }

  const headers = matrix[0]!.map(normalizeHeaderName);
  const colIndex = (candidates: string[]) =>
    candidates.map((name) => headers.indexOf(name)).find((idx) => idx >= 0) ?? -1;

  const nameIdx = colIndex(["name", "full_name", "contact_name"]);
  const phoneIdx = colIndex(["phone", "phone_number", "mobile", "whatsapp"]);
  const typeIdx = colIndex(["customer_type", "type", "category"]);
  const tagsIdx = colIndex(["tags", "tag"]);
  const locIdx = colIndex(["preferred_locations", "preferred_location", "locations", "location", "city"]);
  const budgetMinIdx = colIndex(["budget_min", "min_budget"]);
  const budgetMaxIdx = colIndex(["budget_max", "max_budget"]);
  const propTypeIdx = colIndex(["property_type"]);
  const bedsIdx = colIndex(["bedrooms", "bhk", "beds"]);

  if (phoneIdx < 0) {
    throw new WhatsAppServiceError("CSV header must include a phone or phone_number column.", 400);
  }

  const admin = createSupabaseAdminClient();
  const [{ data: existingContacts }, leadMap] = await Promise.all([
    admin.from("whatsapp_contacts").select("phone_number").eq("agency_id", options.agencyId),
    findMatchingLeadByPhoneMap(options.agencyId),
  ]);

  const existingPhones = new Set(
    ((existingContacts || []) as Array<{ phone_number: string }>).map((c) => c.phone_number),
  );
  const seenInCsv = new Set<string>();
  const rows: CsvImportPreviewRow[] = [];

  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r]!;
    const cell = (idx: number) => (idx >= 0 ? (cells[idx] ?? "").trim() : "");
    const rawPhone = cell(phoneIdx);
    const rawName = cell(nameIdx);
    const phoneRes = normalizeWhatsAppPhone(rawPhone, "IN");

    const rawType = cell(typeIdx).toLowerCase();
    const customerType = (CUSTOMER_TYPES as readonly string[]).includes(rawType)
      ? (rawType as (typeof CUSTOMER_TYPES)[number])
      : "buyer";

    const tags = normalizeList(cell(tagsIdx).split(/[;|]/));
    const preferredLocations = normalizeList(cell(locIdx).split(/[;|]/));
    const minBudgetRes = parseOptionalNonNegNumber(cell(budgetMinIdx));
    const maxBudgetRes = parseOptionalNonNegNumber(cell(budgetMaxIdx));
    const propertyType = cell(propTypeIdx).slice(0, 60);
    const rawBeds = cell(bedsIdx);
    const parsedBeds = rawBeds ? Number(rawBeds) : null;
    const validBeds =
      parsedBeds === null || (Number.isInteger(parsedBeds) && parsedBeds >= 0 && parsedBeds <= 20);

    if (!phoneRes.ok) {
      rows.push({
        rowNumber: r + 1,
        name: rawName || "Unnamed",
        rawPhone,
        e164Phone: "",
        customerType,
        tags,
        preferredLocations,
        budgetMin: null,
        budgetMax: null,
        propertyType,
        bedrooms: null,
        linkedLeadId: null,
        status: "invalid",
        reason: phoneRes.error,
      });
      continue;
    }

    if (
      !minBudgetRes.ok ||
      !maxBudgetRes.ok ||
      !validBeds ||
      (minBudgetRes.value !== null && maxBudgetRes.value !== null && maxBudgetRes.value < minBudgetRes.value)
    ) {
      rows.push({
        rowNumber: r + 1,
        name: rawName || "Unnamed",
        rawPhone,
        e164Phone: phoneRes.e164,
        customerType,
        tags,
        preferredLocations,
        budgetMin: null,
        budgetMax: null,
        propertyType,
        bedrooms: null,
        linkedLeadId: null,
        status: "invalid",
        reason: "Invalid budget or bedroom requirement value.",
      });
      continue;
    }

    const matchedLead = leadMap.get(phoneRes.e164);
    const finalName = (rawName || matchedLead?.name || "WhatsApp Contact").slice(0, 150);

    let status: CsvImportPreviewRow["status"] = "valid";
    let reason: string | undefined;
    if (existingPhones.has(phoneRes.e164)) {
      status = "duplicate_existing";
      reason = "Already exists in agency contacts";
    } else if (seenInCsv.has(phoneRes.e164)) {
      status = "duplicate_in_csv";
      reason = "Duplicate phone inside CSV";
    } else {
      seenInCsv.add(phoneRes.e164);
    }

    rows.push({
      rowNumber: r + 1,
      name: finalName,
      rawPhone,
      e164Phone: phoneRes.e164,
      customerType,
      tags,
      preferredLocations,
      budgetMin: minBudgetRes.value,
      budgetMax: maxBudgetRes.value,
      propertyType,
      bedrooms: parsedBeds,
      linkedLeadId: matchedLead?.id ?? null,
      status,
      reason,
    });
  }

  const validCount = rows.filter((r) => r.status === "valid").length;
  const duplicateCount = rows.filter(
    (r) => r.status === "duplicate_existing" || r.status === "duplicate_in_csv",
  ).length;
  const invalidCount = rows.filter((r) => r.status === "invalid").length;

  return {
    rows,
    summary: {
      totalRows: rows.length,
      validCount,
      duplicateCount,
      invalidCount,
      consentGrantedCount: 0, // Strictly zero: CSV import never auto-grants marketing consent
    },
  };
}

export async function commitWhatsAppCsvImport(options: {
  user: User;
  agencyId: string;
  csvText: string;
}) {
  const preview = await previewWhatsAppCsvImport({
    agencyId: options.agencyId,
    csvText: options.csvText,
  });

  const validRows = preview.rows.filter((r) => r.status === "valid");
  if (validRows.length === 0) {
    return {
      importedCount: 0,
      skippedDuplicates: preview.summary.duplicateCount,
      invalidCount: preview.summary.invalidCount,
    };
  }

  const admin = createSupabaseAdminClient();
  // IMPORTANT: Zero rows are written to whatsapp_contact_consents; contacts import as
  // marketing-ineligible until explicit opt-in consent is recorded.
  const insertPayloads = validRows.map((row) => ({
    agency_id: options.agencyId,
    phone_number: row.e164Phone,
    name: row.name,
    source: "csv_import" as const,
    tags: row.tags,
    customer_type: row.customerType,
    preferred_locations: row.preferredLocations,
    budget_min: row.budgetMin,
    budget_max: row.budgetMax,
    property_preferences: {
      ...(row.propertyType ? { property_type: row.propertyType } : {}),
      ...(row.bedrooms !== null ? { bedrooms: row.bedrooms } : {}),
    },
    linked_lead_id: row.linkedLeadId,
    opted_out: false,
  }));

  const { error } = await admin.from("whatsapp_contacts").insert(insertPayloads);
  if (error) {
    throw new WhatsAppServiceError(`Unable to import CSV contacts: ${error.message}`, 500);
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.contacts_csv_imported",
    entity_type: "whatsapp_contact_batch",
    entity_id: options.agencyId,
    metadata: {
      imported_count: validRows.length,
      skipped_duplicates: preview.summary.duplicateCount,
      invalid_count: preview.summary.invalidCount,
      auto_consent_granted: false,
    },
  });

  return {
    importedCount: validRows.length,
    skippedDuplicates: preview.summary.duplicateCount,
    invalidCount: preview.summary.invalidCount,
  };
}

export async function syncAgencyLeadsToWhatsAppContacts(options: {
  user: User;
  agencyId: string;
}) {
  const admin = createSupabaseAdminClient();
  const [{ data: leads, error: leadsError }, { data: existingContacts }] = await Promise.all([
    admin
      .from("leads")
      .select("id,name,phone,intent,requirements,assigned_to")
      .eq("agency_id", options.agencyId)
      .order("created_at", { ascending: false }),
    admin
      .from("whatsapp_contacts")
      .select("id,phone_number,linked_lead_id")
      .eq("agency_id", options.agencyId),
  ]);

  if (leadsError) {
    throw new WhatsAppServiceError(`Unable to inspect CRM leads: ${leadsError.message}`, 500);
  }

  const byPhone = new Map(
    ((existingContacts || []) as Array<{ id: string; phone_number: string; linked_lead_id: string | null }>).map(
      (c) => [c.phone_number, c],
    ),
  );

  let linkedExisting = 0;
  let created = 0;
  let skippedInvalidPhone = 0;

  for (const lead of (leads || []) as Array<{
    id: string;
    name: string;
    phone: string;
    intent: string;
    assigned_to: string | null;
  }>) {
    const phone = normalizeMetaSenderPhone(lead.phone);
    if (!phone) {
      skippedInvalidPhone += 1;
      continue;
    }

    const existing = byPhone.get(phone);
    if (existing) {
      if (!existing.linked_lead_id) {
        await admin
          .from("whatsapp_contacts")
          .update({ linked_lead_id: lead.id })
          .eq("id", existing.id)
          .eq("agency_id", options.agencyId);
        existing.linked_lead_id = lead.id;
        linkedExisting += 1;
      }
      continue;
    }

    const customerType = lead.intent === "rent" ? "tenant" : "buyer";
    const { data: inserted } = await admin
      .from("whatsapp_contacts")
      .insert({
        agency_id: options.agencyId,
        phone_number: phone,
        name: lead.name || "CRM Lead",
        source: "enquiry",
        customer_type: customerType,
        linked_lead_id: lead.id,
        assigned_to: lead.assigned_to,
        opted_out: false,
      })
      .select("id,phone_number,linked_lead_id")
      .maybeSingle();

    if (inserted) {
      byPhone.set(phone, inserted as { id: string; phone_number: string; linked_lead_id: string | null });
      created += 1;
    }
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.crm_leads_synced",
    entity_type: "whatsapp_contact_batch",
    entity_id: options.agencyId,
    metadata: { created, linked_existing: linkedExisting, skipped_invalid_phone: skippedInvalidPhone },
  });

  return { created, linkedExisting, skippedInvalidPhone };
}

function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? "" : String(raw);
  const formulaSafe = /^\s*[=+\-@\t\r]/.test(str) && !/^\+\d{8,15}$/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export async function exportWhatsAppContactsCsv(options: {
  user: User;
  agencyId: string;
  rawFilters?: Partial<ContactFilterInput>;
}): Promise<{ csv: string; count: number }> {
  const all = await buildEnrichedContacts(options.agencyId);
  const filters = contactFilterSchema.parse(options.rawFilters ?? {});
  const rows = all.filter((c) => matchesContactFilters(c, filters));

  const header = [
    "Name",
    "Phone Number",
    "Customer Type",
    "Opted Out",
    "Property Marketing Consent",
    "New Property Alerts Consent",
    "Appointment Notifications Consent",
    "Service Updates Consent",
    "Preferred Locations",
    "Budget Min",
    "Budget Max",
    "Property Type",
    "Bedrooms",
    "Tags",
    "Linked CRM Lead ID",
    "Handoff Status",
  ];

  const lines = [header.map(escapeCsvCell).join(",")];
  for (const c of rows) {
    const prefs = extractPropertyPreferences(c.property_preferences);
    lines.push(
      [
        c.name,
        c.phone_number,
        c.customer_type,
        c.opted_out ? "yes" : "no",
        c.consents.property_marketing.consent_status,
        c.consents.new_property_alerts.consent_status,
        c.consents.appointment_notifications.consent_status,
        c.consents.service_updates.consent_status,
        c.preferred_locations.join("; "),
        c.budget_min ?? "",
        c.budget_max ?? "",
        prefs.property_type,
        prefs.bedrooms ?? "",
        c.tags.join("; "),
        c.linked_lead_id || "",
        c.handoff_status || "none",
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  const admin = createSupabaseAdminClient();
  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.contacts_exported",
    entity_type: "whatsapp_contact_batch",
    entity_id: options.agencyId,
    metadata: { exported_count: rows.length },
  });

  return { csv: lines.join("\r\n"), count: rows.length };
}
