import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentUser } from "@/lib/auth";
import { DEMO_MODE } from "@/lib/demo/config";
import { recordCrmActivity } from "@/lib/crm/leads";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AGENCY_IMPORT_FIELD_KEYS,
  type AgencyImportFieldKey,
} from "@/lib/ai/agency-import/extractor";

export class AgencyImportAuthError extends Error {
  readonly status: number;

  constructor(message: string, status = 403) {
    super(message);
    this.name = "AgencyImportAuthError";
    this.status = status;
  }
}

export class AgencyImportValidationError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AgencyImportValidationError";
    this.status = status;
  }
}

type DbClient = SupabaseClient<Database>;

export async function requireAgencyProfileImportAdmin() {
  if (DEMO_MODE) {
    throw new AgencyImportAuthError("Agency profile import is unavailable in demo mode.", 403);
  }
  const user = await currentUser();
  if (!user) {
    throw new AgencyImportAuthError("Sign in to import agency profile details.", 401);
  }
  if (user.role !== "agency_admin" || !user.agency_id) {
    throw new AgencyImportAuthError("Only agency admins can import and update agency details.", 403);
  }
  if (user.agency_status !== "approved" || user.agency_is_active === false) {
    throw new AgencyImportAuthError("Your agency must be active and approved before importing profile details.", 403);
  }

  const supabase = await createSupabaseServerClient();
  return { user, agencyId: user.agency_id, supabase };
}

export async function loadAgencyProfileForImport(
  supabase: DbClient,
  agencyId: string,
): Promise<Partial<Record<AgencyImportFieldKey, string | null>>> {
  const { data, error } = await supabase
    .from("agencies")
    .select(
      "id,name,description,logo_url,contact_name,contact_email,phone,whatsapp,website,registration_number,address,city,state,postal_code,service_areas,working_hours,card_tagline",
    )
    .eq("id", agencyId)
    .maybeSingle();

  if (error) {
    throw new AgencyImportValidationError(`Unable to load existing agency profile: ${error.message}`, 500);
  }
  if (!data) {
    throw new AgencyImportAuthError("Agency profile not found.", 404);
  }

  return data as Partial<Record<AgencyImportFieldKey, string | null>>;
}

const MAX_FIELD_LENGTHS: Record<AgencyImportFieldKey, number> = {
  name: 150,
  description: 2000,
  logo_url: 1000,
  contact_name: 100,
  contact_email: 254,
  phone: 25,
  whatsapp: 25,
  website: 300,
  registration_number: 100,
  address: 500,
  city: 100,
  state: 100,
  postal_code: 20,
  service_areas: 1000,
  working_hours: 300,
  card_tagline: 160,
};

export function validateApprovedProfileUpdates(
  rawFields: Record<string, unknown>,
): Partial<Record<AgencyImportFieldKey, string>> {
  const validated: Partial<Record<AgencyImportFieldKey, string>> = {};
  const allowedSet = new Set<string>(AGENCY_IMPORT_FIELD_KEYS);

  for (const [key, rawValue] of Object.entries(rawFields)) {
    if (!allowedSet.has(key)) continue;
    if (typeof rawValue !== "string") continue;

    const field = key as AgencyImportFieldKey;
    const trimmed = rawValue.trim();
    if (!trimmed) continue;

    const maxLen = MAX_FIELD_LENGTHS[field];
    if (trimmed.length > maxLen) {
      throw new AgencyImportValidationError(
        `${field.replace(/_/g, " ")} must be ${maxLen} characters or fewer.`,
        400,
      );
    }

    if (field === "contact_email") {
      const normalizedEmail = trimmed.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        throw new AgencyImportValidationError("Enter a valid business email address.", 400);
      }
      validated.contact_email = normalizedEmail;
      continue;
    }

    if (field === "phone" || field === "whatsapp") {
      if (!/^[+\d ()-]{7,25}$/.test(trimmed)) {
        throw new AgencyImportValidationError(
          field === "phone" ? "Enter a valid phone number." : "Enter a valid WhatsApp number.",
          400,
        );
      }
      validated[field] = trimmed;
      continue;
    }

    if (field === "website") {
      let parsed: URL;
      try {
        parsed = new URL(trimmed);
      } catch {
        throw new AgencyImportValidationError("Enter a valid website URL starting with https:// or http://.", 400);
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new AgencyImportValidationError("Website URLs must use http:// or https://.", 400);
      }
      validated.website = trimmed;
      continue;
    }

    if (field === "logo_url") {
      if (!/^\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(trimmed)) {
        let parsedLogo: URL;
        try {
          parsedLogo = new URL(trimmed);
        } catch {
          throw new AgencyImportValidationError("Logo URL must be a valid HTTPS image URL.", 400);
        }
        if (parsedLogo.protocol !== "https:") {
          throw new AgencyImportValidationError("Logo URLs must use HTTPS.", 400);
        }
      }
      validated.logo_url = trimmed;
      continue;
    }

    validated[field] = trimmed;
  }

  if (Object.keys(validated).length === 0) {
    throw new AgencyImportValidationError("Select at least one non-empty field to save.", 400);
  }

  return validated;
}

export async function saveApprovedAgencyProfileUpdates(options: {
  supabase: DbClient;
  agencyId: string;
  actorName: string;
  approvedFields: Record<string, unknown>;
}): Promise<{ updatedFields: AgencyImportFieldKey[]; profile: Partial<Record<AgencyImportFieldKey, string | null>> }> {
  const payload = validateApprovedProfileUpdates(options.approvedFields);
  const updatedFields = Object.keys(payload) as AgencyImportFieldKey[];

  const { data, error } = await options.supabase
    .from("agencies")
    .update(payload)
    .eq("id", options.agencyId)
    .select(
      "id,name,description,logo_url,contact_name,contact_email,phone,whatsapp,website,registration_number,address,city,state,postal_code,service_areas,working_hours,card_tagline",
    )
    .maybeSingle();

  if (error) {
    throw new AgencyImportValidationError(`Unable to save agency details: ${error.message}`, 500);
  }
  if (!data) {
    throw new AgencyImportAuthError("Agency profile not found.", 404);
  }

  await recordCrmActivity(
    options.supabase,
    options.agencyId,
    options.actorName,
    `Imported and approved ${updatedFields.length} agency profile field${updatedFields.length === 1 ? "" : "s"} with AI`,
  );

  return {
    updatedFields,
    profile: data as Partial<Record<AgencyImportFieldKey, string | null>>,
  };
}
