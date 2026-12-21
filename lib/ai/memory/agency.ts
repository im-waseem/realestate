import "server-only";
import { z } from "zod";
import { AiServiceError } from "@/lib/ai/access";
import type { AiAgencyMemory, AiAgencyMemoryType } from "@/lib/ai/types";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const AGENCY_MEMORY_TYPE_VALUES = [
  "agency_info",
  "business_instructions",
  "faq",
  "property_knowledge",
  "communication_preferences",
  "approved_policy",
] as const;

export const createAgencyMemorySchema = z.object({
  memoryType: z.enum(AGENCY_MEMORY_TYPE_VALUES),
  title: z.string().trim().min(2).max(160),
  content: z.string().trim().min(2).max(12000),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
  propertyId: z.string().trim().max(100).nullable().optional().default(null),
  confidence: z.number().min(0).max(1).optional().default(1),
  isActive: z.boolean().optional().default(true),
});

export const updateAgencyMemorySchema = createAgencyMemorySchema.partial();

function tokenize(text: string): string[] {
  return [...new Set(text.toLowerCase().split(/[^a-z0-9\u0900-\u0d7f]+/).filter((w) => w.length >= 2))];
}

function scoreAgencyMemory(row: AiAgencyMemory, queryTokens: string[]): number {
  if (queryTokens.length === 0) {
    return row.memory_type === "agency_info" || row.memory_type === "business_instructions" ? 2 : 1;
  }
  const hay = `${row.title} ${row.content} ${row.tags.join(" ")}`.toLowerCase();
  let score = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) {
      score += row.title.toLowerCase().includes(token) ? 3 : 1.5;
    }
  }
  if (row.memory_type === "approved_policy" || row.memory_type === "business_instructions") {
    score += 0.5;
  }
  return score * Number(row.confidence || 1);
}

export async function listAgencyMemory(options: {
  agencyId: string;
  memoryType?: AiAgencyMemoryType;
  query?: string;
  includeInactive?: boolean;
}): Promise<AiAgencyMemory[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_agency_memory")
    .select("*")
    .eq("agency_id", options.agencyId)
    .order("updated_at", { ascending: false })
    .limit(200);

  if (options.memoryType) query = query.eq("memory_type", options.memoryType);
  if (!options.includeInactive) query = query.eq("is_active", true);

  const { data, error } = await query;
  if (error) {
    throw new AiServiceError(`Unable to load agency knowledge: ${error.message}`, 500);
  }

  let rows = ((data || []) as AiAgencyMemory[]).filter(
    (row) => row.title !== "__nammabhoomi_website_config__",
  );
  if (options.query?.trim()) {
    const tokens = tokenize(options.query);
    rows = rows
      .map((row) => ({ row, score: scoreAgencyMemory(row, tokens) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.row);
  }
  return rows;
}

export async function createAgencyMemory(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<AiAgencyMemory> {
  if (options.user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can manage agency knowledge.", 403);
  }
  const parsed = createAgencyMemorySchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid agency knowledge entry.", 400);
  }
  const input = parsed.data;
  const admin = createSupabaseAdminClient();

  if (input.propertyId) {
    const { data: prop } = await admin
      .from("properties")
      .select("id")
      .eq("id", input.propertyId)
      .eq("agency_id", options.agencyId)
      .maybeSingle();
    if (!prop) {
      throw new AiServiceError("Selected property does not belong to your agency.", 400);
    }
  }

  const { data, error } = await admin
    .from("ai_agency_memory")
    .insert({
      agency_id: options.agencyId,
      memory_type: input.memoryType,
      title: input.title,
      content: input.content,
      tags: [...new Set(input.tags)],
      property_id: input.propertyId,
      provenance: "manual",
      source_ref: "",
      confidence: input.confidence,
      is_active: input.isActive,
      created_by: options.user.id,
      updated_by: options.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new AiServiceError(`Unable to save agency knowledge: ${error?.message || "unknown"}`, 500);
  }
  return data as AiAgencyMemory;
}

export async function updateAgencyMemory(options: {
  user: User;
  agencyId: string;
  memoryId: string;
  rawBody: unknown;
}): Promise<AiAgencyMemory> {
  if (options.user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can update agency knowledge.", 403);
  }
  const parsed = updateAgencyMemorySchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid knowledge update.", 400);
  }
  const input = parsed.data;
  if (Object.keys(input).length === 0) {
    throw new AiServiceError("Provide at least one knowledge field to update.", 400);
  }

  const admin = createSupabaseAdminClient();
  const patch: Partial<AiAgencyMemory> = { updated_by: options.user.id };
  if (input.memoryType !== undefined) patch.memory_type = input.memoryType;
  if (input.title !== undefined) patch.title = input.title;
  if (input.content !== undefined) patch.content = input.content;
  if (input.tags !== undefined) patch.tags = [...new Set(input.tags)];
  if (input.confidence !== undefined) patch.confidence = input.confidence;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.propertyId !== undefined) {
    if (input.propertyId) {
      const { data: prop } = await admin
        .from("properties")
        .select("id")
        .eq("id", input.propertyId)
        .eq("agency_id", options.agencyId)
        .maybeSingle();
      if (!prop) throw new AiServiceError("Property does not belong to your agency.", 400);
    }
    patch.property_id = input.propertyId;
  }

  const { data, error } = await admin
    .from("ai_agency_memory")
    .update(patch)
    .eq("id", options.memoryId)
    .eq("agency_id", options.agencyId)
    .select("*")
    .maybeSingle();

  if (error) {
    throw new AiServiceError(`Unable to update agency knowledge: ${error.message}`, 500);
  }
  if (!data) {
    throw new AiServiceError("Knowledge entry not found in your agency.", 404);
  }
  return data as AiAgencyMemory;
}

export async function deleteAgencyMemory(options: {
  user: User;
  agencyId: string;
  memoryId: string;
}): Promise<{ deleted: true }> {
  if (options.user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can delete agency knowledge.", 403);
  }
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_agency_memory")
    .delete()
    .eq("id", options.memoryId)
    .eq("agency_id", options.agencyId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new AiServiceError(`Unable to delete agency knowledge: ${error.message}`, 500);
  }
  if (!data) {
    throw new AiServiceError("Knowledge entry not found in your agency.", 404);
  }
  return { deleted: true };
}

export async function syncAgencyKnowledgeFromCrm(options: {
  user: User;
  agencyId: string;
}): Promise<{ syncedCount: number }> {
  if (options.user.role !== "agency_admin") {
    throw new AiServiceError("Only agency administrators can sync agency knowledge.", 403);
  }
  const admin = createSupabaseAdminClient();

  const [agencyRes, propsRes] = await Promise.all([
    admin
      .from("agencies")
      .select("id,name,city,state,service_areas,working_hours,description,phone,whatsapp,website,rera_agent_number")
      .eq("id", options.agencyId)
      .maybeSingle(),
    admin
      .from("properties")
      .select("id,title,intent,type,price,beds,baths,area,locality,city,description,amenities,furnishing,negotiable,status")
      .eq("agency_id", options.agencyId)
      .eq("status", "published")
      .limit(30),
  ]);

  let syncedCount = 0;
  const agency = agencyRes.data;
  if (agency) {
    const infoLines = [
      `Agency Name: ${agency.name}`,
      agency.city || agency.state ? `Location: ${[agency.city, agency.state].filter(Boolean).join(", ")}` : "",
      agency.service_areas ? `Service Areas: ${agency.service_areas}` : "",
      agency.working_hours ? `Working Hours: ${agency.working_hours}` : "",
      agency.rera_agent_number ? `RERA Agent Registration: ${agency.rera_agent_number}` : "",
      agency.description ? `About: ${agency.description}` : "",
    ].filter(Boolean);

    if (infoLines.length > 0) {
      await admin.from("ai_agency_memory").upsert(
        {
          agency_id: options.agencyId,
          memory_type: "agency_info",
          title: `${agency.name} — Agency Profile`,
          content: infoLines.join("\n"),
          tags: ["profile", "synced"],
          provenance: "agency_profile_sync",
          source_ref: `agency_profile:${options.agencyId}`,
          confidence: 1,
          is_active: true,
          updated_by: options.user.id,
        },
        { onConflict: "agency_id,source_ref" },
      );
      syncedCount += 1;
    }
  }

  for (const prop of propsRes.data || []) {
    const summary = [
      `${prop.title} (${prop.type} for ${prop.intent})`,
      `Location: ${prop.locality}, ${prop.city}`,
      `Price: INR ${Number(prop.price).toLocaleString("en-IN")}${prop.negotiable ? " (Negotiable)" : ""}`,
      `Specs: ${prop.beds} BHK, ${prop.baths} Baths, ${prop.area} sq.ft, ${prop.furnishing}`,
      prop.amenities ? `Amenities: ${prop.amenities}` : "",
      prop.description ? `Details: ${prop.description.slice(0, 600)}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    await admin.from("ai_agency_memory").upsert(
      {
        agency_id: options.agencyId,
        memory_type: "property_knowledge",
        title: `${prop.title} — ${prop.locality}`,
        content: summary,
        tags: [prop.intent, prop.type, prop.locality, prop.city].filter(Boolean),
        property_id: prop.id,
        provenance: "property_sync",
        source_ref: `property:${prop.id}`,
        confidence: 1,
        is_active: true,
        updated_by: options.user.id,
      },
      { onConflict: "agency_id,source_ref" },
    );
    syncedCount += 1;
  }

  return { syncedCount };
}

/**
 * Retrieve agency-scoped knowledge context for RAG injection.
 */
export async function retrieveAgencyKnowledge(options: {
  agencyId: string;
  query: string;
  limit?: number;
}): Promise<{ items: AiAgencyMemory[]; formattedContext: string }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_agency_memory")
    .select("*")
    .eq("agency_id", options.agencyId)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error || !data?.length) {
    return { items: [], formattedContext: "" };
  }

  const tokens = tokenize(options.query);
  const limit = Math.min(Math.max(options.limit ?? 6, 1), 15);
  const ranked = (data as AiAgencyMemory[])
    .map((row) => ({ row, score: scoreAgencyMemory(row, tokens) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.row);

  const formattedContext = ranked
    .map((item) => `[${item.memory_type} | ${item.title} | confidence=${item.confidence}]\n${item.content}`)
    .join("\n\n---\n\n");

  return { items: ranked, formattedContext };
}
