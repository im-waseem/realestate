import "server-only";
import { DEMO_MODE } from "@/lib/demo/config";
import { createDemoSeed } from "@/lib/demo/seed";
import type { PublicAgencyPropertyDetail, PublicProperty } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const PUBLIC_AGENCY_PROPERTY_SELECT =
  "id,agency_id,title,intent,transaction_type,property_category,type,price,security_deposit,maintenance_fee,available_from,beds,baths,area,locality,city,lat,lng,description,amenities,images,featured,floor_number,total_floors,car_parking,two_wheeler_parking,furnishing,age_years,created_at";

export interface PublicAgencyTeamMember {
  id: string;
  name: string;
  roleLabel: string;
}

export interface PublicAgencyServiceCategory {
  trade: string;
  count: number;
  areas: string[];
}

export interface AgencyPropertyQueryOptions {
  agencyId: string;
  agencyName: string;
  page?: number;
  limit?: number;
  searchText?: string;
  intent?: string;
  propertyType?: string;
  minPrice?: number;
  maxPrice?: number;
  minBeds?: number;
  sort?: "newest" | "price-low" | "price-high";
}

export interface PublicAgencyPropertiesResult {
  items: PublicProperty[];
  allPublished: PublicProperty[];
  featuredItems: PublicProperty[];
  total: number;
  saleCount: number;
  rentCount: number;
  leaseCount: number;
  categories: Array<{ type: string; count: number }>;
  localities: string[];
}

function hasAdminEnv(): boolean {
  return Boolean(
    !DEMO_MODE &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY,
  );
}

function roundCoord(value: number | null | undefined, digits = 2): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function mapRawToPublicProperty(
  row: Record<string, unknown>,
  agencyName: string,
  totalCount: number,
): PublicProperty {
  return {
    id: String(row.id),
    title: String(row.title || ""),
    intent: String(row.intent || "sale"),
    type: String(row.type || "Property"),
    price: Number(row.price ?? 0),
    beds: Number(row.beds ?? 0),
    baths: Number(row.baths ?? 0),
    area: Number(row.area ?? 0),
    locality: String(row.locality || ""),
    city: String(row.city || ""),
    description: String(row.description || "")
      .replace(/\[Sample Demo Listing[^\]]*\]/gi, "")
      .trim(),
    amenities: typeof row.amenities === "string" ? row.amenities : JSON.stringify(row.amenities || []),
    images: typeof row.images === "string" ? row.images : JSON.stringify(row.images || []),
    floor_number: typeof row.floor_number === "number" ? row.floor_number : 0,
    total_floors: typeof row.total_floors === "number" ? row.total_floors : null,
    car_parking: typeof row.car_parking === "number" ? row.car_parking : 0,
    two_wheeler_parking: typeof row.two_wheeler_parking === "number" ? row.two_wheeler_parking : 0,
    furnishing: typeof row.furnishing === "string" ? row.furnishing : "",
    age_years: typeof row.age_years === "number" ? row.age_years : null,
    map_lat: roundCoord(typeof row.lat === "number" ? row.lat : null, 2),
    map_lng: roundCoord(typeof row.lng === "number" ? row.lng : null, 2),
    agency_name: agencyName,
    total_count: totalCount,
  };
}

/**
 * Fetches strictly published, customer-visible properties for a single approved & active agency.
 * Never returns private owner details, street address, or another agency's inventory.
 */
export async function getPublicAgencyProperties(
  options: AgencyPropertyQueryOptions,
): Promise<PublicAgencyPropertiesResult> {
  const page = Math.max(1, Math.min(1000, Math.floor(options.page ?? 1)));
  const limit = Math.max(1, Math.min(48, Math.floor(options.limit ?? 12)));
  const searchText = (options.searchText || "").trim().toLowerCase();
  const intent =
    options.intent === "sale" || options.intent === "rent" || options.intent === "lease"
      ? options.intent
      : "";
  const propertyType = (options.propertyType || "").trim();
  const minPrice = Math.max(0, Number.isFinite(options.minPrice) ? Number(options.minPrice) : 0);
  const maxPrice = Math.max(
    minPrice,
    Number.isFinite(options.maxPrice) ? Number(options.maxPrice) : 1_000_000_000_000,
  );
  const minBeds = Math.max(0, Math.min(50, Math.floor(options.minBeds ?? 0)));
  const sort = options.sort || "newest";

  if (DEMO_MODE) {
    const demo = createDemoSeed();
    if (demo.agency.id !== options.agencyId) {
      return {
        items: [],
        allPublished: [],
        featuredItems: [],
        total: 0,
        saleCount: 0,
        rentCount: 0,
        leaseCount: 0,
        categories: [],
        localities: [],
      };
    }
    const mapped = demo.properties.map((p) =>
      mapRawToPublicProperty(
        {
          id: p.id,
          title: p.title,
          intent: p.intent.toLowerCase(),
          type: p.type,
          price: p.price,
          beds: p.beds,
          baths: p.baths,
          area: p.sqft,
          locality: p.locality,
          city: p.city,
          description: p.description,
          images: JSON.stringify([p.image]),
          furnishing: "semi_furnished",
        },
        demo.agency.name,
        demo.properties.length,
      ),
    );
    return {
      items: mapped.slice(0, limit),
      allPublished: mapped,
      featuredItems: mapped.slice(0, 3),
      total: mapped.length,
      saleCount: mapped.filter((i) => i.intent === "sale").length,
      rentCount: mapped.filter((i) => i.intent === "rent").length,
      leaseCount: mapped.filter((i) => i.intent === "lease").length,
      categories: [],
      localities: Array.from(new Set(mapped.map((m) => m.locality).filter(Boolean))),
    };
  }

  if (!hasAdminEnv()) {
    return {
      items: [],
      allPublished: [],
      featuredItems: [],
      total: 0,
      saleCount: 0,
      rentCount: 0,
      leaseCount: 0,
      categories: [],
      localities: [],
    };
  }

  const admin = createSupabaseAdminClient();

  // Verify the agency itself is approved & active
  const { data: agencyCheck } = await admin
    .from("agencies")
    .select("id,status,is_active")
    .eq("id", options.agencyId)
    .in("status", ["approved", "active"])
    .maybeSingle();

  if (!agencyCheck || agencyCheck.is_active === false) {
    return {
      items: [],
      allPublished: [],
      featuredItems: [],
      total: 0,
      saleCount: 0,
      rentCount: 0,
      leaseCount: 0,
      categories: [],
      localities: [],
    };
  }

  const { data: rawRows, error } = await admin
    .from("properties")
    .select(PUBLIC_AGENCY_PROPERTY_SELECT)
    .eq("agency_id", options.agencyId)
    .eq("status", "published")
    .eq("publicly_visible", true)
    .in("intent", ["sale", "rent", "lease"])
    .order("created_at", { ascending: false })
    .limit(500);

  if (error || !rawRows) {
    return {
      items: [],
      allPublished: [],
      featuredItems: [],
      total: 0,
      saleCount: 0,
      rentCount: 0,
      leaseCount: 0,
      categories: [],
      localities: [],
    };
  }

  const rows = rawRows as unknown as Array<Record<string, unknown>>;
  const allPublished = rows.map((r) => mapRawToPublicProperty(r, options.agencyName, rows.length));
  const featuredRows = rows.filter((r) => r.featured === true);
  const featuredItems = (featuredRows.length > 0 ? featuredRows : rows.slice(0, 6)).map((r) =>
    mapRawToPublicProperty(r, options.agencyName, rows.length),
  );

  const saleCount = allPublished.filter((p) => p.intent === "sale").length;
  const rentCount = allPublished.filter((p) => p.intent === "rent").length;
  const leaseCount = allPublished.filter((p) => p.intent === "lease").length;

  const categoryMap = new Map<string, number>();
  const localitySet = new Set<string>();
  for (const item of allPublished) {
    if (item.type) categoryMap.set(item.type, (categoryMap.get(item.type) ?? 0) + 1);
    if (item.locality) localitySet.add(item.locality);
  }
  const categories = Array.from(categoryMap.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  const filtered = rows.filter((r) => {
    const rIntent = String(r.intent || "");
    const rType = String(r.type || "");
    const rPrice = Number(r.price ?? 0);
    const rBeds = Number(r.beds ?? 0);
    if (intent && rIntent !== intent) return false;
    if (propertyType && rType.toLowerCase() !== propertyType.toLowerCase()) return false;
    if (rPrice < minPrice || rPrice > maxPrice) return false;
    if (rBeds < minBeds) return false;
    if (searchText) {
      const hay = `${String(r.title || "")} ${String(r.locality || "")} ${String(r.city || "")} ${rType}`.toLowerCase();
      if (!hay.includes(searchText)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === "price-low") return Number(a.price ?? 0) - Number(b.price ?? 0);
    if (sort === "price-high") return Number(b.price ?? 0) - Number(a.price ?? 0);
    return String(b.created_at || "").localeCompare(String(a.created_at || ""));
  });

  const offset = (page - 1) * limit;
  const sliced = sorted
    .slice(offset, offset + limit)
    .map((r) => mapRawToPublicProperty(r, options.agencyName, sorted.length));

  return {
    items: sliced,
    allPublished,
    featuredItems,
    total: sorted.length,
    saleCount,
    rentCount,
    leaseCount,
    categories,
    localities: Array.from(localitySet),
  };
}

/**
 * Fetches a single strictly published, customer-visible property for an approved agency.
 */
export async function getPublicAgencyPropertyDetail(options: {
  agencyId: string;
  agencyName: string;
  agencyPhone: string;
  agencyWhatsapp: string;
  propertyId: string;
}): Promise<PublicAgencyPropertyDetail | null> {
  if (!hasAdminEnv()) return null;
  const admin = createSupabaseAdminClient();

  const { data: agencyCheck } = await admin
    .from("agencies")
    .select("id,status,is_active")
    .eq("id", options.agencyId)
    .in("status", ["approved", "active"])
    .maybeSingle();

  if (!agencyCheck || agencyCheck.is_active === false) {
    return null;
  }

  const { data: row, error } = await admin
    .from("properties")
    .select(PUBLIC_AGENCY_PROPERTY_SELECT)
    .eq("id", options.propertyId)
    .eq("agency_id", options.agencyId)
    .eq("status", "published")
    .eq("publicly_visible", true)
    .in("intent", ["sale", "rent", "lease"])
    .maybeSingle();

  if (error || !row) return null;

  const r = row as unknown as Record<string, unknown>;
  return {
    id: String(r.id),
    title: String(r.title || ""),
    intent: String(r.intent || "sale"),
    type: String(r.type || "Property"),
    price: Number(r.price ?? 0),
    negotiable: false,
    security_deposit: Number(r.security_deposit ?? 0),
    maintenance_fee: Number(r.maintenance_fee ?? 0),
    available_from: typeof r.available_from === "string" ? r.available_from : null,
    beds: Number(r.beds ?? 0),
    baths: Number(r.baths ?? 0),
    area: Number(r.area ?? 0),
    carpet_area: null,
    super_built_up_area: null,
    balconies: 0,
    facing: "",
    transaction_type: typeof r.transaction_type === "string" ? r.transaction_type : "",
    possession_status: "",
    road_width_ft: null,
    postal_code: "",
    locality: String(r.locality || ""),
    city: String(r.city || ""),
    description: String(r.description || "")
      .replace(/\[Sample Demo Listing[^\]]*\]/gi, "")
      .trim(),
    amenities: typeof r.amenities === "string" ? r.amenities : JSON.stringify(r.amenities || []),
    images: typeof r.images === "string" ? r.images : JSON.stringify(r.images || []),
    floor_number: typeof r.floor_number === "number" ? r.floor_number : 0,
    total_floors: typeof r.total_floors === "number" ? r.total_floors : null,
    car_parking: typeof r.car_parking === "number" ? r.car_parking : 0,
    two_wheeler_parking: typeof r.two_wheeler_parking === "number" ? r.two_wheeler_parking : 0,
    furnishing: typeof r.furnishing === "string" ? r.furnishing : "",
    age_years: typeof r.age_years === "number" ? r.age_years : null,
    nearby_places: [],
    map_lat: roundCoord(typeof r.lat === "number" ? r.lat : null, 3),
    map_lng: roundCoord(typeof r.lng === "number" ? r.lng : null, 3),
    agency_name: options.agencyName,
    agency_phone: options.agencyPhone || "",
    agency_whatsapp: options.agencyWhatsapp || "",
  };
}

/**
 * Lists active agency team member names and public roles for the agency About / Team section.
 * Never exposes staff email addresses, auth metadata, or inactive accounts.
 */
export async function getPublicAgencyTeam(agencyId: string): Promise<PublicAgencyTeamMember[]> {
  if (!hasAdminEnv()) return [];
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("id,name,role,is_active")
    .eq("agency_id", agencyId)
    .eq("is_active", true)
    .in("role", ["agency_admin", "agent"])
    .order("role")
    .order("name")
    .limit(12);

  if (!data) return [];
  return data.map((member) => ({
    id: String(member.id),
    name: String(member.name || "Advisor"),
    roleLabel: member.role === "agency_admin" ? "Principal Advisor & Admin" : "Property Advisor",
  }));
}

/**
 * Summarizes public service specialties offered alongside the agency without exposing vendor contacts.
 */
export async function getPublicAgencyServices(agencyId: string): Promise<PublicAgencyServiceCategory[]> {
  if (!hasAdminEnv()) return [];
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("service_providers")
    .select("category,service_area,is_active")
    .eq("agency_id", agencyId)
    .eq("is_active", true)
    .limit(40);

  if (!data?.length) return [];
  const map = new Map<string, { count: number; areas: Set<string> }>();
  for (const item of data) {
    const trade = String(item.category || "").trim();
    if (!trade) continue;
    const entry = map.get(trade) ?? { count: 0, areas: new Set<string>() };
    entry.count += 1;
    if (typeof item.service_area === "string" && item.service_area.trim()) {
      entry.areas.add(item.service_area.trim());
    }
    map.set(trade, entry);
  }

  return Array.from(map.entries())
    .map(([trade, meta]) => ({
      trade,
      count: meta.count,
      areas: Array.from(meta.areas).slice(0, 3),
    }))
    .slice(0, 8);
}
