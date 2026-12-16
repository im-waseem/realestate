import { revalidatePath } from "next/cache";
import { verifySameOriginRequest } from "@/lib/ai/http";
import {
  AgencyImportAuthError,
  AgencyImportValidationError,
  requireAgencyProfileImportAdmin,
  saveApprovedAgencyProfileUpdates,
} from "@/lib/ai/agency-import/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId, supabase } = await requireAgencyProfileImportAdmin();

    let body: { approvedFields?: unknown };
    try {
      body = (await request.json()) as { approvedFields?: unknown };
    } catch {
      throw new AgencyImportValidationError("Request body must be valid JSON.", 400);
    }

    if (!body || typeof body.approvedFields !== "object" || body.approvedFields === null || Array.isArray(body.approvedFields)) {
      throw new AgencyImportValidationError("Provide approvedFields to save.", 400);
    }

    const result = await saveApprovedAgencyProfileUpdates({
      supabase,
      agencyId,
      actorName: user.name,
      approvedFields: body.approvedFields as Record<string, unknown>,
    });

    revalidatePath("/dashboard");
    revalidatePath("/");

    return Response.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof AgencyImportAuthError || error instanceof AgencyImportValidationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Unable to save imported agency details.";
    return Response.json({ error: message || "Unable to save imported agency details." }, { status: 500 });
  }
}
