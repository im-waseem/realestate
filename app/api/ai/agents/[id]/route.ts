import { AiServiceError, requireAuthorizedAiUser } from "@/lib/ai/access";
import { getAgencyAgent, updateAgencyAgent } from "@/lib/ai/agents";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const { id } = await context.params;
    if (!id) throw new AiServiceError("Agent ID is required.", 400);
    const agent = await getAgencyAgent({ agencyId, agentId: id });
    return Response.json({ agent }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI agent.");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const { id } = await context.params;
    if (!id) throw new AiServiceError("Agent ID is required.", 400);
    const rawBody = await parseAiJsonBody(request);
    const agent = await updateAgencyAgent({ user, agencyId, agentId: id, rawBody });
    return Response.json({ agent }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to update AI agent.");
  }
}
