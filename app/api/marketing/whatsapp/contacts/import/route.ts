import { z } from "zod";
import { commitWhatsAppCsvImport, previewWhatsAppCsvImport } from "@/lib/whatsapp/contacts";
import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import { requireAuthorizedWhatsAppUser, WhatsAppServiceError } from "@/lib/whatsapp/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const importBodySchema = z.object({
  mode: z.enum(["preview", "commit"]),
  csvText: z.string().min(1, "CSV content is required."),
});

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const rawBody = await parseJsonBody(request);
    const parsed = importBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new WhatsAppServiceError(parsed.error.issues[0]?.message || "Invalid CSV import request.", 400);
    }

    if (parsed.data.mode === "preview") {
      const preview = await previewWhatsAppCsvImport({
        agencyId,
        csvText: parsed.data.csvText,
      });
      return Response.json({ ok: true, mode: "preview", ...preview }, { headers: { "Cache-Control": "no-store" } });
    }

    const result = await commitWhatsAppCsvImport({
      user,
      agencyId,
      csvText: parsed.data.csvText,
    });
    return Response.json({ ok: true, mode: "commit", ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to import WhatsApp CSV contacts.");
  }
}
