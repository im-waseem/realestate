import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const CURRENT_KEY_VERSION = "v1";

export type KeyRing = Record<string, Buffer>;

export type SecretKeyEnvConfig = {
  primaryEnvVar: string;
  rotatedJsonEnvVar?: string;
  activeVersionEnvVar?: string;
  fallbackPrimaryEnvVar?: string;
  missingKeyMessage?: string;
};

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
 * Load versioned 256-bit AES keys from environment variables with rotation support.
 */
export function loadSecretKeyRing(
  config: SecretKeyEnvConfig,
  env: NodeJS.ProcessEnv = process.env,
): {
  activeVersion: string;
  keys: KeyRing;
} {
  const keys: KeyRing = {};
  const primary =
    env[config.primaryEnvVar]?.trim() ||
    (config.fallbackPrimaryEnvVar ? env[config.fallbackPrimaryEnvVar]?.trim() : "");
  if (primary) {
    const label = env[config.primaryEnvVar]?.trim()
      ? config.primaryEnvVar
      : config.fallbackPrimaryEnvVar || config.primaryEnvVar;
    keys[CURRENT_KEY_VERSION] = decodeKeyMaterial(primary, label);
  }

  const rotatedEnv = config.rotatedJsonEnvVar;
  const rotatedJson = rotatedEnv ? env[rotatedEnv]?.trim() : "";
  if (rotatedJson && rotatedEnv) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rotatedJson);
    } catch {
      throw new Error(`${rotatedEnv} must be valid JSON.`);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(`${rotatedEnv} must be an object mapping version to key.`);
    }
    for (const [version, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!/^v[1-9][0-9]*$/.test(version) || typeof value !== "string") {
        throw new Error(`Invalid encryption key entry version "${version}".`);
      }
      keys[version] = decodeKeyMaterial(value, `${rotatedEnv}.${version}`);
    }
  }

  const versions = Object.keys(keys);
  if (!versions.length) {
    throw new Error(config.missingKeyMessage || `${config.primaryEnvVar} is not configured.`);
  }

  const activeEnv = config.activeVersionEnvVar;
  const requestedActive = activeEnv ? env[activeEnv]?.trim() : "";
  if (requestedActive) {
    if (!keys[requestedActive]) {
      throw new Error(`Active encryption key version "${requestedActive}" is missing from configured keys.`);
    }
    return { activeVersion: requestedActive, keys };
  }

  const sorted = [...versions].sort((a, b) => Number(b.slice(1)) - Number(a.slice(1)));
  return { activeVersion: sorted[0]!, keys };
}

/**
 * Encrypt a plaintext secret using AES-256-GCM with optional AAD tenant binding.
 */
export function encryptVersionedSecret(
  plaintext: string,
  config: SecretKeyEnvConfig,
  options: { aad?: string; env?: NodeJS.ProcessEnv; emptyErrorMessage?: string } = {},
): { ciphertext: string; keyVersion: string } {
  const token = plaintext.trim();
  if (!token) {
    throw new Error(options.emptyErrorMessage || "Cannot encrypt an empty secret.");
  }

  const { activeVersion, keys } = loadSecretKeyRing(config, options.env);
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
 * Decrypt an AES-256-GCM versioned secret payload.
 */
export function decryptVersionedSecret(
  payload: string,
  config: SecretKeyEnvConfig,
  options: { aad?: string; env?: NodeJS.ProcessEnv } = {},
): string {
  const parts = payload.trim().split(":");
  if (parts.length !== 4) {
    throw new Error("Encrypted token payload format is invalid.");
  }

  const [version, ivB64, tagB64, dataB64] = parts as [string, string, string, string];
  const { keys } = loadSecretKeyRing(config, options.env);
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

export function maskSecretValue(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
