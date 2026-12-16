import { z } from "zod";
import { AiServiceError, requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import {
  listAgencyConversations,
  runAgentConversationTurn,
} from "@/lib/ai/runtime/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const runTurnBodySchema = z.object({
  agentId: z.string().uuid("Valid agent ID is required."),
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1, "Enter a message.").max(16000),
  allowTestRun: z.boolean().optional().default(false),
});

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const url = new URL(request.url);
    const agentId = url.searchParams.get("agentId") || undefined;
    const conversations = await listAgencyConversations({ agencyId, agentId });
    return Response.json({ conversations }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to list AI conversations.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser();
    const rawBody = await parseAiJsonBody(request);
    const parsed = runTurnBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AiServiceError(parsed.error.issues[0]?.message || "Invalid conversation request.", 400);
    }

    const canTestDraft = parsed.data.allowTestRun && user.role === "agency_admin";
    const result = await runAgentConversationTurn({
      agencyId,
      agentId: parsed.data.agentId,
      conversationId: parsed.data.conversationId,
      userMessage: parsed.data.message,
      channel: "studio",
      actorUser: user,
      allowTestRun: canTestDraft,
    });

    return Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to run AI agent turn.");
  }
}
