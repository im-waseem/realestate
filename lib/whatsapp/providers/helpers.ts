import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { normalizeMetaSenderPhone } from "@/lib/whatsapp/opt-out";
import type { WhatsAppProviderId, WhatsAppTemplateApprovalStatus, WhatsAppTemplateCategory } from "@/lib/whatsapp/types";
import { WhatsAppProviderError } from "./types";

export const PROVIDER_HTTP_TIMEOUT_MS = 10_000;

export function redactProviderSecrets(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  return raw
    .replace(/Basic\s+[A-Za-z0-9+/=_-]{8,}/gi, "Basic [redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, "Bearer [redacted]")
    .replace(/("?(?:apiKey|apiSecret|authkey|apikey)"?\s*[:=]\s*"?)[^"\s,}]{6,}/gi, "$1[redacted]")
    .slice(0, 260);
}

export function normalizePhoneE164OrThrow(phone: string, providerId: WhatsAppProviderId): string {
  const normalized = normalizeMetaSenderPhone(phone);
  if (!normalized) {
    throw new WhatsAppProviderError(
      "Recipient phone number must be a valid E.164 number (e.g. +919876543210).",
      { status: 400, providerId },
    );
  }
  return normalized;
}

export function assertSafeProviderHttpsUrl(
  rawUrl: string,
  providerId: WhatsAppProviderId,
): string {
  const trimmed = (rawUrl || "").trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new WhatsAppProviderError("Enter a valid HTTPS provider API endpoint URL.", {
      status: 400,
      providerId,
    });
  }

  if (parsed.protocol !== "https:") {
    throw new WhatsAppProviderError("Provider API endpoint URL must use HTTPS.", {
      status: 400,
      providerId,
    });
  }
  if (parsed.username || parsed.password) {
    throw new WhatsAppProviderError("Provider URL cannot include embedded credentials.", {
      status: 400,
      providerId,
    });
  }

  const host = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new WhatsAppProviderError("Private or localhost URLs are not permitted.", {
      status: 400,
      providerId,
    });
  }

  if (isIP(host)) {
    throw new WhatsAppProviderError("Direct IP addresses are not permitted for provider endpoints.", {
      status: 400,
      providerId,
    });
  }

  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
}

export function verifyHmacSha256Signature(options: {
  rawBody: Buffer;
  signatureHeader: string | null;
  webhookSecret: string;
}): boolean {
  const header = options.signatureHeader?.trim() || "";
  const secret = options.webhookSecret.trim();
  if (!header || !secret) return false;

  const hex = header.startsWith("sha256=") ? header.slice(7).trim() : header;
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return false;

  const receivedDigest = Buffer.from(hex, "hex");
  const expectedDigest = createHmac("sha256", secret).update(options.rawBody).digest();
  if (receivedDigest.length !== expectedDigest.length) return false;
  return timingSafeEqual(receivedDigest, expectedDigest);
}

export function timingSafeSecretMatch(provided: string | null | undefined, expected: string): boolean {
  const a = (provided || "").trim();
  const b = expected.trim();
  if (!a || !b) return false;
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

export function verifySharedOrHmacSignature(options: {
  rawBody: Buffer;
  signatureHeader: string | null;
  webhookSecret: string;
}): boolean {
  const header = (options.signatureHeader || "").trim();
  if (!header) return false;
  if (/^(?:sha256=)?[0-9a-fA-F]{64}$/.test(header)) {
    if (verifyHmacSha256Signature(options)) return true;
  }
  return timingSafeSecretMatch(header, options.webhookSecret);
}

export function toUnixSecondsString(tsOrIso: string | number | null | undefined): string {
  if (typeof tsOrIso === "number" && Number.isFinite(tsOrIso)) {
    const secs = tsOrIso > 10_000_000_000 ? Math.floor(tsOrIso / 1000) : Math.floor(tsOrIso);
    if (secs > 1_000_000_000) return String(secs);
  }
  if (typeof tsOrIso === "string" && tsOrIso.trim()) {
    const trimmed = tsOrIso.trim();
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      const secs = num > 10_000_000_000 ? Math.floor(num / 1000) : Math.floor(num);
      if (secs > 1_000_000_000) return String(secs);
    }
    const ms = Date.parse(trimmed.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(trimmed) ? trimmed : `${trimmed}Z`);
    if (Number.isFinite(ms)) return String(Math.floor(ms / 1000));
  }
  return String(Math.floor(Date.now() / 1000));
}

export function extractMetaComponentValues(components?: Record<string, unknown>[]): {
  headerValues: string[];
  bodyValues: string[];
  buttonValues?: Record<string, string[]>;
} {
  const headerValues: string[] = [];
  const bodyValues: string[] = [];
  const buttonValues: Record<string, string[]> = {};

  for (const comp of components || []) {
    const compType = String(comp.type || "").toLowerCase();
    const params = Array.isArray(comp.parameters) ? (comp.parameters as Array<Record<string, unknown>>) : [];
    const textVals = params
      .map((p) => (typeof p.text === "string" ? p.text : p.payload ? String(p.payload) : ""))
      .filter(Boolean);

    if (compType === "header") {
      headerValues.push(...textVals);
    } else if (compType === "body") {
      bodyValues.push(...textVals);
    } else if (compType === "button" && textVals.length > 0) {
      buttonValues[String(comp.index ?? "0")] = textVals;
    }
  }

  return {
    headerValues,
    bodyValues,
    buttonValues: Object.keys(buttonValues).length > 0 ? buttonValues : undefined,
  };
}

export function normalizeTemplateCategory(raw: unknown): WhatsAppTemplateCategory {
  const upper = String(raw || "").trim().toUpperCase();
  if (upper === "MARKETING") return "MARKETING";
  if (upper === "AUTHENTICATION" || upper === "OTP") return "AUTHENTICATION";
  return "UTILITY";
}

export function normalizeTemplateApprovalStatus(raw: unknown): WhatsAppTemplateApprovalStatus {
  const upper = String(raw || "").trim().toUpperCase();
  if (upper === "APPROVED" || upper === "ACTIVE" || upper === "ENABLED") return "APPROVED";
  if (upper === "REJECTED" || upper === "FAILED") return "REJECTED";
  if (upper === "PAUSED") return "PAUSED";
  if (upper === "DISABLED") return "DISABLED";
  if (upper === "DELETED") return "DELETED";
  return "PENDING";
}

export function normalizeWebhookMessageType(raw: unknown): string {
  const lower = String(raw || "").trim().toLowerCase();
  if (lower === "text" || lower === "template" || lower === "image" || lower === "document" || lower === "button" || lower === "interactive") {
    return lower;
  }
  if (lower.includes("interactive") || lower.includes("list")) return "interactive";
  if (lower.includes("button")) return "button";
  if (lower.includes("image") || lower.includes("photo")) return "image";
  if (lower.includes("doc") || lower.includes("pdf") || lower.includes("file")) return "document";
  return "unknown";
}
