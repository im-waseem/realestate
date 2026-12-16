import { requireAuthorizedAiUser } from "@/lib/ai/access";
import { handleAiApiError, parseAiJsonBody, verifySameOriginRequest } from "@/lib/ai/http";
import {
  deleteAgencyRoutine,
  enqueueRoutineRun,
  executeRoutineJob,
  listAgencyRoutines,
  updateAgencyRoutine,
} from "@/lib/ai/routines";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const { id } = await context.params;
    const body = await parseAiJsonBody(request);
    const routine = await updateAgencyRoutine({
      agencyId,
      routineId: id,
      actorId: user.id,
      input: body,
    });
    return Response.json({ routine }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to update AI routine.");
  }
}

export async function POST(request: Request, context: Context) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const { id } = await context.params;
    const routines = await listAgencyRoutines({ agencyId });
    const routine = routines.find((r) => r.id === id);
    if (!routine) {
      return Response.json({ error: "Routine not found." }, { status: 404 });
    }

    const { runId, jobId } = await enqueueRoutineRun({
      agencyId,
      routineId: routine.id,
      triggerSource: "manual",
      maxAttempts: routine.max_retries,
    });

    const outcome = await executeRoutineJob({
      id: jobId || runId,
      agency_id: agencyId,
      routine_id: routine.id,
      routine_run_id: runId,
      payload: { routineId: routine.id, routineRunId: runId },
      attempts: 1,
    });

    return Response.json(
      { runId, outcome },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleAiApiError(error, "Unable to run AI routine.");
  }
}

export async function DELETE(request: Request, context: Context) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedAiUser({ requireAgencyAdmin: true });
    const { id } = await context.params;
    await deleteAgencyRoutine({ agencyId, routineId: id, actorId: user.id });
    return Response.json({ deleted: true }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleAiApiError(error, "Unable to delete AI routine.");
  }
}
