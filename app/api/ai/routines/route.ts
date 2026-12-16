import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import { createAgencyRoutine, listAgencyRoutines, listRoutineRuns } from "@/lib/ai/routines";
import { INITIAL_REAL_ESTATE_ROUTINES } from "@/lib/ai/routines/presets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedAiUser();
    const url = new URL(request.url);
    const routineId = url.searchParams.get("routineId")?.trim() || undefined;
    const [routines, runs] = await Promise.all([
      listAgencyRoutines({ agencyId }),
      listRoutineRuns({ agencyId, routineId, limit: 50 }),
    ]);

    return Response.json(
      { routines, runs, presets: INITIAL_REAL_ESTATE_ROUTINES },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleAiApiError(error, "Unable to load AI routines.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const body = await parseAiJsonBody(request);
    const routine = await createAgencyRoutine({
      agencyId,
      actorId: user.id,
      input: body,
    });
    return Response.json({ routine }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to create AI routine.");
  }
}
