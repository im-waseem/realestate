import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import {
  getWhatsAppIntegrationStatus,
  requireAuthorizedWhatsAppUser,
  setPrimaryWhatsAppConnection,
} from "@/lib/whatsapp/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const url = new URL(request.url);
    const refresh = url.searchParams.get("refresh") === "1";
    const status = await getWhatsAppIntegrationStatus({ user, agencyId, refresh });
    return Response.json({ ok: true, ...status }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to load WhatsApp integration status.");
  }
}

export async function PATCH(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: true });
    const rawBody = await parseJsonBody(request);
    const result = await setPrimaryWhatsAppConnection({ user, agencyId, rawBody });
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to update primary WhatsApp number.");
  }
}
