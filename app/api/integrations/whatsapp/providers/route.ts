import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import { requireAuthorizedWhatsAppUser } from "@/lib/whatsapp/onboarding";
import { listWhatsAppProvidersCatalog } from "@/lib/whatsapp/providers/catalog";
import {
  connectWhatsAppProviderAccount,
  registerManualProviderTemplate,
  renameWhatsAppConnection,
  testProviderCredentials,
  testSavedWhatsAppConnection,
} from "@/lib/whatsapp/providers/connections";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    return Response.json(
      { ok: true, providers: listWhatsAppProvidersCatalog() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to list WhatsApp providers.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: true });
    const rawBody = await parseJsonBody(request);
    const body =
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};
    const action = String(body.action || "").trim();

    if (action === "test_credentials") {
      const testResult = await testProviderCredentials({ rawBody: body });
      return Response.json({ ok: true, testResult }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "connect") {
      const requestOrigin = (() => {
        try {
          return new URL(request.url).origin;
        } catch {
          return undefined;
        }
      })();
      const result = await connectWhatsAppProviderAccount({
        user,
        agencyId,
        rawBody: body,
        appBaseUrl: requestOrigin,
      });
      return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "test_saved") {
      const result = await testSavedWhatsAppConnection({ user, agencyId, rawBody: body });
      return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "rename") {
      const result = await renameWhatsAppConnection({ user, agencyId, rawBody: body });
      return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "register_manual_template") {
      const result = await registerManualProviderTemplate({ user, agencyId, rawBody: body });
      return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
    }

    return Response.json({ error: "Unsupported WhatsApp provider action." }, { status: 400 });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to process WhatsApp provider request.");
  }
}
