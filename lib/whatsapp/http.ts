import "server-only";
import { WhatsAppServiceError } from "./onboarding";

export function verifySameOriginRequest(request: Request): Response | null {
  const origin = request.headers.get("origin");
  const expectedOrigin = new URL(request.url).origin;
  if (!origin || origin !== expectedOrigin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }
  return null;
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new WhatsAppServiceError("Request body must be valid JSON.", 400);
  }
}

export function handleWhatsAppApiError(error: unknown, fallbackMessage: string): Response {
  if (error instanceof WhatsAppServiceError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return Response.json({ error: message || fallbackMessage }, { status: 500 });
}
