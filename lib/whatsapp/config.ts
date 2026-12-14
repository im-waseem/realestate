import "server-only";
import { z } from "zod";
import { SITE_URL } from "@/lib/site-config";

const metaConfigSchema = z.object({
  appId: z.string().trim().min(5, "META_APP_ID is required."),
  appSecret: z.string().trim().min(10, "META_APP_SECRET is required."),
  configId: z.string().trim().min(5, "META_CONFIG_ID is required."),
  graphApiVersion: z
    .string()
    .trim()
    .regex(/^v\d+\.\d+$/, "META_GRAPH_API_VERSION must look like v21.0."),
  webhookVerifyToken: z.string().trim().min(8, "META_WEBHOOK_VERIFY_TOKEN must be at least 8 characters."),
  webhookAppSecret: z.string().trim().min(10, "META_WEBHOOK_APP_SECRET is required."),
  encryptionKey: z.string().trim().min(32, "WHATSAPP_TOKEN_ENCRYPTION_KEY is required."),
  appBaseUrl: z.string().trim().url("APP_BASE_URL must be a valid URL."),
});

export type WhatsAppServerConfig = z.infer<typeof metaConfigSchema>;

export type WhatsAppConfigStatus = {
  configured: boolean;
  embeddedSignupReady: boolean;
  webhookReady: boolean;
  encryptionReady: boolean;
  missingVars: string[];
  graphApiVersion: string;
};

const REQUIRED_ENV_KEYS = [
  "META_APP_ID",
  "META_APP_SECRET",
  "META_CONFIG_ID",
  "META_WEBHOOK_VERIFY_TOKEN",
  "WHATSAPP_TOKEN_ENCRYPTION_KEY",
] as const;

/**
 * Inspect whether Meta & WhatsApp server configuration is present without
 * throwing or revealing any secret values.
 */
export function getWhatsAppConfigStatus(env: NodeJS.ProcessEnv = process.env): WhatsAppConfigStatus {
  const missingVars = REQUIRED_ENV_KEYS.filter((key) => !env[key]?.trim());
  const hasAppId = Boolean(env.META_APP_ID?.trim());
  const hasConfigId = Boolean(env.META_CONFIG_ID?.trim());
  const hasAppSecret = Boolean(env.META_APP_SECRET?.trim());
  const hasWebhookSecret = Boolean((env.META_WEBHOOK_APP_SECRET || env.META_APP_SECRET)?.trim());
  const hasVerifyToken = Boolean(env.META_WEBHOOK_VERIFY_TOKEN?.trim());
  const hasEncryptionKey = Boolean(env.WHATSAPP_TOKEN_ENCRYPTION_KEY?.trim());
  const graphApiVersion = env.META_GRAPH_API_VERSION?.trim() || "v21.0";

  return {
    configured: missingVars.length === 0 && hasWebhookSecret,
    embeddedSignupReady: hasAppId && hasConfigId && hasAppSecret && hasEncryptionKey,
    webhookReady: hasVerifyToken && hasWebhookSecret,
    encryptionReady: hasEncryptionKey,
    missingVars: [...missingVars],
    graphApiVersion,
  };
}

/**
 * Load and validate full server-side WhatsApp configuration.
 * Throws an explicit error if required secrets or Meta identifiers are missing.
 */
export function getWhatsAppServerConfig(env: NodeJS.ProcessEnv = process.env): WhatsAppServerConfig {
  const raw = {
    appId: env.META_APP_ID || "",
    appSecret: env.META_APP_SECRET || "",
    configId: env.META_CONFIG_ID || "",
    graphApiVersion: env.META_GRAPH_API_VERSION?.trim() || "v21.0",
    webhookVerifyToken: env.META_WEBHOOK_VERIFY_TOKEN || "",
    webhookAppSecret: env.META_WEBHOOK_APP_SECRET?.trim() || env.META_APP_SECRET?.trim() || "",
    encryptionKey: env.WHATSAPP_TOKEN_ENCRYPTION_KEY || "",
    appBaseUrl: env.APP_BASE_URL?.trim() || SITE_URL,
  };

  const result = metaConfigSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`WhatsApp integration configuration is incomplete: ${details}`);
  }
  return result.data;
}

/**
 * Non-secret public identifiers safe to pass to the Embedded Signup v4 client
 * component (`FB.init` and `FB.login` `config_id`).
 */
export function getWhatsAppPublicSignupConfig(env: NodeJS.ProcessEnv = process.env): {
  ready: boolean;
  appId: string;
  configId: string;
  graphApiVersion: string;
} {
  const appId = env.META_APP_ID?.trim() || "";
  const configId = env.META_CONFIG_ID?.trim() || "";
  const graphApiVersion = env.META_GRAPH_API_VERSION?.trim() || "v21.0";
  const status = getWhatsAppConfigStatus(env);
  return {
    ready: status.embeddedSignupReady,
    appId: status.embeddedSignupReady ? appId : "",
    configId: status.embeddedSignupReady ? configId : "",
    graphApiVersion,
  };
}

/**
 * Resolve Meta webhook verification token without requiring unrelated Embedded Signup vars.
 */
export function getWhatsAppWebhookVerifyToken(env: NodeJS.ProcessEnv = process.env): string {
  const token = env.META_WEBHOOK_VERIFY_TOKEN?.trim() || "";
  if (token.length < 8) {
    throw new Error("META_WEBHOOK_VERIFY_TOKEN is missing or shorter than 8 characters.");
  }
  return token;
}

/**
 * Resolve Meta webhook HMAC secret (`META_WEBHOOK_APP_SECRET` or `META_APP_SECRET`).
 */
export function getWhatsAppWebhookSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = (env.META_WEBHOOK_APP_SECRET?.trim() || env.META_APP_SECRET?.trim() || "");
  if (secret.length < 10) {
    throw new Error("META_WEBHOOK_APP_SECRET or META_APP_SECRET is required to verify webhook signatures.");
  }
  return secret;
}
