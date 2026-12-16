import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import {
  createAgencyMemory,
  listAgencyMemory,
  syncAgencyKnowledgeFromCrm,
} from "@/lib/ai/memory/agency";
import type { AiAgencyMemoryType } from "@/lib/ai/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const url = new URL(request.url);
    const memoryType = (url.searchParams.get("memoryType") || undefined) as AiAgencyMemoryType | undefined;
    const query = url.searchParams.get("q") || undefined;
    const includeInactive = url.searchParams.get("includeInactive") === "true";

    const items = await listAgencyMemory({
      agencyId,
      memoryType,
      query,
      includeInactive,
    });
    return Response.json({ items }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load agency knowledge.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const rawBody = await parseAiJsonBody(request);
    if (
      rawBody &&
      typeof rawBody === "object" &&
      !Array.isArray(rawBody) &&
      (rawBody as Record<string, unknown>).action === "sync"
    ) {
      const result = await syncAgencyKnowledgeFromCrm({ user, agencyId });
      return Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    const item = await createAgencyMemory({ user, agencyId, rawBody });
    return Response.json({ item }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to save agency knowledge.");
  }
}
