import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  SAFE_WHATSAPP_CONNECTION_COLUMNS,
  sanitizeWhatsAppConnection,
  WhatsAppServiceError,
} from "./onboarding";
import type { WhatsAppConnectionSafe, WhatsAppContact, WhatsAppMessage } from "./types";

export const inboxFilterSchema = z.object({
  connectionId: z.string().uuid().or(z.literal("")).optional().default(""),
  handoffStatus: z
    .enum(["all", "needs_human", "assigned", "resolved", "none"])
    .optional()
    .default("all"),
  assignedTo: z.string().uuid().or(z.literal("")).optional().default(""),
  search: z.string().trim().max(100).optional().default(""),
});

export const handoffUpdateSchema = z.object({
  contactId: z.string().uuid("Valid contact ID is required."),
  assignedTo: z.string().uuid().nullable().optional(),
  handoffStatus: z.enum(["none", "needs_human", "assigned", "resolved"]).optional(),
  createLeadIfMissing: z.boolean().optional().default(false),
  aiPaused: z.boolean().optional(),
});

export type InboxConversationSummary = {
  contact: WhatsAppContact;
  connection: Pick<WhatsAppConnectionSafe, "id" | "display_phone_number" | "verified_name" | "phone_number_id"> | null;
  latestMessage: WhatsAppMessage | null;
  inboundCount: number;
  outboundCount: number;
  assigneeName: string | null;
  linkedLead: {
    id: string;
    name: string;
    status: string;
    assigned_to: string | null;
  } | null;
};

export async function listAgencyWhatsAppConversations(options: {
  agencyId: string;
  rawFilters?: Partial<z.infer<typeof inboxFilterSchema>>;
}): Promise<{
  conversations: InboxConversationSummary[];
  connections: WhatsAppConnectionSafe[];
  staff: Array<{ id: string; name: string; role: string }>;
  needsHumanCount: number;
}> {
  const filters = inboxFilterSchema.parse(options.rawFilters ?? {});
  const admin = createSupabaseAdminClient();

  const [contactsRes, messagesRes, connRes, staffRes, leadsRes] = await Promise.all([
    admin
      .from("whatsapp_contacts")
      .select("*")
      .eq("agency_id", options.agencyId)
      .order("updated_at", { ascending: false }),
    admin
      .from("whatsapp_messages")
      .select("*")
      .eq("agency_id", options.agencyId)
      .order("created_at", { ascending: false })
      .limit(1500),
    admin
      .from("whatsapp_connections")
      .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
      .eq("agency_id", options.agencyId)
      .order("is_primary", { ascending: false }),
    admin
      .from("profiles")
      .select("id,name,role")
      .eq("agency_id", options.agencyId)
      .eq("is_active", true)
      .in("role", ["agency_admin", "agent"])
      .order("name"),
    admin
      .from("leads")
      .select("id,name,status,assigned_to")
      .eq("agency_id", options.agencyId),
  ]);

  if (contactsRes.error) {
    throw new WhatsAppServiceError(`Unable to load inbox contacts: ${contactsRes.error.message}`, 500);
  }
  if (messagesRes.error) {
    throw new WhatsAppServiceError(`Unable to load WhatsApp messages: ${messagesRes.error.message}`, 500);
  }

  const contacts = (contactsRes.data || []) as WhatsAppContact[];
  const messages = (messagesRes.data || []) as WhatsAppMessage[];
  const connections = ((connRes.data || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection);
  const staff = (staffRes.data || []) as Array<{ id: string; name: string; role: string }>;
  const leads = (leadsRes.data || []) as Array<{
    id: string;
    name: string;
    status: string;
    assigned_to: string | null;
  }>;

  const connById = new Map(connections.map((c) => [c.id, c]));
  const staffById = new Map(staff.map((s) => [s.id, s.name]));
  const leadById = new Map(leads.map((l) => [l.id, l]));

  const msgsByContact = new Map<string, WhatsAppMessage[]>();
  for (const msg of messages) {
    if (!msg.contact_id) continue;
    const list = msgsByContact.get(msg.contact_id) || [];
    list.push(msg);
    msgsByContact.set(msg.contact_id, list);
  }

  let summaries: InboxConversationSummary[] = contacts
    .filter((c) => msgsByContact.has(c.id) || (c.handoff_status && c.handoff_status !== "none"))
    .map((contact) => {
      const contactMsgs = msgsByContact.get(contact.id) || [];
      const latestMessage = contactMsgs[0] || null;
      const conn = latestMessage ? connById.get(latestMessage.connection_id) ?? null : null;
      const linkedLead = contact.linked_lead_id ? leadById.get(contact.linked_lead_id) ?? null : null;
      const effectiveAssignee = contact.assigned_to || linkedLead?.assigned_to || null;
      return {
        contact,
        connection: conn
          ? {
              id: conn.id,
              display_phone_number: conn.display_phone_number,
              verified_name: conn.verified_name,
              phone_number_id: conn.phone_number_id,
            }
          : null,
        latestMessage,
        inboundCount: contactMsgs.filter((m) => m.direction === "inbound").length,
        outboundCount: contactMsgs.filter((m) => m.direction === "outbound").length,
        assigneeName: effectiveAssignee ? staffById.get(effectiveAssignee) ?? null : null,
        linkedLead,
      };
    });

  const needsHumanCount = summaries.filter((s) => s.contact.handoff_status === "needs_human").length;

  if (filters.connectionId) {
    summaries = summaries.filter((s) => s.connection?.id === filters.connectionId);
  }
  if (filters.handoffStatus !== "all") {
    summaries = summaries.filter((s) => (s.contact.handoff_status || "none") === filters.handoffStatus);
  }
  if (filters.assignedTo) {
    summaries = summaries.filter((s) => (s.contact.assigned_to || s.linkedLead?.assigned_to) === filters.assignedTo);
  }
  if (filters.search) {
    const q = filters.search.toLowerCase();
    summaries = summaries.filter((s) =>
      `${s.contact.name} ${s.contact.phone_number} ${s.connection?.display_phone_number || ""}`
        .toLowerCase()
        .includes(q),
    );
  }

  return {
    conversations: summaries,
    connections,
    staff,
    needsHumanCount,
  };
}

export async function getWhatsAppConversationDetail(options: {
  agencyId: string;
  contactId: string;
}): Promise<{
  contact: WhatsAppContact;
  messages: WhatsAppMessage[];
  connections: WhatsAppConnectionSafe[];
  staff: Array<{ id: string; name: string; role: string }>;
  linkedLead: {
    id: string;
    name: string;
    status: string;
    requirements: string;
    assigned_to: string | null;
  } | null;
}> {
  const admin = createSupabaseAdminClient();
  const [contactRes, msgsRes, connRes, staffRes] = await Promise.all([
    admin
      .from("whatsapp_contacts")
      .select("*")
      .eq("id", options.contactId)
      .eq("agency_id", options.agencyId)
      .maybeSingle(),
    admin
      .from("whatsapp_messages")
      .select("*")
      .eq("agency_id", options.agencyId)
      .eq("contact_id", options.contactId)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("whatsapp_connections")
      .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
      .eq("agency_id", options.agencyId),
    admin
      .from("profiles")
      .select("id,name,role")
      .eq("agency_id", options.agencyId)
      .eq("is_active", true)
      .in("role", ["agency_admin", "agent"])
      .order("name"),
  ]);

  if (contactRes.error) {
    throw new WhatsAppServiceError(`Unable to load contact conversation: ${contactRes.error.message}`, 500);
  }
  if (!contactRes.data) {
    throw new WhatsAppServiceError("Conversation contact not found in your agency.", 404);
  }

  const contact = contactRes.data as WhatsAppContact;
  let linkedLead = null;
  if (contact.linked_lead_id) {
    const { data: leadRow } = await admin
      .from("leads")
      .select("id,name,status,requirements,assigned_to")
      .eq("id", contact.linked_lead_id)
      .eq("agency_id", options.agencyId)
      .maybeSingle();
    linkedLead = (leadRow as typeof linkedLead) || null;
  }

  return {
    contact,
    messages: (msgsRes.data || []) as WhatsAppMessage[],
    connections: ((connRes.data || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection),
    staff: (staffRes.data || []) as Array<{ id: string; name: string; role: string }>,
    linkedLead,
  };
}

export async function updateConversationHandoff(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
}): Promise<{ contact: WhatsAppContact }> {
  const parsed = handoffUpdateSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid handoff update.", 400);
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
    throw new WhatsAppServiceError(`Unable to load conversation contact: ${contactErr.message}`, 500);
  }
  if (!contactRow) {
    throw new WhatsAppServiceError("Conversation contact not found in your agency.", 404);
  }
  const contact = contactRow as WhatsAppContact;

  // Enforce CRM agent permissions:
  // agency_admin can assign/reassign anyone in the agency; agent can claim unassigned or manage self-assigned.
  const isAdmin = options.user.role === "agency_admin";
  if (!isAdmin) {
    if (contact.assigned_to && contact.assigned_to !== options.user.id) {
      throw new WhatsAppServiceError(
        "This conversation is assigned to another teammate. Ask an agency administrator to reassign it.",
        403,
      );
    }
    if (contact.linked_lead_id) {
      const { data: linkedLeadRow } = await admin
        .from("leads")
        .select("id,assigned_to")
        .eq("id", contact.linked_lead_id)
        .eq("agency_id", options.agencyId)
        .maybeSingle();
      if (linkedLeadRow?.assigned_to && linkedLeadRow.assigned_to !== options.user.id) {
        throw new WhatsAppServiceError(
          "This contact's linked CRM enquiry is assigned to another teammate.",
          403,
        );
      }
    }
    if (input.assignedTo !== undefined && input.assignedTo !== null && input.assignedTo !== options.user.id) {
      throw new WhatsAppServiceError("Agents can only assign conversations to themselves.", 403);
    }
  }

  const patch: Partial<WhatsAppContact> = {};
  if (input.assignedTo !== undefined) {
    if (input.assignedTo !== null) {
      const { data: staffMember } = await admin
        .from("profiles")
        .select("id,agency_id,is_active,role")
        .eq("id", input.assignedTo)
        .eq("agency_id", options.agencyId)
        .eq("is_active", true)
        .maybeSingle();

      if (!staffMember || !["agency_admin", "agent"].includes(staffMember.role)) {
        throw new WhatsAppServiceError("Selected staff member does not belong to your active agency.", 403);
      }
      patch.assigned_to = staffMember.id;
      if (!input.handoffStatus && (contact.handoff_status === "none" || contact.handoff_status === "needs_human")) {
        patch.handoff_status = "assigned";
      }
    } else {
      patch.assigned_to = null;
    }
  }

  if (input.handoffStatus) {
    patch.handoff_status = input.handoffStatus;
    if (input.handoffStatus === "resolved") {
      patch.handoff_resolved_at = new Date().toISOString();
      if (input.aiPaused === undefined) patch.ai_paused = false;
    }
    if (input.handoffStatus === "needs_human") {
      if (!contact.handoff_requested_at) patch.handoff_requested_at = new Date().toISOString();
      if (input.aiPaused === undefined) patch.ai_paused = true;
    }
  }
  if (input.aiPaused !== undefined) {
    patch.ai_paused = input.aiPaused;
  }

  let linkedLeadId = contact.linked_lead_id;
  if (input.createLeadIfMissing && !linkedLeadId) {
    const leadId = randomUUID();
    const { data: createdLead, error: leadErr } = await admin
      .from("leads")
      .insert({
        id: leadId,
        agency_id: options.agencyId,
        assigned_to: (patch.assigned_to as string | null | undefined) ?? contact.assigned_to ?? options.user.id,
        name: (contact.name || "WhatsApp Enquiry").trim().slice(0, 100) || "WhatsApp Enquiry",
        phone: contact.phone_number,
        source: "phone",
        intent: contact.customer_type === "tenant" ? "rent" : "buy",
        status: "new",
        requirements: contact.preferred_locations.length
          ? `WhatsApp enquiry (${contact.preferred_locations.join(", ")})`
          : "WhatsApp customer enquiry (human handoff)",
      })
      .select("id")
      .single();

    if (!leadErr && createdLead?.id) {
      linkedLeadId = createdLead.id;
      patch.linked_lead_id = linkedLeadId;
    }
  } else if (linkedLeadId && input.assignedTo !== undefined) {
    await admin
      .from("leads")
      .update({ assigned_to: input.assignedTo })
      .eq("id", linkedLeadId)
      .eq("agency_id", options.agencyId);
  }

  if (Object.keys(patch).length === 0) {
    throw new WhatsAppServiceError(
      "Provide an assignee, handoff status, or CRM lead creation option to update.",
      400,
    );
  }

  const { data: updated, error: updateErr } = await admin
    .from("whatsapp_contacts")
    .update(patch)
    .eq("id", contact.id)
    .eq("agency_id", options.agencyId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new WhatsAppServiceError(`Unable to update conversation handoff: ${updateErr?.message || "unknown"}`, 500);
  }

  if (patch.ai_paused !== undefined) {
    await admin
      .from("ai_conversations")
      .update({ status: patch.ai_paused ? "paused_for_human" : "active" })
      .eq("agency_id", options.agencyId)
      .eq("whatsapp_contact_id", contact.id)
      .in("status", ["active", "paused_for_human"]);
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.inbox_handoff_updated",
    entity_type: "whatsapp_contact",
    entity_id: contact.id,
    metadata: {
      assigned_to: (updated as WhatsAppContact).assigned_to,
      handoff_status: (updated as WhatsAppContact).handoff_status,
      linked_lead_id: linkedLeadId,
    },
  });

  return { contact: updated as WhatsAppContact };
}
