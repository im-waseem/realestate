import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

export type NormalizedPhoneResult =
  | {
      ok: true;
      e164: string;
      country: CountryCode | undefined;
      nationalNumber: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Normalize and validate phone numbers for WhatsApp Business messaging.
 * Defaults to India (`IN`) when no country prefix is provided, and always outputs
 * strict E.164 format (e.g. `+919876543210`).
 */
export function normalizeWhatsAppPhone(
  input: string,
  defaultCountry: CountryCode = "IN",
): NormalizedPhoneResult {
  const cleaned = input.trim().replace(/[^\d+]/g, "");
  if (!cleaned) {
    return { ok: false, error: "Phone number is required." };
  }

  // Handle common Indian 0-prefixed 11-digit entries like 09876543210
  const candidate =
    defaultCountry === "IN" && /^0[6-9]\d{9}$/.test(cleaned)
      ? `+91${cleaned.slice(1)}`
      : cleaned;

  const parsed = parsePhoneNumberFromString(candidate, defaultCountry);
  if (!parsed || !parsed.isValid()) {
    return { ok: false, error: "Enter a valid phone number with country code or 10-digit Indian mobile number." };
  }

  if (parsed.country === "IN" && !/^[6-9]\d{9}$/.test(parsed.nationalNumber)) {
    return { ok: false, error: "Indian mobile numbers must start with digits 6 through 9." };
  }

  return {
    ok: true,
    e164: parsed.number,
    country: parsed.country,
    nationalNumber: parsed.nationalNumber,
  };
}
