import { after } from "next/server";
import { getWhatsAppWebhookSecret, getWhatsAppWebhookVerifyToken } from "@/lib/whatsapp/config";
import { processPersistedWebhookEvents } from "@/lib/whatsapp/webhook-processor";
import {
  ingestWhatsAppWebhookPayload,
  metaWebhookPayloadSchema,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from "@/lib/whatsapp/webhooks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WEBHOOK_PAYLOAD_BYTES = 1024 * 1024; // 1 MB hard ceiling against payload DoS

export async function GET(request: Request) {
  let expectedVerifyToken: string;
  try {
    expectedVerifyToken = getWhatsAppWebhookVerifyToken();
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Webhook verification token is not configured." },
      { status: 503 },
    );
  }

  const url = new URL(request.url);
  const result = verifyMetaWebhookChallenge({
    mode: url.searchParams.get("hub.mode"),
    verifyToken: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
    expectedVerifyToken,
  });

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 403 });
  }

  return new Response(result.challenge, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  let webhookSecret: string;
  try {
    webhookSecret = getWhatsAppWebhookSecret();
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Webhook signature secret is not configured." },
      { status: 503 },
    );
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_PAYLOAD_BYTES) {
    return Response.json({ error: "Webhook payload exceeds the 1 MB limit." }, { status: 413 });
  }

  const rawBody = Buffer.from(await request.arrayBuffer());
  if (rawBody.byteLength > MAX_WEBHOOK_PAYLOAD_BYTES) {
    return Response.json({ error: "Webhook payload exceeds the 1 MB limit." }, { status: 413 });
  }
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaWebhookSignature({ rawBody, signatureHeader: signature, appSecret: webhookSecret })) {
    return Response.json({ error: "Invalid Meta webhook signature." }, { status: 401 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return Response.json({ error: "Malformed webhook JSON payload." }, { status: 400 });
  }

  const validated = metaWebhookPayloadSchema.safeParse(parsedJson);
  if (!validated.success) {
    return Response.json(
      { error: validated.error.issues[0]?.message || "Unsupported WhatsApp webhook payload structure." },
      { status: 400 },
    );
  }

  try {
    const ingestion = await ingestWhatsAppWebhookPayload(validated.data);

    if (ingestion.persistedEventIds.length > 0) {
      const idsToProcess = [...ingestion.persistedEventIds];
      const inboundTexts = { ...ingestion.ephemeralInboundTexts };
      try {
        after(() => processPersistedWebhookEvents(idsToProcess, { inboundTexts }));
      } catch {
        // Fallback outside Next.js request async context (e.g., direct route handler unit tests):
        // fire-and-forget without blocking the fast HTTP 200 webhook acknowledgment.
        void processPersistedWebhookEvents(idsToProcess, { inboundTexts }).catch(() => undefined);
      }
    }

    return Response.json(
      {
        ok: true,
        received: ingestion.received,
        enqueued: ingestion.enqueued,
        duplicates: ingestion.duplicates,
        ignoredUnknown: ingestion.ignoredUnknown,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        service: "whatsapp_webhook_route",
        ts: new Date().toISOString(),
        event: "webhook_ingestion_failed",
        error: err instanceof Error ? err.message : "Unknown error",
      }),
    );
    return Response.json({ error: "Unable to ingest webhook event." }, { status: 500 });
  }
}
