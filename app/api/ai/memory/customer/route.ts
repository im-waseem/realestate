import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import { createCustomerMemory, listCustomerMemory } from "@/lib/ai/memory/customer";
import type { AiCustomerMemoryType } from "@/lib/ai/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const url = new URL(request.url);
    const items = await listCustomerMemory({
      agencyId,
      customerKey: url.searchParams.get("customerKey") || undefined,
      whatsappContactId: url.searchParams.get("whatsappContactId") || undefined,
      leadId: url.searchParams.get("leadId") || undefined,
      memoryType: (url.searchParams.get("memoryType") || undefined) as AiCustomerMemoryType | undefined,
      includeInactive: url.searchParams.get("includeInactive") === "true",
    });
    return Response.json({ items }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load customer memory.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser();
    const rawBody = await parseAiJsonBody(request);
    const item = await createCustomerMemory({ user, agencyId, rawBody });
    return Response.json({ item }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to save customer memory.");
  }
}
