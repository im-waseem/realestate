import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { listAgencyAuditEvents } from "@/lib/ai/gateway";
import { handleAiApiError } from "@/lib/ai/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const url = new URL(request.url);
    const limitParam = Number(url.searchParams.get("limit") || 50);
    const events = await listAgencyAuditEvents({
      agencyId,
      limit: Number.isFinite(limitParam) ? limitParam : 50,
    });
    return Response.json({ events }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI audit events.");
  }
}
