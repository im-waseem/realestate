import { AiServiceError, requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import { deleteCustomerMemory, updateCustomerMemory } from "@/lib/ai/memory/customer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser();
    const { id } = await context.params;
    if (!id) throw new AiServiceError("Memory ID is required.", 400);
    const rawBody = await parseAiJsonBody(request);
    const item = await updateCustomerMemory({ user, agencyId, memoryId: id, rawBody });
    return Response.json({ item }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to update customer memory.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const { id } = await context.params;
    if (!id) throw new AiServiceError("Memory ID is required.", 400);
    const result = await deleteCustomerMemory({ agencyId, memoryId: id });
    return Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to delete customer memory.");
  }
}
