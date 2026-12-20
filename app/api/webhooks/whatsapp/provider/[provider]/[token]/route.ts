import { after } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptWhatsAppToken } from "@/lib/whatsapp/crypto";
import { getWhatsAppProviderAdapter, isSupportedWhatsAppProvider } from "@/lib/whatsapp/providers/registry";
import type { WhatsAppProviderId } from "@/lib/whatsapp/types";
import { processPersistedWebhookEvents } from "@/lib/whatsapp/webhook-processor";
import { ingestProviderWebhookCandidates } from "@/lib/whatsapp/webhooks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WEBHOOK_PAYLOAD_BYTES = 1024 * 1024; // 1 MB hard cap
const TOKEN_REGEX = /^[a-f0-9]{16,128}$/i;

function resolveProviderSignatureHeader(request: Request, providerId: WhatsAppProviderId): string | null {
  if (providerId === "interakt") {
    return (
      request.headers.get("interakt-signature") ||
      request.headers.get("x-interakt-signature") ||
      request.headers.get("x-webhook-secret")
    );
  }
  if (providerId === "wati") {
    return (
      request.headers.get("x-wati-signature") ||
      request.headers.get("x-hub-signature-256") ||
      request.headers.get("x-webhook-secret")
    );
  }
  // AiSensy, Gupshup, MSG91, Gallabox support custom headers or ?secret= query verification
  const headerToken =
    request.headers.get("x-hub-signature-256") ||
    request.headers.get("x-webhook-secret") ||
    request.headers.get("x-nammabhoomi-secret");
  if (headerToken) return headerToken;
  try {
    return new URL(request.url).searchParams.get("secret");
  } catch {
    return null;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string; token: string }> },
) {
  const { provider, token } = await context.params;
  const providerId = (provider || "").trim().toLowerCase();
  const cleanToken = (token || "").trim();

  if (!isSupportedWhatsAppProvider(providerId) || providerId === "meta_cloud") {
    return Response.json({ error: "Unsupported WhatsApp provider webhook." }, { status: 404 });
  }
  if (!TOKEN_REGEX.test(cleanToken)) {
    return Response.json({ error: "Invalid webhook connection token." }, { status: 401 });
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_PAYLOAD_BYTES) {
    return Response.json({ error: "Webhook payload exceeds the 1 MB limit." }, { status: 413 });
  }

  const rawBody = Buffer.from(await request.arrayBuffer());
  if (rawBody.byteLength === 0 || rawBody.byteLength > MAX_WEBHOOK_PAYLOAD_BYTES) {
    return Response.json({ error: "Webhook payload is empty or exceeds 1 MB." }, { status: rawBody.byteLength === 0 ? 400 : 413 });
  }

  const admin = createSupabaseAdminClient();
  const { data: connRow, error: lookupError } = await admin
    .from("whatsapp_connections")
    .select("id,agency_id,provider,waba_id,phone_number_id,connection_status,encrypted_webhook_secret")
    .eq("provider", providerId)
    .eq("webhook_path_token", cleanToken)
    .neq("connection_status", "disconnected")
    .maybeSingle();

  if (lookupError || !connRow || !connRow.encrypted_webhook_secret) {
    return Response.json({ error: "Active provider webhook endpoint not found." }, { status: 404 });
  }

  let webhookSecret: string;
  try {
    webhookSecret = decryptWhatsAppToken(connRow.encrypted_webhook_secret, {
      aad: `${connRow.agency_id}:${connRow.id}`,
    });
  } catch {
    return Response.json({ error: "Webhook verification configuration error." }, { status: 500 });
  }

  const adapter = getWhatsAppProviderAdapter(providerId);
  const signatureHeader = resolveProviderSignatureHeader(request, providerId);
  if (!adapter.verifyWebhookSignature({ rawBody, signatureHeader, webhookSecret })) {
    await admin.from("whatsapp_audit_logs").insert({
      agency_id: connRow.agency_id,
      actor_role: "webhook",
      event_type: "whatsapp.provider_webhook_rejected",
      entity_type: "whatsapp_connection",
      entity_id: connRow.id,
      metadata: { provider: providerId, reason: "invalid_signature" },
    });
    return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return Response.json({ error: "Malformed webhook JSON payload." }, { status: 400 });
  }

  const candidates = adapter.parseWebhookPayload({ payload: parsedJson });
  if (candidates.length === 0) {
    return Response.json({ ok: true, received: 0, enqueued: 0, duplicates: 0 }, { status: 200 });
  }

  try {
    const ingestion = await ingestProviderWebhookCandidates({
      connection: {
        id: connRow.id,
        agency_id: connRow.agency_id,
        waba_id: connRow.waba_id,
        phone_number_id: connRow.phone_number_id,
        connection_status: connRow.connection_status,
      },
      candidates,
    });

    if (ingestion.persistedEventIds.length > 0) {
      const idsToProcess = [...ingestion.persistedEventIds];
      const inboundTexts = { ...ingestion.ephemeralInboundTexts };
      try {
        after(() => processPersistedWebhookEvents(idsToProcess, { inboundTexts }));
      } catch {
        void processPersistedWebhookEvents(idsToProcess, { inboundTexts }).catch(() => undefined);
      }
    }

    return Response.json(
      {
        ok: true,
        received: ingestion.received,
        enqueued: ingestion.enqueued,
        duplicates: ingestion.duplicates,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "Unable to ingest provider webhook event." }, { status: 500 });
  }
}
