import { timingSafeEqual } from "node:crypto";
import { drainAiJobQueue } from "@/lib/ai/routines";
import { processWhatsAppWebhookQueue } from "@/lib/whatsapp/webhook-processor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: Request, expectedSecret: string): boolean {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return false;
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || secret.length < 16) {
    return Response.json(
      { error: "CRON_SECRET is not configured for internal worker execution." },
      { status: 503 },
    );
  }

  if (!isAuthorizedCronRequest(request, secret)) {
    return Response.json({ error: "Unauthorized worker invocation." }, { status: 401 });
  }

  const [aiResult, waResult] = await Promise.all([
    drainAiJobQueue({ workerId: "cron-ai-worker" }),
    processWhatsAppWebhookQueue({ workerId: "cron-whatsapp-worker" }),
  ]);

  return Response.json(
    {
      ok: true,
      ai: aiResult,
      whatsapp: waResult,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
