import { z } from "zod";
import { AiServiceError, requireAiSuperAdmin } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import {
  allocateAgencyCredits,
  getPlatformAiAdminOverview,
  updateGlobalSkillGovernance,
} from "@/lib/ai/metering";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const meteringActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("allocate_credits"),
    agencyId: z.string().trim().min(1),
    creditsAmount: z.number().min(0).max(10_000_000),
    txType: z
      .enum(["monthly_grant", "admin_topup", "refund", "adjustment"])
      .default("admin_topup"),
    description: z.string().trim().max(400).default("Platform admin credit allocation"),
    planTier: z
      .enum(["free_trial", "starter", "growth", "enterprise", "custom"])
      .optional(),
    monthlyCreditAllowance: z.number().min(0).max(10_000_000).optional(),
    enforceCreditLimit: z.boolean().optional(),
    isActive: z.boolean().optional(),
    referenceKey: z.string().trim().max(160).optional(),
  }),
  z.object({
    action: z.literal("update_skill"),
    skillId: z.string().uuid(),
    isEnabled: z.boolean().optional(),
    requiresApproval: z.boolean().optional(),
  }),
]);

export async function GET() {
  try {
    await requireAiSuperAdmin();
    const overview = await getPlatformAiAdminOverview();
    return Response.json(overview, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load platform AI control plane.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const adminUser = await requireAiSuperAdmin();
    const body = await parseAiJsonBody(request);
    const parsed = meteringActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new AiServiceError(
        parsed.error.issues[0]?.message || "Invalid AI metering admin action.",
        400,
      );
    }

    if (parsed.data.action === "allocate_credits") {
      const result = await allocateAgencyCredits({
        adminUser,
        rawInput: parsed.data,
      });
      return Response.json({ result }, { status: 200, headers: { "Cache-Control": "no-store" } });
    }

    const skill = await updateGlobalSkillGovernance({
      adminUser,
      skillId: parsed.data.skillId,
      isEnabled: parsed.data.isEnabled,
      requiresApproval: parsed.data.requiresApproval,
    });
    return Response.json({ skill }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to apply AI admin control plane update.");
  }
}
