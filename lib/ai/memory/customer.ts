import "server-only";
import { z } from "zod";
import { AiServiceError } from "@/lib/ai/access";
import type { AiCustomerMemory, AiCustomerMemoryType } from "@/lib/ai/types";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const CUSTOMER_MEMORY_TYPE_VALUES = [
  "requirements",
  "budget",
  "preferred_locations",
  "property_type",
  "language",
  "recommendation",
  "conversation_summary",
  "pending_followup",
] as const;

export const createCustomerMemorySchema = z.object({
  customerKey: z.string().trim().min(2).max(160).optional(),
  whatsappContactId: z.string().uuid().nullable().optional().default(null),
  leadId: z.string().trim().max(100).nullable().optional().default(null),
  memoryType: z.enum(CUSTOMER_MEMORY_TYPE_VALUES),
  summary: z.string().trim().min(1).max(4000),
  structuredValue: z.record(z.string(), z.unknown()).optional().default({}),
  confidence: z.number().min(0).max(1).optional().default(0.9),
});

export const updateCustomerMemorySchema = z.object({
  summary: z.string().trim().min(1).max(4000).optional(),
  structuredValue: z.record(z.string(), z.unknown()).optional(),
  confidence: z.number().min(0).max(1).optional(),
  isActive: z.boolean().optional(),
});

export function resolveCustomerKey(options: {
  customerKey?: string;
  whatsappContactId?: string | null;
  leadId?: string | null;
}): string {
  if (options.customerKey?.trim()) return options.customerKey.trim().slice(0, 160);
  if (options.whatsappContactId?.trim()) return `contact:${options.whatsappContactId.trim()}`;
  if (options.leadId?.trim()) return `lead:${options.leadId.trim()}`;
  throw new AiServiceError("Provide a customerKey, whatsappContactId, or leadId.", 400);
}

export async function listCustomerMemory(options: {
  agencyId: string;
  customerKey?: string;
  whatsappContactId?: string;
  leadId?: string;
  memoryType?: AiCustomerMemoryType;
  includeInactive?: boolean;
}): Promise<AiCustomerMemory[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_customer_memory")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("updated_at", { ascending: false })
    .limit(200);

  if (options.customerKey) query = query.eq("customer_key", options.customerKey);
  if (options.whatsappContactId) query = query.eq("whatsapp_contact_id", options.whatsappContactId);
  if (options.leadId) query = query.eq("lead_id", options.leadId);
  if (options.memoryType) query = query.eq("memory_type", options.memoryType);
  if (!options.includeInactive) query = query.eq("is_active", true);

  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load customer memory: ${error.message}`, 500);
  }
  return (data || []) as AiCustomerMemory[];
}

export async function createCustomerMemory(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<AiCustomerMemory> {
  const parsed = createCustomerMemorySchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid customer memory entry.", 400);
  }
  const input = parsed.data;
  const customerKey = resolveCustomerKey({
    customerKey: input.customerKey,
    whatsappContactId: input.whatsappContactId,
    leadId: input.leadId,
  });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_customer_memory")
    .insert({
      agency_id: options.agencyId,
      customer_key: customerKey,
      whatsapp_contact_id: input.whatsappContactId,
      lead_id: input.leadId,
      memory_type: input.memoryType,
      summary: input.summary,
      structured_value: input.structuredValue,
      provenance: "manual",
      confidence: input.confidence,
      is_active: true,
      created_by: options.user.id,
      updated_by: options.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new AiServiceError(`Unable to save customer memory: ${error?.message || "unknown"}`, 500);
  }
  return data as AiCustomerMemory;
}

export async function updateCustomerMemory(options: {
  user: User;
  agencyId: string;
  memoryId: string;
  rawBody: unknown;
}): Promise<AiCustomerMemory> {
  const parsed = updateCustomerMemorySchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid customer memory update.", 400);
  }
  const input = parsed.data;
  if (Object.keys(input).length === 0) {
    throw new AiServiceError("Provide at least one memory field to update.", 400);
  }

  const admin = createSupabaseAdminClient();
  const patch: Partial<AiCustomerMemory> = { updated_by: options.user.id };
  if (input.summary !== undefined) patch.summary = input.summary;
  if (input.structuredValue !== undefined) patch.structured_value = input.structuredValue;
  if (input.confidence !== undefined) patch.confidence = input.confidence;
  if (input.isActive !== undefined) patch.is_active = input.isActive;

  const { data, error } = await admin
    .from("ai_customer_memory")
    .update(patch)
    .eq("id", options.memoryId)
    .eq("agency_id", options.agencyId)
    .select("*")
    .maybeSingle();

  if (error) {
    throw new AiServiceError(`Unable to update customer memory: ${error.message}`, 500);
  }
  if (!data) {
    throw new AiServiceError("Customer memory record not found in your agency.", 404);
  }
  return data as AiCustomerMemory;
}

export async function deleteCustomerMemory(options: {
  agencyId: string;
  memoryId: string;
}): Promise<{ deleted: true }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_customer_memory")
    .delete()
    .eq("id", options.memoryId)
    .eq("agency_id", options.agencyId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new AiServiceError(`Unable to delete customer memory: ${error.message}`, 500);
  }
  if (!data) {
    throw new AiServiceError("Customer memory record not found in your agency.", 404);
  }
  return { deleted: true };
}

/**
 * Retrieve memory strictly for ONE customer within ONE agency.
 */
export async function retrieveCustomerMemoryContext(options: {
  agencyId: string;
  customerKey?: string;
  whatsappContactId?: string | null;
  leadId?: string | null;
  limit?: number;
}): Promise<{ items: AiCustomerMemory[]; formattedContext: string }> {
  const customerKey = resolveCustomerKey(options);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_customer_memory")
    .select("*")
    .eq("agency_id", options.agencyId)
    .eq("customer_key", customerKey)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(Math.min(Math.max(options.limit ?? 12, 1), 30));

  if (error || !data?.length) {
    return { items: [], formattedContext: "" };
  }

  const items = data as AiCustomerMemory[];
  const formattedContext = items
    .map(
      (item) =>
        `[${item.memory_type} | updated=${item.updated_at} | confidence=${item.confidence}]\n${item.summary}`,
    )
    .join("\n\n");

  return { items, formattedContext };
}

function detectLanguageCode(text: string): string {
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml";
  return "en";
}

function extractBudgetAmount(text: string): number | null {
  const cr = text.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)\b/i);
  if (cr) return Math.round(Number(cr[1]) * 10_000_000);
  const lakh = text.match(/(\d+(?:\.\d+)?)\s*(?:l|lac|lakh|lakhs)\b/i);
  if (lakh) return Math.round(Number(lakh[1]) * 100_000);
  const k = text.match(/(\d+(?:\.\d+)?)\s*k\b/i);
  if (k) return Math.round(Number(k[1]) * 1_000);
  return null;
}

/**
 * Extract structured facts from a relevant conversation turn and persist them
 * strictly under `(agencyId, customerKey)`.
 */
export async function extractAndPersistCustomerMemory(options: {
  agencyId: string;
  conversationId: string;
  userMessage: string;
  assistantReply: string;
  customerKey?: string;
  whatsappContactId?: string | null;
  leadId?: string | null;
}): Promise<{ savedCount: number }> {
  const customerKey = resolveCustomerKey(options);
  const admin = createSupabaseAdminClient();
  const entries: Array<{
    memory_type: AiCustomerMemoryType;
    summary: string;
    structured_value: Record<string, unknown>;
    confidence: number;
  }> = [];

  const budget = extractBudgetAmount(options.userMessage);
  if (budget) {
    entries.push({
      memory_type: "budget",
      summary: `Customer mentioned budget around INR ${budget.toLocaleString("en-IN")}.`,
      structured_value: { budget_max: budget },
      confidence: 0.85,
    });
  }

  const locations = [...options.userMessage.matchAll(/\b(?:in|near|around|at)\s+([A-Z][a-zA-Z0-9\s-]{2,28})/g)].map(
    (m) => m[1]!.trim(),
  );
  if (locations.length > 0) {
    const uniqueLocs = [...new Set(locations)];
    entries.push({
      memory_type: "preferred_locations",
      summary: `Preferred locations: ${uniqueLocs.join(", ")}.`,
      structured_value: { locations: uniqueLocs },
      confidence: 0.85,
    });
  }

  const propTypes = ["Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Plot", "Office", "Shop", "Warehouse"];
  const matchedType = propTypes.find((t) => options.userMessage.toLowerCase().includes(t.toLowerCase()));
  const bhkMatch = options.userMessage.match(/(\d+)\s*(?:bhk|bed|bedroom|bedrooms)\b/i);
  if (matchedType || bhkMatch) {
    entries.push({
      memory_type: "property_type",
      summary: `Interested in ${bhkMatch ? `${bhkMatch[1]} BHK ` : ""}${matchedType || "residential property"}.`,
      structured_value: {
        ...(matchedType ? { property_type: matchedType } : {}),
        ...(bhkMatch ? { bedrooms: Number(bhkMatch[1]) } : {}),
      },
      confidence: 0.85,
    });
  }

  const lang = detectLanguageCode(options.userMessage);
  if (lang !== "en") {
    entries.push({
      memory_type: "language",
      summary: `Customer communicated in language code "${lang}".`,
      structured_value: { language: lang },
      confidence: 0.95,
    });
  }

  if (options.userMessage.trim().length >= 12) {
    entries.push({
      memory_type: "conversation_summary",
      summary: `Customer: "${options.userMessage.trim().slice(0, 220)}" | Assistant: "${options.assistantReply.trim().slice(0, 220)}"`,
      structured_value: { conversation_id: options.conversationId },
      confidence: 0.8,
    });
  }

  for (const item of entries) {
    await admin.from("ai_customer_memory").insert({
      agency_id: options.agencyId,
      customer_key: customerKey,
      whatsapp_contact_id: options.whatsappContactId ?? null,
      lead_id: options.leadId ?? null,
      memory_type: item.memory_type,
      summary: item.summary,
      structured_value: item.structured_value,
      provenance: "conversation_extraction",
      source_conversation_id: options.conversationId,
      confidence: item.confidence,
      is_active: true,
    });
  }

  return { savedCount: entries.length };
}
