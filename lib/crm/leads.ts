import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nextStage } from "@/lib/stages";
import type { Database } from "@/lib/supabase/database.types";

type DbClient = SupabaseClient<Database>;

export const LEAD_SOURCES = ["walk_in", "phone", "website", "referral", "other"] as const;
export const LEAD_INTENTS = ["buy", "sell", "rent", "lease"] as const;
export const LEAD_STATUSES = [
  "new",
  "contacted",
  "visit",
  "visit scheduled",
  "negotiating",
  "closed",
  "lost",
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];
export type LeadIntent = (typeof LEAD_INTENTS)[number];
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export class CrmServiceError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "CrmServiceError";
    this.status = status;
  }
}

export function normalizeLeadPhoneOrThrow(rawPhone: string): string {
  const phone = rawPhone.trim();
  if (!/^[+\d ()-]{7,25}$/.test(phone)) {
    throw new CrmServiceError("Enter a valid phone number.", 400);
  }
  return phone;
}

export async function recordCrmActivity(
  client: DbClient,
  agencyId: string | null,
  actor: string,
  action: string,
) {
  const { error } = await client
    .from("activity")
    .insert({ id: randomUUID(), agency_id: agencyId, actor, action });
  if (error) {
    throw new CrmServiceError(error.message, 500);
  }
}

export type CreateAgencyLeadInput = {
  agencyId: string;
  actorName: string;
  requireApprovedAgency?: boolean;
  name: string;
  phone: string;
  email?: string;
  clientAddress?: string;
  source: LeadSource;
  intent: LeadIntent;
  requirements: string;
  propertyId?: string | null;
  assignedTo?: string | null;
  status?: LeadStatus;
  notes?: string;
};

export async function createAgencyLeadRecord(
  client: DbClient,
  input: CreateAgencyLeadInput,
): Promise<{ id: string; agency_id: string; status: string }> {
  const { data: agency, error: agencyError } = await client
    .from("agencies")
    .select("id,status")
    .eq("id", input.agencyId)
    .maybeSingle();

  if (agencyError) throw new CrmServiceError(agencyError.message, 500);
  if (!agency || (input.requireApprovedAgency !== false && agency.status !== "approved")) {
    throw new CrmServiceError("Select an approved agency.", 400);
  }

  const name = input.name.trim();
  if (!name || name.length > 100) {
    throw new CrmServiceError("Provide a valid customer name (1-100 characters).", 400);
  }
  const phone = normalizeLeadPhoneOrThrow(input.phone);
  const email = (input.email || "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new CrmServiceError("Enter a valid email address.", 400);
  }
  const requirements = input.requirements.trim();
  if (!requirements || requirements.length > 2000) {
    throw new CrmServiceError("Provide customer requirements (1-2000 characters).", 400);
  }

  const propertyId = input.propertyId?.trim() || null;
  if (propertyId) {
    const { data: property, error: propertyError } = await client
      .from("properties")
      .select("id")
      .eq("id", propertyId)
      .eq("agency_id", input.agencyId)
      .maybeSingle();
    if (propertyError) throw new CrmServiceError(propertyError.message, 500);
    if (!property) throw new CrmServiceError("Select a property from this agency.", 400);
  }

  const assignedTo = input.assignedTo?.trim() || null;
  if (assignedTo) {
    const { data: assignee, error: assigneeError } = await client
      .from("profiles")
      .select("id,agency_id,role")
      .eq("id", assignedTo)
      .maybeSingle();
    if (assigneeError) throw new CrmServiceError(assigneeError.message, 500);
    if (!assignee || assignee.role === "super_admin" || assignee.agency_id !== input.agencyId) {
      throw new CrmServiceError("Choose a team member from this agency.", 400);
    }
  }

  const leadId = randomUUID();
  const status = input.status ?? "new";
  const { error } = await client.from("leads").insert({
    id: leadId,
    agency_id: input.agencyId,
    property_id: propertyId,
    assigned_to: assignedTo,
    name,
    phone,
    email,
    client_address: (input.clientAddress || "").trim().slice(0, 500),
    source: input.source,
    intent: input.intent,
    requirements,
    status,
    notes: (input.notes || "").trim().slice(0, 4000),
  });

  if (error) {
    if (/Agency enquiry limit reached/i.test(error.message)) {
      throw new CrmServiceError(error.message, 409);
    }
    throw new CrmServiceError(error.message, 500);
  }

  await recordCrmActivity(client, input.agencyId, input.actorName, `Recorded customer requirement for ${name}`);
  return { id: leadId, agency_id: input.agencyId, status };
}

export type UpdateAgencyLeadInput = {
  leadId: string;
  agencyId: string | null;
  isSuperAdmin?: boolean;
  actorName: string;
  name?: string;
  phone?: string;
  email?: string;
  clientAddress?: string;
  source?: LeadSource;
  intent?: LeadIntent;
  requirements?: string;
  status?: LeadStatus;
  notes?: string;
  assignedTo?: string | null;
  propertyId?: string | null;
};

export async function updateAgencyLeadRecord(
  client: DbClient,
  input: UpdateAgencyLeadInput,
): Promise<{ id: string; agency_id: string; status: string }> {
  const { data: lead, error: leadError } = await client
    .from("leads")
    .select("id,agency_id,status")
    .eq("id", input.leadId)
    .maybeSingle();

  if (leadError) throw new CrmServiceError(leadError.message, 500);
  if (!lead || (!input.isSuperAdmin && lead.agency_id !== input.agencyId)) {
    throw new CrmServiceError("Enquiry not found.", 404);
  }

  const patch: Database["public"]["Tables"]["leads"]["Update"] = {};
  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed || trimmed.length > 100) throw new CrmServiceError("Invalid enquiry name.", 400);
    patch.name = trimmed;
  }
  if (input.phone !== undefined) {
    patch.phone = normalizeLeadPhoneOrThrow(input.phone);
  }
  if (input.email !== undefined) {
    const trimmedEmail = input.email.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new CrmServiceError("Enter a valid email address.", 400);
    }
    patch.email = trimmedEmail;
  }
  if (input.clientAddress !== undefined) patch.client_address = input.clientAddress.trim().slice(0, 500);
  if (input.source !== undefined) patch.source = input.source;
  if (input.intent !== undefined) patch.intent = input.intent;
  if (input.requirements !== undefined) {
    const req = input.requirements.trim();
    if (!req || req.length > 2000) throw new CrmServiceError("Invalid requirements text.", 400);
    patch.requirements = req;
  }
  if (input.status !== undefined) patch.status = input.status;
  if (input.notes !== undefined) patch.notes = input.notes.trim().slice(0, 4000);

  if (input.assignedTo !== undefined) {
    const assignedTo = input.assignedTo?.trim() || null;
    if (assignedTo) {
      const { data: assignee, error: assigneeError } = await client
        .from("profiles")
        .select("id,agency_id,role")
        .eq("id", assignedTo)
        .maybeSingle();
      if (assigneeError) throw new CrmServiceError(assigneeError.message, 500);
      if (!assignee || assignee.role === "super_admin" || assignee.agency_id !== lead.agency_id) {
        throw new CrmServiceError("Choose a team member from this agency.", 400);
      }
    }
    patch.assigned_to = assignedTo;
  }

  if (input.propertyId !== undefined) {
    const propertyId = input.propertyId?.trim() || null;
    if (propertyId) {
      const { data: property, error: propertyError } = await client
        .from("properties")
        .select("id")
        .eq("id", propertyId)
        .eq("agency_id", lead.agency_id)
        .maybeSingle();
      if (propertyError) throw new CrmServiceError(propertyError.message, 500);
      if (!property) throw new CrmServiceError("Choose a property from this agency.", 400);
    }
    patch.property_id = propertyId;
  }

  if (Object.keys(patch).length === 0) {
    throw new CrmServiceError("Provide at least one enquiry field to update.", 400);
  }

  const { error } = await client.from("leads").update(patch).eq("id", input.leadId);
  if (error) throw new CrmServiceError(error.message, 500);

  const nextStatus = String(patch.status ?? lead.status);
  await recordCrmActivity(
    client,
    lead.agency_id,
    input.actorName,
    `Updated enquiry ${input.leadId.slice(0, 8)} to ${nextStatus}`,
  );
  return { id: input.leadId, agency_id: lead.agency_id, status: nextStatus };
}

export async function advanceAgencyLeadStage(
  client: DbClient,
  input: { leadId: string; agencyId: string | null; isSuperAdmin?: boolean; actorName: string },
) {
  const { data: lead, error: leadError } = await client
    .from("leads")
    .select("agency_id,status")
    .eq("id", input.leadId)
    .maybeSingle();
  if (leadError) throw new CrmServiceError(leadError.message, 500);
  if (!lead || (!input.isSuperAdmin && lead.agency_id !== input.agencyId)) {
    throw new CrmServiceError("Enquiry not found.", 404);
  }
  const next = nextStage(lead.status);
  const { error } = await client.from("leads").update({ status: next }).eq("id", input.leadId);
  if (error) throw new CrmServiceError(error.message, 500);
  await recordCrmActivity(
    client,
    lead.agency_id,
    input.actorName,
    `Advanced customer ${input.leadId.slice(0, 8)} to ${next}`,
  );
  return { id: input.leadId, agency_id: lead.agency_id, status: next };
}

export async function reopenAgencyLeadRecord(
  client: DbClient,
  input: { leadId: string; agencyId: string | null; isSuperAdmin?: boolean; actorName: string },
) {
  const { data: lead, error: leadError } = await client
    .from("leads")
    .select("agency_id")
    .eq("id", input.leadId)
    .maybeSingle();
  if (leadError) throw new CrmServiceError(leadError.message, 500);
  if (!lead || (!input.isSuperAdmin && lead.agency_id !== input.agencyId)) {
    throw new CrmServiceError("Enquiry not found.", 404);
  }
  const { error } = await client.from("leads").update({ status: "new" }).eq("id", input.leadId);
  if (error) throw new CrmServiceError(error.message, 500);
  await recordCrmActivity(client, lead.agency_id, input.actorName, `Reopened customer ${input.leadId.slice(0, 8)}`);
  return { id: input.leadId, agency_id: lead.agency_id, status: "new" };
}

export async function deleteAgencyLeadRecord(
  client: DbClient,
  input: { leadId: string; agencyId: string | null; isSuperAdmin?: boolean; actorName: string },
) {
  const { data: lead, error: leadError } = await client
    .from("leads")
    .select("agency_id")
    .eq("id", input.leadId)
    .maybeSingle();
  if (leadError) throw new CrmServiceError(leadError.message, 500);
  if (!lead || (!input.isSuperAdmin && lead.agency_id !== input.agencyId)) {
    throw new CrmServiceError("Enquiry not found.", 404);
  }
  const { data, error } = await client.from("leads").delete().eq("id", input.leadId).select("id").maybeSingle();
  if (error) throw new CrmServiceError(error.message, 500);
  if (!data) throw new CrmServiceError("Enquiry not found.", 404);
  await recordCrmActivity(client, lead.agency_id, input.actorName, `Deleted enquiry ${input.leadId.slice(0, 8)}`);
  return { id: input.leadId, agency_id: lead.agency_id };
}
