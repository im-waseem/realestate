import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError } from "@/lib/ai/http";
import { getAgencyUsageOverview } from "@/lib/ai/metering";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const overview = await getAgencyUsageOverview({ agencyId, limit: 60 });
    return Response.json(overview, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI usage and credits.");
  }
}
