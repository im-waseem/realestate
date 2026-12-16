import { z } from "zod";
import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { reviewApprovalRequest } from "@/lib/ai/approvals";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  decision: z.enum(["approve", "modify_approve", "reject"]),
  modifiedPayload: z.record(z.string(), z.unknown()).optional(),
  reviewNotes: z.string().trim().max(1000).optional(),
});

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const { id } = await context.params;
    const body = await parseAiJsonBody(request);
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid approval decision payload." },
        { status: 400 },
      );
    }

    const approval = await reviewApprovalRequest({
      agencyId,
      approvalId: id,
      reviewerUser: user,
      decision: parsed.data.decision,
      modifiedPayload: parsed.data.modifiedPayload,
      reviewNotes: parsed.data.reviewNotes,
    });

    return Response.json({ approval }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to process approval decision.");
  }
}
