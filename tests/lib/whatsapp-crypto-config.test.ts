import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import {
  decryptWhatsAppToken,
  encryptWhatsAppToken,
  loadEncryptionKeyRing,
  maskSecret,
} from "@/lib/whatsapp/crypto";
import {
  getWhatsAppConfigStatus,
  getWhatsAppPublicSignupConfig,
  getWhatsAppServerConfig,
} from "@/lib/whatsapp/config";
import { normalizeWhatsAppPhone } from "@/lib/whatsapp/phone";

const HEX_KEY_V1 = randomBytes(32).toString("hex");
const BASE64_KEY_V2 = randomBytes(32).toString("base64");

describe("WhatsApp AES-256-GCM token encryption", () => {
  it("encrypts and decrypts tokens using 64-hex and 32-byte base64 keys", () => {
    const env = { WHATSAPP_TOKEN_ENCRYPTION_KEY: HEX_KEY_V1 } as NodeJS.ProcessEnv;
    const token = "EAAGm0PX4ZCpsBA-example-meta-token-12345";
    const aad = "agency-a:conn-1";

    const encrypted = encryptWhatsAppToken(token, { aad, env });
    expect(encrypted.keyVersion).toBe("v1");
    expect(encrypted.ciphertext.startsWith("v1:")).toBe(true);
    expect(encrypted.ciphertext).not.toContain(token);

    const decrypted = decryptWhatsAppToken(encrypted.ciphertext, { aad, env });
    expect(decrypted).toBe(token);
  });

  it("enforces tenant AAD binding and rejects tampered ciphertext", () => {
    const env = { WHATSAPP_TOKEN_ENCRYPTION_KEY: HEX_KEY_V1 } as NodeJS.ProcessEnv;
    const encrypted = encryptWhatsAppToken("secret-token-a", { aad: "agency-a:conn-1", env });

    // Wrong agency AAD must fail GCM authentication
    expect(() =>
      decryptWhatsAppToken(encrypted.ciphertext, { aad: "agency-b:conn-1", env }),
    ).toThrow();

    // Tampered payload must fail
    const parts = encrypted.ciphertext.split(":");
    parts[3] = `${parts[3]!.slice(0, -2)}AA`;
    expect(() =>
      decryptWhatsAppToken(parts.join(":"), { aad: "agency-a:conn-1", env }),
    ).toThrow();
  });

  it("supports versioned key rotation without breaking older encrypted tokens", () => {
    const envV1 = { WHATSAPP_TOKEN_ENCRYPTION_KEY: HEX_KEY_V1 } as NodeJS.ProcessEnv;
    const oldCipher = encryptWhatsAppToken("legacy-token", { aad: "ag-1:c-1", env: envV1 });
    expect(oldCipher.keyVersion).toBe("v1");

    const envRotated = {
      WHATSAPP_TOKEN_ENCRYPTION_KEY: HEX_KEY_V1,
      WHATSAPP_TOKEN_ENCRYPTION_KEYS_JSON: JSON.stringify({ v1: HEX_KEY_V1, v2: BASE64_KEY_V2 }),
    } as NodeJS.ProcessEnv;

    const ring = loadEncryptionKeyRing(envRotated);
    expect(ring.activeVersion).toBe("v2");

    // Old v1 ciphertext still decrypts
    expect(decryptWhatsAppToken(oldCipher.ciphertext, { aad: "ag-1:c-1", env: envRotated })).toBe("legacy-token");

    // New encryptions use v2
    const newCipher = encryptWhatsAppToken("rotated-token", { aad: "ag-1:c-1", env: envRotated });
    expect(newCipher.keyVersion).toBe("v2");
    expect(decryptWhatsAppToken(newCipher.ciphertext, { aad: "ag-1:c-1", env: envRotated })).toBe("rotated-token");
  });

  it("rejects empty tokens and invalid key lengths, and masks secrets safely", () => {
    expect(() =>
      encryptWhatsAppToken("   ", { env: { WHATSAPP_TOKEN_ENCRYPTION_KEY: HEX_KEY_V1 } as NodeJS.ProcessEnv }),
    ).toThrow(/empty/i);
    expect(() =>
      loadEncryptionKeyRing({ WHATSAPP_TOKEN_ENCRYPTION_KEY: "too-short" } as NodeJS.ProcessEnv),
    ).toThrow(/32-byte/i);
    expect(maskSecret("EAAG1234567890WXYZ")).toBe("EAAG••••WXYZ");
    expect(maskSecret("short")).toBe("••••••••");
  });
});

describe("WhatsApp TypeScript server & public configuration", () => {
  it("reports missing env keys accurately without throwing", () => {
    const status = getWhatsAppConfigStatus({} as NodeJS.ProcessEnv);
    expect(status.configured).toBe(false);
    expect(status.embeddedSignupReady).toBe(false);
    expect(status.missingVars).toContain("META_APP_ID");
    expect(status.missingVars).toContain("WHATSAPP_TOKEN_ENCRYPTION_KEY");
  });

  it("validates full server config and exposes only non-secret fields to client signup config", () => {
    const env = {
      META_APP_ID: "123456789012345",
      META_APP_SECRET: "super-secret-meta-app-secret",
      META_CONFIG_ID: "987654321098765",
      META_GRAPH_API_VERSION: "v21.0",
      META_WEBHOOK_VERIFY_TOKEN: "nammabhoomi-verify-token",
      META_WEBHOOK_APP_SECRET: "super-secret-webhook-secret",
      WHATSAPP_TOKEN_ENCRYPTION_KEY: HEX_KEY_V1,
      APP_BASE_URL: "https://nammabhoomi.in",
    } as NodeJS.ProcessEnv;

    const serverConfig = getWhatsAppServerConfig(env);
    expect(serverConfig.appId).toBe("123456789012345");
    expect(serverConfig.graphApiVersion).toBe("v21.0");

    const publicConfig = getWhatsAppPublicSignupConfig(env);
    expect(publicConfig).toEqual({
      ready: true,
      appId: "123456789012345",
      configId: "987654321098765",
      graphApiVersion: "v21.0",
    });
    expect(JSON.stringify(publicConfig)).not.toContain("super-secret");
    expect(JSON.stringify(publicConfig)).not.toContain(HEX_KEY_V1);
  });
});

describe("WhatsApp phone number normalization", () => {
  it("normalizes Indian mobile formats and international E.164 numbers", () => {
    expect(normalizeWhatsAppPhone("9876543210")).toEqual({
      ok: true,
      e164: "+919876543210",
      country: "IN",
      nationalNumber: "9876543210",
    });
    expect(normalizeWhatsAppPhone("098765 43210")).toEqual({
      ok: true,
      e164: "+919876543210",
      country: "IN",
      nationalNumber: "9876543210",
    });
    expect(normalizeWhatsAppPhone("+91-98450-12345")).toEqual({
      ok: true,
      e164: "+919845012345",
      country: "IN",
      nationalNumber: "9845012345",
    });
    expect(normalizeWhatsAppPhone("+1 415 555 2671")).toEqual({
      ok: true,
      e164: "+14155552671",
      country: "US",
      nationalNumber: "4155552671",
    });
  });

  it("rejects invalid or non-mobile Indian numbers", () => {
    expect(normalizeWhatsAppPhone("").ok).toBe(false);
    expect(normalizeWhatsAppPhone("12345").ok).toBe(false);
    expect(normalizeWhatsAppPhone("5123456789").ok).toBe(false);
  });
});
