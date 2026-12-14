import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import { requireAuthorizedWhatsAppUser, startWhatsAppOnboarding } from "@/lib/whatsapp/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: true });
    const contentLength = Number(request.headers.get("content-length") || 0);
    const rawBody = contentLength > 0 ? await parseJsonBody(request) : {};
    const result = await startWhatsAppOnboarding({ user, agencyId, rawBody });
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to initiate Meta Embedded Signup.");
  }
}
