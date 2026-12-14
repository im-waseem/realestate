import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const CURRENT_KEY_VERSION = "v1";

export type KeyRing = Record<string, Buffer>;

function decodeKeyMaterial(raw: string, label: string): Buffer {
  const trimmed = raw.trim();
  if (/^[a-fA-F0-9]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  const base64Buf = Buffer.from(trimmed, "base64");
  if (base64Buf.length === KEY_BYTES) {
    return base64Buf;
  }
  throw new Error(
    `${label} must be a 32-byte key encoded as 64 hex characters or 44-character base64.`,
  );
}

/**
 * Load versioned 256-bit AES keys from environment variables.
 * Supports key rotation via `WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON` (e.g. `{"v1":"...","v2":"..."}`)
 * while using `WHATSAPP_TOKEN_ENCRYPTION_KEY` as the primary v1 key.
 */
export function loadEncryptionKeyRing(env: NodeJS.ProcessEnv = process.env): {
  activeVersion: string;
  keys: KeyRing;
} {
  const keys: KeyRing = {};
  const primary = env.WHATSAPP_TOKEN_ENCRYPTION_KEY?.trim();
  if (primary) {
    keys[CURRENT_KEY_VERSION] = decodeKeyMaterial(primary, "WHATSAPP_TOKEN_ENCRYPTION_KEY");
  }

  const rotatedJson = env.WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON?.trim();
  if (rotatedJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rotatedJson);
    } catch {
      throw new Error("WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON must be valid JSON.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON must be an object mapping version to key.");
    }
    for (const [version, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!/^v[1-9][0-9]*$/.test(version) || typeof value !== "string") {
        throw new Error(`Invalid encryption key entry version "${version}".`);
      }
      keys[version] = decodeKeyMaterial(value, `WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON.${version}`);
    }
  }

  const versions = Object.keys(keys);
  if (!versions.length) {
    throw new Error("WHATSAPP_TOKEN_ENCRYPTION_KEY is not configured.");
  }

  const requestedActive = env.WHATSAPP_TOKEN_ENCRYPTION_ACTIVE_VERSION?.trim();
  if (requestedActive) {
    if (!keys[requestedActive]) {
      throw new Error(`Active encryption key version "${requestedActive}" is missing from configured keys.`);
    }
    return { activeVersion: requestedActive, keys };
  }

  // Pick highest numeric version when rotated keys exist
  const sorted = [...versions].sort(
    (a, b) => Number(b.slice(1)) - Number(a.slice(1)),
  );
  return { activeVersion: sorted[0]!, keys };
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
  const token = plaintextToken.trim();
  if (!token) {
    throw new Error("Cannot encrypt an empty WhatsApp token.");
  }

  const { activeVersion, keys } = loadEncryptionKeyRing(options.env);
  const key = keys[activeVersion];
  if (!key) {
    throw new Error(`Encryption key "${activeVersion}" is unavailable.`);
  }

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  if (options.aad) {
    cipher.setAAD(Buffer.from(options.aad, "utf8"));
  }

  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    keyVersion: activeVersion,
    ciphertext: [
      activeVersion,
      iv.toString("base64url"),
      authTag.toString("base64url"),
      encrypted.toString("base64url"),
    ].join(":"),
  };
}

/**
 * Decrypt a stored AES-256-GCM encrypted token payload.
 */
export function decryptWhatsAppToken(
  payload: string,
  options: { aad?: string; env?: NodeJS.ProcessEnv } = {},
): string {
  const parts = payload.trim().split(":");
  if (parts.length !== 4) {
    throw new Error("Encrypted token payload format is invalid.");
  }

  const [version, ivB64, tagB64, dataB64] = parts as [string, string, string, string];
  const { keys } = loadEncryptionKeyRing(options.env);
  const key = keys[version];
  if (!key) {
    throw new Error(`Decryption key for version "${version}" is not configured.`);
  }

  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  const data = Buffer.from(dataB64, "base64url");

  if (iv.length !== IV_BYTES || authTag.length !== 16 || data.length === 0) {
    throw new Error("Encrypted token payload metadata is malformed.");
  }

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  if (options.aad) {
    decipher.setAAD(Buffer.from(options.aad, "utf8"));
  }
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Safe non-reversible preview for diagnostics without leaking tokens.
 */
export function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
