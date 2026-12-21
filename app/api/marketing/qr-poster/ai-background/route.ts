import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { decryptVersionedSecret, type SecretKeyEnvConfig } from "@/lib/crypto/secrets";
import { SITE_URL } from "@/lib/site-config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const AI_SECRET_KEY_CONFIG: SecretKeyEnvConfig = {
  primaryEnvVar: "AI_TOKEN_ENCRYPTION_KEY",
  rotatedJsonEnvVar: "AI_TOKEN_ENCRYPTION_KEYS_JSON",
  activeVersionEnvVar: "AI_TOKEN_ENCRYPTION_ACTIVE_VERSION",
  fallbackPrimaryEnvVar: "WHATSAPP_TOKEN_ENCRYPTION_KEY",
  missingKeyMessage:
    "Configure AI_TOKEN_ENCRYPTION_KEY (or WHATSAPP_TOKEN_ENCRYPTION_KEY) to decrypt AI provider keys.",
};

const DEFAULT_OPENROUTER_IMAGE_MODEL = "google/gemini-2.5-flash-image";

const requestSchema = z.object({
  prompt: z.string().trim().min(10, "Real estate poster prompt is too short.").max(5000),
  aspectRatio: z.enum(["3:4", "9:16", "1:1", "4:5"]).optional().default("4:5"),
  referenceImageUrl: z.string().trim().max(500).optional().default(""),
});

async function resolveOpenRouterImageCredentials(): Promise<{
  apiKey: string;
  baseUrl: string;
  model: string;
} | null> {
  const admin = createSupabaseAdminClient();
  const { data: providerRow, error } = await admin
    .from("ai_providers")
    .select("id,base_url,encrypted_api_key,is_enabled")
    .eq("provider_key", "openrouter")
    .eq("is_enabled", true)
    .maybeSingle();

  if (error || !providerRow || !providerRow.encrypted_api_key) {
    return null;
  }

  const apiKey = decryptVersionedSecret(
    String(providerRow.encrypted_api_key),
    AI_SECRET_KEY_CONFIG,
    { aad: `ai_provider:${String(providerRow.id)}` },
  );

  if (!apiKey) {
    return null;
  }

  let model = process.env.NANO_BANANA_MODEL?.trim() || DEFAULT_OPENROUTER_IMAGE_MODEL;
  const { data: imageModels } = await admin
    .from("ai_models")
    .select("model_key")
    .eq("provider_id", String(providerRow.id))
    .eq("is_enabled", true);

  const explicitImageModel = (imageModels || []).find((m) =>
    /gemini.*image|nano[-_]?banana/i.test(String(m.model_key || "")),
  );
  if (explicitImageModel?.model_key) {
    model = String(explicitImageModel.model_key);
  }

  const baseUrl = String(providerRow.base_url || "https://openrouter.ai/api/v1").replace(/\/$/, "");
  return { apiKey, baseUrl, model };
}

async function resolveSafeReferenceDataUrl(referenceUrl: string, agencyId: string | null): Promise<string | null> {
  if (!referenceUrl) return null;

  // 1. Local public image (/images/...)
  if (/^\/images\/[a-zA-Z0-9_/-]+\.(jpg|jpeg|png|webp)$/.test(referenceUrl)) {
    try {
      const safePath = path.join(process.cwd(), "public", referenceUrl.slice(1));
      const ext = path.extname(safePath).slice(1).toLowerCase();
      const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
      const buf = await readFile(safePath);
      return `data:${mime};base64,${buf.toString("base64")}`;
    } catch {
      return null;
    }
  }

  // 2. Same-tenant agency upload (/media/<uuid>.<ext>)
  const mediaMatch = referenceUrl.match(/^\/media\/([a-f0-9-]{36}\.(jpg|png|webp))$/);
  if (mediaMatch && agencyId) {
    try {
      const admin = createSupabaseAdminClient();
      const { data: meta } = await admin
        .from("uploads")
        .select("name,agency_id")
        .eq("name", mediaMatch[1])
        .eq("agency_id", agencyId)
        .maybeSingle();
      if (!meta) return null;
      const { data: blob } = await admin.storage.from("property-photos").download(mediaMatch[1]);
      if (!blob) return null;
      const buf = Buffer.from(await blob.arrayBuffer());
      const ext = mediaMatch[2];
      return `data:${ext === "jpg" ? "image/jpeg" : `image/${ext}`};base64,${buf.toString("base64")}`;
    } catch {
      return null;
    }
  }

  return null;
}

async function normalizeToDataUrl(rawUrl: string): Promise<string | null> {
  if (rawUrl.startsWith("data:image/")) {
    return rawUrl;
  }
  if (rawUrl.startsWith("https://")) {
    const imgRes = await fetch(rawUrl, { cache: "no-store" });
    if (!imgRes.ok) return null;
    const contentType = imgRes.headers.get("content-type") || "image/png";
    if (!contentType.startsWith("image/")) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    return `data:${contentType.split(";")[0]};base64,${buf.toString("base64")}`;
  }
  return null;
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (
    !user ||
    (user.role !== "super_admin" &&
      (!user.agency_id || user.agency_status !== "approved" || user.agency_is_active === false))
  ) {
    return Response.json(
      { error: "Sign in to an approved active agency workspace to generate backgrounds." },
      { status: 401 },
    );
  }

  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const rawBody = await request.json();
    const parsed = requestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid background generation prompt." },
        { status: 400 },
      );
    }

    const credentials = await resolveOpenRouterImageCredentials();
    if (!credentials) {
      return Response.json(
        {
          error:
            "OpenRouter is not enabled or missing an API key in Super Admin → AI Providers. Save and enable OpenRouter first.",
          code: "OPENROUTER_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const admin = createSupabaseAdminClient();
    const rateKey = createHash("sha256").update(`qr-ai-bg:${user.id}`).digest("hex");
    const { data: allowed, error: rateErr } = await admin.rpc("realty_take_rate_limit", {
      target_key: rateKey,
      max_attempts: 25,
      window_seconds: 3600,
    });
    if (rateErr) {
      throw new Error(`Rate check failed: ${rateErr.message}`);
    }
    if (!allowed) {
      return Response.json(
        { error: "Hourly AI background generation limit reached. Try again later." },
        { status: 429 },
      );
    }

    const { prompt, aspectRatio, referenceImageUrl } = parsed.data;
    const referenceDataUrl = await resolveSafeReferenceDataUrl(referenceImageUrl, user.agency_id || null);

    const callOpenRouter = async (includeImageConfig: boolean, includeReference: boolean) => {
      const userContent =
        includeReference && referenceDataUrl
          ? [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: referenceDataUrl } },
            ]
          : prompt;

      const response = await fetch(`${credentials.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          "HTTP-Referer": SITE_URL,
          "X-Title": "NammaBhoomi",
        },
        body: JSON.stringify({
          model: credentials.model,
          messages: [{ role: "user", content: userContent }],
          modalities: ["image", "text"],
          ...(includeImageConfig ? { image_config: { aspect_ratio: aspectRatio } } : {}),
        }),
        cache: "no-store",
      });

      const body = (await response.json()) as {
        error?: { message?: string };
        choices?: Array<{
          message?: {
            images?: Array<{ image_url?: { url?: string } }>;
            content?: string | Array<{ type?: string; image_url?: { url?: string } }>;
          };
        }>;
      };
      return { response, body };
    };

    let attempt = await callOpenRouter(true, Boolean(referenceDataUrl));
    if (!attempt.response.ok && attempt.response.status === 400 && referenceDataUrl) {
      attempt = await callOpenRouter(true, false);
    }
    if (
      !attempt.response.ok &&
      attempt.response.status === 400 &&
      /image_config|aspect_ratio/i.test(attempt.body?.error?.message || "")
    ) {
      attempt = await callOpenRouter(false, false);
    }

    if (!attempt.response.ok) {
      return Response.json(
        {
          error:
            attempt.body?.error?.message ||
            "OpenRouter image generation request failed.",
        },
        { status: attempt.response.status >= 500 ? 502 : 400 },
      );
    }

    const msg = attempt.body.choices?.[0]?.message;
    let rawImageUrl = msg?.images?.[0]?.image_url?.url || "";
    if (!rawImageUrl && Array.isArray(msg?.content)) {
      const part = msg.content.find((c) => c.type === "image_url" && c.image_url?.url);
      rawImageUrl = part?.image_url?.url || "";
    }

    const imageDataUrl = rawImageUrl ? await normalizeToDataUrl(rawImageUrl) : null;
    if (!imageDataUrl) {
      return Response.json(
        { error: "OpenRouter did not return a valid image background." },
        { status: 502 },
      );
    }

    return Response.json({
      imageDataUrl,
      model: credentials.model,
      provider: "openrouter",
      usedReferencePhoto: Boolean(referenceDataUrl),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate poster background.";
    return Response.json({ error: message }, { status: 500 });
  }
}
