import { AiServiceError, requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError } from "@/lib/ai/http";
import { getAgencyConversationDetail } from "@/lib/ai/runtime/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const { id } = await context.params;
    if (!id) throw new AiServiceError("Conversation ID is required.", 400);
    const detail = await getAgencyConversationDetail({ agencyId, conversationId: id });
    return Response.json(detail, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI conversation.");
  }
}
