import { AiServiceError, requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import { deleteAgencyMemory, updateAgencyMemory } from "@/lib/ai/memory/agency";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const { id } = await context.params;
    if (!id) throw new AiServiceError("Knowledge entry ID is required.", 400);
    const rawBody = await parseAiJsonBody(request);
    const item = await updateAgencyMemory({ user, agencyId, memoryId: id, rawBody });
    return Response.json({ item }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to update agency knowledge.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const { id } = await context.params;
    if (!id) throw new AiServiceError("Knowledge entry ID is required.", 400);
    const result = await deleteAgencyMemory({ user, agencyId, memoryId: id });
    return Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to delete agency knowledge.");
  }
}
