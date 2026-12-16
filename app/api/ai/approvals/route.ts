import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { listApprovalRequests } from "@/lib/ai/approvals";
import { handleAiApiError } from "@/lib/ai/http";
import type { AiApprovalStatus } from "@/lib/ai/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_STATUS = new Set<AiApprovalStatus>([
  "pending",
  "approved",
  "modified_and_approved",
  "rejected",
  "executed",
  "failed",
  "expired",
]);

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const url = new URL(request.url);
    const rawStatus = url.searchParams.get("status")?.trim() as AiApprovalStatus | undefined;
    const status = rawStatus && ALLOWED_STATUS.has(rawStatus) ? rawStatus : undefined;
    const approvals = await listApprovalRequests({ agencyId, status, limit: 60 });
    return Response.json({ approvals }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI approval requests.");
  }
}
