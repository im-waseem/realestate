import { z } from "zod";
import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import { requireAuthorizedWhatsAppUser, WhatsAppServiceError } from "@/lib/whatsapp/onboarding";
import {
  listWhatsAppTemplates,
  submitWhatsAppTemplateToMeta,
  syncWhatsAppTemplatesFromMeta,
} from "@/lib/whatsapp/templates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const syncActionSchema = z.object({
  action: z.literal("sync"),
  connectionId: z.string().uuid("Select a valid WhatsApp connection."),
});

export async function GET(request: Request) {
  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const url = new URL(request.url);
    const data = await listWhatsAppTemplates({
      agencyId,
      rawFilters: {
        connectionId: url.searchParams.get("connectionId") || "",
        category: (url.searchParams.get("category") || "") as "" | "MARKETING" | "UTILITY" | "AUTHENTICATION",
        language: url.searchParams.get("language") || "",
        approvalStatus: (url.searchParams.get("approvalStatus") || "") as "",
        search: url.searchParams.get("search") || "",
      },
    });
    return Response.json(
      { ok: true, canManageTemplates: user.role === "agency_admin", ...data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to load WhatsApp templates.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: true });
    const rawBody = await parseJsonBody(request);
    if (!rawBody || typeof rawBody !== "object") {
      throw new WhatsAppServiceError("Request body must be a JSON object.", 400);
    }

    const action = (rawBody as Record<string, unknown>).action;
    if (action === "sync") {
      const parsedSync = syncActionSchema.safeParse(rawBody);
      if (!parsedSync.success) {
        throw new WhatsAppServiceError(parsedSync.error.issues[0]?.message || "Invalid sync request.", 400);
      }
      const synced = await syncWhatsAppTemplatesFromMeta({
        user,
        agencyId,
        connectionId: parsedSync.data.connectionId,
      });
      return Response.json({ ok: true, ...synced }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "submit") {
      const submitted = await submitWhatsAppTemplateToMeta({ user, agencyId, rawBody });
      return Response.json({ ok: true, ...submitted }, { headers: { "Cache-Control": "no-store" } });
    }

    throw new WhatsAppServiceError("Unsupported template action. Use sync or submit.", 400);
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to process WhatsApp template action.");
  }
}
