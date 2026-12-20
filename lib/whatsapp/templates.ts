import "server-only";
import { z } from "zod";
import type { User } from "@/lib/db";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getWhatsAppConfigStatus, getWhatsAppServerConfig } from "./config";
import { decryptWhatsAppToken } from "./crypto";
import {
  createWabaTemplate,
  fetchWabaTemplates,
  MetaGraphApiError,
  type MetaFetchLike,
} from "./meta-client";
import {
  SAFE_WHATSAPP_CONNECTION_COLUMNS,
  sanitizeWhatsAppConnection,
  WhatsAppServiceError,
} from "./onboarding";
import {
  decryptConnectionProviderCredentials,
  getWhatsAppProviderAdapter,
} from "./providers/registry";
import type { WhatsAppProviderId } from "./types";
import type { WhatsAppConnection, WhatsAppConnectionSafe, WhatsAppTemplate } from "./types";

export const templateFilterSchema = z.object({
  connectionId: z.string().uuid().or(z.literal("")).optional().default(""),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]).or(z.literal("")).optional().default(""),
  language: z.string().trim().max(20).optional().default(""),
  approvalStatus: z
    .enum(["APPROVED", "PENDING", "REJECTED", "PAUSED", "DISABLED", "IN_APPEAL", "LIMIT_EXCEEDED", "DELETED"])
    .or(z.literal(""))
    .optional()
    .default(""),
  search: z.string().trim().max(100).optional().default(""),
});

export const templateSubmitSchema = z.object({
  connectionId: z.string().uuid("Select a connected WhatsApp Business number."),
  templateName: z
    .string()
    .trim()
    .min(2)
    .max(512)
    .regex(/^[a-z0-9_]+$/, "Template name must contain only lowercase letters, numbers, and underscores."),
  category: z.enum(["MARKETING", "UTILITY", "AUTHENTICATION"]),
  language: z.string().trim().min(2).max(20),
  headerText: z.string().trim().max(60).optional().default(""),
  headerExample: z.string().trim().max(120).optional().default(""),
  bodyText: z.string().trim().min(5, "Template body is required.").max(1024),
  bodyExamples: z.array(z.string().trim().min(1).max(200)).max(10).optional().default([]),
  footerText: z.string().trim().max(60).optional().default(""),
  buttons: z
    .array(
      z.object({
        type: z.enum(["QUICK_REPLY", "URL", "PHONE_NUMBER"]),
        text: z.string().trim().min(1).max(25),
        url: z.string().trim().url().optional(),
        phoneNumber: z.string().trim().max(25).optional(),
      }),
    )
    .max(3)
    .optional()
    .default([]),
});

export async function listWhatsAppTemplates(options: {
  agencyId: string;
  rawFilters?: Partial<z.infer<typeof templateFilterSchema>>;
}): Promise<{
  connections: WhatsAppConnectionSafe[];
  templates: WhatsAppTemplate[];
  configReady: boolean;
}> {
  const filters = templateFilterSchema.parse(options.rawFilters ?? {});
  const admin = createSupabaseAdminClient();

  const [connRes, tplRes] = await Promise.all([
    admin
      .from("whatsapp_connections")
      .select(SAFE_WHATSAPP_CONNECTION_COLUMNS)
      .eq("agency_id", options.agencyId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: false }),
    admin
      .from("whatsapp_templates")
      .select("*")
      .eq("agency_id", options.agencyId)
      .order("updated_at", { ascending: false }),
  ]);

  if (connRes.error) {
    throw new WhatsAppServiceError(`Unable to load WhatsApp connections: ${connRes.error.message}`, 500);
  }
  if (tplRes.error) {
    throw new WhatsAppServiceError(`Unable to load WhatsApp templates: ${tplRes.error.message}`, 500);
  }

  const connections = ((connRes.data || []) as Record<string, unknown>[]).map(sanitizeWhatsAppConnection);
  let templates = (tplRes.data || []) as WhatsAppTemplate[];

  if (filters.connectionId) {
    templates = templates.filter((t) => t.connection_id === filters.connectionId);
  }
  if (filters.category) {
    templates = templates.filter((t) => t.category === filters.category);
  }
  if (filters.language) {
    const langQ = filters.language.toLowerCase();
    templates = templates.filter((t) => t.language.toLowerCase().includes(langQ));
  }
  if (filters.approvalStatus) {
    templates = templates.filter((t) => t.approval_status === filters.approvalStatus);
  }
  if (filters.search) {
    const q = filters.search.toLowerCase();
    templates = templates.filter((t) => t.template_name.toLowerCase().includes(q));
  }

  return {
    connections,
    templates,
    configReady: getWhatsAppConfigStatus().embeddedSignupReady,
  };
}

async function resolveAgencyConnectionSecret(options: {
  agencyId: string;
  connectionId: string;
}) {
  const admin = createSupabaseAdminClient();
  const { data: conn, error } = await admin
    .from("whatsapp_connections")
    .select("id,agency_id,provider,waba_id,connection_status,encrypted_access_token")
    .eq("id", options.connectionId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (error) {
    throw new WhatsAppServiceError(`Unable to load WhatsApp connection: ${error.message}`, 500);
  }
  if (!conn) {
    throw new WhatsAppServiceError("WhatsApp connection not found in your agency.", 404);
  }
  if (conn.provider && conn.provider !== "meta_cloud") {
    throw new WhatsAppServiceError(
      "This provider does not support live Meta template synchronization. Register your approved template name directly in NammaBhoomi Templates.",
      400,
    );
  }
  if (conn.connection_status !== "connected" || !conn.encrypted_access_token) {
    throw new WhatsAppServiceError(
      "This WhatsApp connection is not active. Reconnect it before syncing or submitting templates.",
      409,
    );
  }

  const serverConfig = getWhatsAppServerConfig();
  const accessToken = decryptWhatsAppToken(conn.encrypted_access_token, {
    aad: `${options.agencyId}:${conn.id}`,
  });

  return { conn, accessToken, serverConfig };
}

export async function syncWhatsAppTemplatesFromMeta(options: {
  user: User;
  agencyId: string;
  connectionId: string;
  fetchImpl?: MetaFetchLike;
}): Promise<{ syncedCount: number; templates: WhatsAppTemplate[] }> {
  const admin = createSupabaseAdminClient();
  const { data: connRow, error: connErr } = await admin
    .from("whatsapp_connections")
    .select("*")
    .eq("id", options.connectionId)
    .eq("agency_id", options.agencyId)
    .maybeSingle();

  if (connErr) {
    throw new WhatsAppServiceError(`Unable to load WhatsApp connection: ${connErr.message}`, 500);
  }
  if (!connRow) {
    throw new WhatsAppServiceError("WhatsApp connection not found in your agency.", 404);
  }
  const fullConn = connRow as WhatsAppConnection;
  if (fullConn.connection_status !== "connected" || !fullConn.encrypted_access_token) {
    throw new WhatsAppServiceError(
      "This WhatsApp connection is not active. Reconnect it before syncing templates.",
      409,
    );
  }

  const providerId = (fullConn.provider || "meta_cloud") as WhatsAppProviderId;
  let metaTemplates;

  if (providerId === "meta_cloud") {
    const serverConfig = getWhatsAppServerConfig();
    const accessToken = decryptWhatsAppToken(fullConn.encrypted_access_token, {
      aad: `${options.agencyId}:${fullConn.id}`,
    });
    try {
      metaTemplates = await fetchWabaTemplates({
        wabaId: fullConn.waba_id,
        accessToken,
        config: serverConfig,
        fetchImpl: options.fetchImpl,
      });
    } catch (err) {
      if (err instanceof MetaGraphApiError) {
        throw new WhatsAppServiceError(err.message, err.status);
      }
      throw err;
    }
  } else {
    const adapter = getWhatsAppProviderAdapter(providerId);
    if (!adapter.metadata.capabilities.templateSync || !adapter.fetchTemplates) {
      throw new WhatsAppServiceError(
        `${adapter.metadata.name} does not support automatic template sync. Register your approved template name directly in NammaBhoomi.`,
        400,
      );
    }
    const credentials = decryptConnectionProviderCredentials(fullConn);
    const synced = await adapter.fetchTemplates({
      connection: fullConn,
      credentials,
      fetchImpl: options.fetchImpl,
    });
    metaTemplates = synced.map((t) => ({
      metaTemplateId: t.externalTemplateId,
      templateName: t.templateName,
      category: t.category,
      language: t.language,
      components: t.components,
      approvalStatus: t.approvalStatus,
      rejectionReason: t.rejectionReason,
    }));
  }

  const conn = fullConn;
  const nowIso = new Date().toISOString();

  for (const tpl of metaTemplates) {
    const { data: existing } = await admin
      .from("whatsapp_templates")
      .select("id")
      .eq("agency_id", options.agencyId)
      .eq("connection_id", conn.id)
      .eq("template_name", tpl.templateName)
      .eq("language", tpl.language)
      .maybeSingle();

    const rowData = {
      agency_id: options.agencyId,
      connection_id: conn.id,
      meta_template_id: tpl.metaTemplateId,
      template_name: tpl.templateName,
      category: tpl.category,
      language: tpl.language,
      components: tpl.components,
      approval_status: tpl.approvalStatus,
      rejection_reason: tpl.rejectionReason,
      last_synced_at: nowIso,
    };

    if (existing?.id) {
      await admin
        .from("whatsapp_templates")
        .update(rowData)
        .eq("id", existing.id)
        .eq("agency_id", options.agencyId);
    } else {
      await admin.from("whatsapp_templates").insert(rowData);
    }
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.templates_synced",
    entity_type: "whatsapp_connection",
    entity_id: conn.id,
    metadata: {
      waba_id: conn.waba_id,
      synced_count: metaTemplates.length,
    },
  });

  const { data: updatedRows } = await admin
    .from("whatsapp_templates")
    .select("*")
    .eq("agency_id", options.agencyId)
    .eq("connection_id", conn.id)
    .order("updated_at", { ascending: false });

  return {
    syncedCount: metaTemplates.length,
    templates: (updatedRows || []) as WhatsAppTemplate[],
  };
}

function extractPlaceholderIndices(text: string): number[] {
  const matches = [...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
  return [...new Set(matches)].sort((a, b) => a - b);
}

export async function submitWhatsAppTemplateToMeta(options: {
  user: User;
  agencyId: string;
  rawBody: unknown;
  fetchImpl?: MetaFetchLike;
}): Promise<{ template: WhatsAppTemplate }> {
  const parsed = templateSubmitSchema.safeParse(options.rawBody);
  if (!parsed.success) {
    throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid template specification.", 400);
  }
  const input = parsed.data;

  const { conn, accessToken, serverConfig } = await resolveAgencyConnectionSecret({
    agencyId: options.agencyId,
    connectionId: input.connectionId,
  });

  const components: Record<string, unknown>[] = [];
  if (input.headerText) {
    const headerPlaceholders = extractPlaceholderIndices(input.headerText);
    if (headerPlaceholders.length > 0 && !input.headerExample) {
      throw new WhatsAppServiceError("Provide sample text for header variables before submitting to Meta.", 400);
    }
    components.push({
      type: "HEADER",
      format: "TEXT",
      text: input.headerText,
      ...(headerPlaceholders.length > 0 ? { example: { header_text: [input.headerExample] } } : {}),
    });
  }

  const bodyPlaceholders = extractPlaceholderIndices(input.bodyText);
  if (bodyPlaceholders.length > 0 && input.bodyExamples.length < bodyPlaceholders.length) {
    throw new WhatsAppServiceError(
      `Provide ${bodyPlaceholders.length} sample value(s) matching body placeholders ({{1}}..).`,
      400,
    );
  }
  components.push({
    type: "BODY",
    text: input.bodyText,
    ...(bodyPlaceholders.length > 0
      ? { example: { body_text: [input.bodyExamples.slice(0, bodyPlaceholders.length)] } }
      : {}),
  });

  if (input.footerText) {
    components.push({ type: "FOOTER", text: input.footerText });
  }

  if (input.buttons.length > 0) {
    components.push({
      type: "BUTTONS",
      buttons: input.buttons.map((btn) => {
        if (btn.type === "URL") {
          return { type: "URL", text: btn.text, url: btn.url };
        }
        if (btn.type === "PHONE_NUMBER") {
          return { type: "PHONE_NUMBER", text: btn.text, phone_number: btn.phoneNumber };
        }
        return { type: "QUICK_REPLY", text: btn.text };
      }),
    });
  }

  let submitted;
  try {
    submitted = await createWabaTemplate({
      wabaId: conn.waba_id,
      accessToken,
      config: serverConfig,
      payload: {
        name: input.templateName,
        category: input.category,
        language: input.language,
        components,
      },
      fetchImpl: options.fetchImpl,
    });
  } catch (err) {
    if (err instanceof MetaGraphApiError) {
      throw new WhatsAppServiceError(err.message, err.status);
    }
    throw err;
  }

  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();
  const rowData = {
    agency_id: options.agencyId,
    connection_id: conn.id,
    meta_template_id: submitted.metaTemplateId,
    template_name: input.templateName,
    category: input.category,
    language: input.language,
    components,
    approval_status: submitted.approvalStatus,
    rejection_reason: "",
    last_synced_at: nowIso,
  };

  const { data: existing } = await admin
    .from("whatsapp_templates")
    .select("id")
    .eq("agency_id", options.agencyId)
    .eq("connection_id", conn.id)
    .eq("template_name", input.templateName)
    .eq("language", input.language)
    .maybeSingle();

  let savedRow: WhatsAppTemplate | null = null;
  if (existing?.id) {
    const { data, error } = await admin
      .from("whatsapp_templates")
      .update(rowData)
      .eq("id", existing.id)
      .eq("agency_id", options.agencyId)
      .select("*")
      .single();
    if (error) throw new WhatsAppServiceError(`Unable to save submitted template: ${error.message}`, 500);
    savedRow = data as WhatsAppTemplate;
  } else {
    const { data, error } = await admin
      .from("whatsapp_templates")
      .insert(rowData)
      .select("*")
      .single();
    if (error) throw new WhatsAppServiceError(`Unable to save submitted template: ${error.message}`, 500);
    savedRow = data as WhatsAppTemplate;
  }

  await admin.from("whatsapp_audit_logs").insert({
    agency_id: options.agencyId,
    actor_id: options.user.id,
    actor_role: options.user.role,
    event_type: "whatsapp.template_submitted",
    entity_type: "whatsapp_template",
    entity_id: savedRow.id,
    metadata: {
      connection_id: conn.id,
      template_name: input.templateName,
      category: input.category,
      language: input.language,
      meta_status: submitted.approvalStatus,
    },
  });

  return { template: savedRow };
}
