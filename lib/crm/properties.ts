import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Property } from "@/lib/supabase/database.types";
import { CrmServiceError } from "./leads";

type DbClient = SupabaseClient<Database>;

export type PropertySearchCriteria = {
  agencyId: string;
  query?: string;
  intent?: "sale" | "rent" | "lease";
  propertyType?: string;
  city?: string;
  locality?: string;
  minPrice?: number;
  maxPrice?: number;
  minBeds?: number;
  status?: string;
  limit?: number;
};

export type PropertySummaryMatch = {
  id: string;
  title: string;
  intent: string;
  type: string;
  price: number;
  beds: number;
  baths: number;
  area: number;
  locality: string;
  city: string;
  status: string;
  furnishing: string;
  negotiable: boolean;
  score?: number;
  reasons?: string[];
};

function toSummary(row: Property, extras?: { score?: number; reasons?: string[] }): PropertySummaryMatch {
  return {
    id: row.id,
    title: row.title,
    intent: row.intent,
    type: row.type,
    price: Number(row.price),
    beds: Number(row.beds),
    baths: Number(row.baths),
    area: Number(row.area),
    locality: row.locality,
    city: row.city,
    status: row.status,
    furnishing: row.furnishing,
    negotiable: Boolean(row.negotiable),
    ...(extras?.score !== undefined ? { score: extras.score } : {}),
    ...(extras?.reasons !== undefined ? { reasons: extras.reasons } : {}),
  };
}

/**
 * Search properties strictly within the authenticated agency boundary.
 */
export async function searchAgencyProperties(
  client: DbClient,
  criteria: PropertySearchCriteria,
): Promise<PropertySummaryMatch[]> {
  const { data, error } = await client
    .from("properties")
    .select("*")
    .eq("agency_id", criteria.agencyId)
    .order("featured", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    throw new CrmServiceError(`Unable to search agency properties: ${error.message}`, 500);
  }

  const rows = (data || []) as Property[];
  const q = criteria.query?.trim().toLowerCase() || "";
  const cityQ = criteria.city?.trim().toLowerCase() || "";
  const localityQ = criteria.locality?.trim().toLowerCase() || "";
  const typeQ = criteria.propertyType?.trim().toLowerCase() || "";
  const allowedStatus = criteria.status?.trim().toLowerCase() || "published";

  const filtered = rows.filter((row) => {
    if (allowedStatus !== "all" && row.status.toLowerCase() !== allowedStatus) return false;
    if (criteria.intent && row.intent !== criteria.intent) return false;
    if (typeQ && !row.type.toLowerCase().includes(typeQ)) return false;
    if (cityQ && !row.city.toLowerCase().includes(cityQ)) return false;
    if (localityQ && !row.locality.toLowerCase().includes(localityQ)) return false;
    if (criteria.minPrice !== undefined && Number(row.price) < criteria.minPrice) return false;
    if (criteria.maxPrice !== undefined && Number(row.price) > criteria.maxPrice) return false;
    if (criteria.minBeds !== undefined && Number(row.beds) < criteria.minBeds) return false;
    if (q) {
      const hay = `${row.title} ${row.type} ${row.locality} ${row.city} ${row.description} ${row.amenities}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const limit = Math.min(Math.max(criteria.limit ?? 10, 1), 25);
  return filtered.slice(0, limit).map((row) => toSummary(row));
}

/**
 * Rank published agency properties against customer requirements with deterministic scoring.
 */
export async function matchPropertiesForRequirements(
  client: DbClient,
  criteria: {
    agencyId: string;
    intent?: "sale" | "rent" | "lease";
    propertyType?: string;
    city?: string;
    locality?: string;
    budgetMax?: number;
    minBeds?: number;
    limit?: number;
  },
): Promise<PropertySummaryMatch[]> {
  const { data, error } = await client
    .from("properties")
    .select("*")
    .eq("agency_id", criteria.agencyId)
    .eq("status", "published")
    .limit(100);

  if (error) {
    throw new CrmServiceError(`Unable to match properties: ${error.message}`, 500);
  }

  const rows = (data || []) as Property[];
  const scored: PropertySummaryMatch[] = [];

  for (const row of rows) {
    if (criteria.intent && row.intent !== criteria.intent) continue;

    let score = 10;
    const reasons: string[] = [];

    if (criteria.budgetMax !== undefined && criteria.budgetMax > 0) {
      const price = Number(row.price);
      if (price <= criteria.budgetMax) {
        score += 35;
        reasons.push("Within budget");
      } else if (price <= criteria.budgetMax * 1.12) {
        score += 15;
        reasons.push("Slightly above budget (within 12%)");
      } else {
        continue;
      }
    }

    if (criteria.locality && row.locality.toLowerCase().includes(criteria.locality.trim().toLowerCase())) {
      score += 25;
      reasons.push(`Located in ${row.locality}`);
    } else if (criteria.city && row.city.toLowerCase().includes(criteria.city.trim().toLowerCase())) {
      score += 12;
      reasons.push(`City match (${row.city})`);
    }

    if (
      criteria.propertyType &&
      row.type.toLowerCase().includes(criteria.propertyType.trim().toLowerCase())
    ) {
      score += 15;
      reasons.push(`${row.type} match`);
    }

    if (criteria.minBeds !== undefined && Number(row.beds) >= criteria.minBeds) {
      score += 15;
      reasons.push(`${row.beds} BHK`);
    }

    if (row.featured) {
      score += 5;
    }

    scored.push(toSummary(row, { score, reasons }));
  }

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const limit = Math.min(Math.max(criteria.limit ?? 5, 1), 15);
  return scored.slice(0, limit);
}
