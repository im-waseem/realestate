import "server-only";
import {
  decryptVersionedSecret,
  encryptVersionedSecret,
  loadSecretKeyRing,
  maskSecretValue,
  type KeyRing,
  type SecretKeyEnvConfig,
} from "@/lib/crypto/secrets";

export type { KeyRing };

const WHATSAPP_KEY_CONFIG: SecretKeyEnvConfig = {
  primaryEnvVar: "WHATSAPP_TOKEN_ENCRYPTION_KEY",
  rotatedJsonEnvVar: "WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON",
  activeVersionEnvVar: "WHATSAPP_TOKEN_ENCRYPTION_ACTIVE_VERSION",
  missingKeyMessage: "WHATSAPP_TOKEN_ENCRYPTION_KEY is not configured.",
};

/**
 * Load versioned 256-bit AES keys from environment variables.
 * Supports key rotation via `WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON` (e.g. `{"v1":"...","v2":"..."}`)
 * while using `WHATSAPP_TOKEN_ENCRYPTION_KEY` as the primary v1 key.
 */
export function loadEncryptionKeyRing(env: NodeJS.ProcessEnv = process.env): {
  activeVersion: string;
  keys: KeyRing;
} {
  return loadSecretKeyRing(WHATSAPP_KEY_CONFIG, env);
}

/**
 * Encrypt a sensitive Meta access token using AES-256-GCM with an authenticated
 * versioned format: `v{n}:<iv_b64url>:<tag_b64url>:<ciphertext_b64url>`.
 * Optional `aad` (e.g. agency_id + connection_id) binds ciphertext to its tenant row.
 */
export function encryptWhatsAppToken(
  plaintextToken: string,
  options: { aad?: string; env?: NodeJS.ProcessEnv } = {},
): { ciphertext: string; keyVersion: string } {
  return encryptVersionedSecret(plaintextToken, WHATSAPP_KEY_CONFIG, {
    ...options,
    emptyErrorMessage: "Cannot encrypt an empty WhatsApp token.",
  });
}

/**
 * Decrypt a stored AES-256-GCM encrypted token payload.
 */
export function decryptWhatsAppToken(
  payload: string,
  options: { aad?: string; env?: NodeJS.ProcessEnv } = {},
): string {
  return decryptVersionedSecret(payload, WHATSAPP_KEY_CONFIG, options);
}

/**
 * Safe non-reversible preview for diagnostics without leaking tokens.
 */
export function maskSecret(secret: string): string {
  return maskSecretValue(secret);
}
