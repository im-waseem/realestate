import "server-only";
import { AiServiceError } from "@/lib/ai/access";
import { AiProviderError } from "@/lib/ai/providers/adapter";
import { verifySameOriginRequest } from "@/lib/whatsapp/http";

export { verifySameOriginRequest };

export async function parseAiJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AiServiceError("Request body must be valid JSON.", 400);
  }
}

export function handleAiApiError(error: unknown, fallbackMessage: string): Response {
  if (error instanceof AiServiceError || error instanceof AiProviderError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return Response.json({ error: message || fallbackMessage }, { status: 500 });
}
