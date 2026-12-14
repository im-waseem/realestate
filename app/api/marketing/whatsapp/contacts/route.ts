import {
  CONSENT_PURPOSES,
  listWhatsAppContacts,
  segmentWhatsAppContacts,
  syncAgencyLeadsToWhatsAppContacts,
  upsertWhatsAppContact,
  type ContactFilterInput,
} from "@/lib/whatsapp/contacts";
import { handleWhatsAppApiError, parseJsonBody, verifySameOriginRequest } from "@/lib/whatsapp/http";
import { requireAuthorizedWhatsAppUser, WhatsAppServiceError } from "@/lib/whatsapp/onboarding";
import type { WhatsAppConsentPurpose } from "@/lib/whatsapp/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseFiltersFromUrl(url: URL): Partial<ContactFilterInput> {
  const numOrNull = (val: string | null) => {
    if (!val || !val.trim()) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };
  const optedOutRaw = url.searchParams.get("optedOut");
  const optedOut =
    optedOutRaw === "active" || optedOutRaw === "opted_out" || optedOutRaw === "all"
      ? optedOutRaw
      : "all";
  const purposeRaw = url.searchParams.get("consentPurpose") || "";
  const consentPurpose = (CONSENT_PURPOSES as readonly string[]).includes(purposeRaw)
    ? (purposeRaw as WhatsAppConsentPurpose)
    : "";

  return {
    search: url.searchParams.get("search") || "",
    customerType: url.searchParams.get("customerType") || "",
    optedOut,
    preferredLocation: url.searchParams.get("preferredLocation") || "",
    budgetMin: numOrNull(url.searchParams.get("budgetMin")),
    budgetMax: numOrNull(url.searchParams.get("budgetMax")),
    propertyType: url.searchParams.get("propertyType") || "",
    bedrooms: numOrNull(url.searchParams.get("bedrooms")),
    tag: url.searchParams.get("tag") || "",
    consentPurpose,
    page: numOrNull(url.searchParams.get("page")) ?? 1,
    pageSize: numOrNull(url.searchParams.get("pageSize")) ?? 25,
  };
}

export async function GET(request: Request) {
  try {
    const { agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const url = new URL(request.url);
    const filters = parseFiltersFromUrl(url);

    if (url.searchParams.get("segment") === "1") {
      const purpose =
        filters.consentPurpose && (CONSENT_PURPOSES as readonly string[]).includes(filters.consentPurpose)
          ? (filters.consentPurpose as WhatsAppConsentPurpose)
          : "property_marketing";
      const segment = await segmentWhatsAppContacts({ agencyId, purpose, filters });
      return Response.json(
        {
          ok: true,
          purpose: segment.purpose,
          matchedAttributeCount: segment.matchedAttributeCount,
          eligibleCount: segment.eligibleCount,
          excludedOptedOutCount: segment.excludedOptedOutCount,
          excludedMissingConsentCount: segment.excludedMissingConsentCount,
          eligibleContactIds: segment.eligibleContacts.map((c) => c.id),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const data = await listWhatsAppContacts({ agencyId, rawFilters: filters });
    return Response.json({ ok: true, ...data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to load WhatsApp contacts.");
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const rawBody = await parseJsonBody(request);
    if (
      rawBody &&
      typeof rawBody === "object" &&
      (rawBody as Record<string, unknown>).action === "sync_crm_leads"
    ) {
      const synced = await syncAgencyLeadsToWhatsAppContacts({ user, agencyId });
      return Response.json({ ok: true, ...synced }, { headers: { "Cache-Control": "no-store" } });
    }

    const result = await upsertWhatsAppContact({ user, agencyId, rawBody });
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to save WhatsApp contact.");
  }
}

export async function PATCH(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  try {
    const { user, agencyId } = await requireAuthorizedWhatsAppUser({ requireAdmin: false });
    const rawBody = await parseJsonBody(request);
    if (!rawBody || typeof rawBody !== "object" || !(rawBody as Record<string, unknown>).id) {
      throw new WhatsAppServiceError("Contact id is required to update a contact.", 400);
    }
    const result = await upsertWhatsAppContact({ user, agencyId, rawBody });
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleWhatsAppApiError(error, "Unable to update WhatsApp contact.");
  }
}
