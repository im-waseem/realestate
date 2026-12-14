import { exportWhatsAppContactsCsv } from "@/lib/whatsapp/contacts";
import { handleWhatsAppApiError } from "@/lib/whatsapp/http";
import { requireAuthorizedWhatsAppUser } from "@/lib/whatsapp/onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const url = new URL(request.url);
    const optedOutRaw = url.searchParams.get("optedOut");
    const optedOut =
      optedOutRaw === "active" || optedOutRaw === "opted_out" || optedOutRaw === "all"
        ? optedOutRaw
        : "all";

    const { csv } = await exportWhatsAppContactsCsv({
      user,
      agencyId,
      rawFilters: {
        search: url.searchParams.get("search") || "",
        customerType: url.searchParams.get("customerType") || "",
        optedOut,
        preferredLocation: url.searchParams.get("preferredLocation") || "",
        tag: url.searchParams.get("tag") || "",
      },
    });

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nammabhoomi-whatsapp-contacts.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to export WhatsApp contacts.");
  }
}
