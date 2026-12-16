import { AiServiceError, requireAuthorizedAiUser } from "@/lib/ai/access";
import { getAgencyAgent } from "@/lib/ai/agents";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import {
  listAgentGrantedSkills,
  listGlobalAiSkills,
  setAgentSkillGrants,
} from "@/lib/ai/skills/registry";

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

    await getAgencyAgent({ agencyId, agentId: id });
    const [catalog, granted] = await Promise.all([
      listGlobalAiSkills(),
      listAgentGrantedSkills({ agencyId, agentId: id }),
    ]);

    return Response.json({ catalog, granted }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load agent skills.");
  }
}

export async function PUT(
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
    const granted = await setAgentSkillGrants({
      user,
      agencyId,
      agentId: id,
      rawBody,
    });
    return Response.json({ granted }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to update agent skill grants.");
  }
}
