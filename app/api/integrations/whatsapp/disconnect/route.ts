import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import { disconnectWhatsAppConnection, requireAuthorizedWhatsAppUser } from "@/lib/whatsapp/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: true });
    const rawBody = await parseJsonBody(request);
    const result = await disconnectWhatsAppConnection({ user, agencyId, rawBody });
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to disconnect WhatsApp integration.");
  }
}
