import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError } from "@/lib/ai/http";
import { listGlobalAiSkills } from "@/lib/ai/skills/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuthorizedAiUser();
    const skills = await listGlobalAiSkills();
    return Response.json({ skills }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI skills catalog.");
  }
}
