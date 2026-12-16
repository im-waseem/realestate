import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { createAgencyAgent, listAgencyAgents } from "@/lib/ai/agents";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const agents = await listAgencyAgents({ agencyId });
    return Response.json({ agents }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to list AI agents.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const rawBody = await parseAiJsonBody(request);
    const agent = await createAgencyAgent({ user, agencyId, rawBody });
    return Response.json({ agent }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to create AI agent.");
  }
}
