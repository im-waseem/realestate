import { z } from "zod";
import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import {
  getWhatsAppConversationDetail,
  listAgencyWhatsAppConversations,
  updateConversationHandoff,
} from "@/lib/whatsapp/inbox";
import { requireAuthorizedWhatsAppUser, WhatsAppServiceError } from "@/lib/whatsapp/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const url = new URL(request.url);
    const contactId = url.searchParams.get("contactId")?.trim() || "";

    if (contactId) {
      const validId = z.string().uuid().safeParse(contactId);
      if (!validId.success) {
        throw new WhatsAppServiceError("Invalid contactId query parameter.", 400);
      }
      const detail = await getWhatsAppConversationDetail({
        agencyId,
        contactId: validId.data,
      });
      return Response.json({ ok: true, ...detail }, { headers: { "Cache-Control": "no-store" } });
    }

    const handoffRaw = url.searchParams.get("handoffStatus");
    const handoffStatus =
      handoffRaw === "needs_human" ||
      handoffRaw === "assigned" ||
      handoffRaw === "resolved" ||
      handoffRaw === "none"
        ? handoffRaw
        : "all";

    const data = await listAgencyWhatsAppConversations({
      agencyId,
      rawFilters: {
        connectionId: url.searchParams.get("connectionId") || "",
        handoffStatus,
        assignedTo: url.searchParams.get("assignedTo") || "",
        search: url.searchParams.get("search") || "",
      },
    });
    return Response.json({ ok: true, ...data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to load WhatsApp agency inbox.");
  }
}

export async function PATCH(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const rawBody = await parseJsonBody(request);
    const result = await updateConversationHandoff({ user, agencyId, rawBody });
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to update inbox handoff.");
  }
}
