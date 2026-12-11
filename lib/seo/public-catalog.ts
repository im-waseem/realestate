import "server-only";
import { agencySlug } from "@/lib/agency-slug";
import { DEMO_MODE } from "@/lib/demo/config";
import { createDemoSeed } from "@/lib/demo/seed";
import { propertyImages } from "@/lib/property-images";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PublicProperty } from "@/lib/supabase/database.types";

export type PublicCatalogProperty = PublicProperty & {
  agency_id: string;
  agency_slug: string;
  property_category?: string;
  created_at?: string;
};

export type PublicCatalogFilter = {
  searchText?: string;
  intent?: string;
  propertyType?: string;
  cityTerms?: readonly string[];
  minPrice?: number;
  maxPrice?: number;
  minBeds?: number;
  sort?: "newest" | "price-low" | "price-high";
  page?: number;
  limit?: number;
};

export type PublicCatalogResult = {
  items: PublicCatalogProperty[];
  total: number;
};

export type PublicAgencySummary = {
  id: string;
  name: string;
  slug: string;
  city: string;
  state: string;
  description: string;
  logo_url: string;
  rera_verified: boolean;
  updated_at?: string;
  listingCount: number;
};

const PUBLIC_PROPERTY_SELECT =
  "id,agency_id,title,intent,property_category,type,price,beds,baths,area,locality,city,description,amenities,images,floor_number,total_floors,car_parking,two_wheeler_parking,furnishing,age_years,lat,lng,created_at";

const PUBLIC_AGENCY_SELECT =
  "id,name,public_catalog_slug,status,is_active,city,state,description,logo_url,rera_verified,approved_at,created_at";

function roundCoord(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function demoCatalogProperties(): PublicCatalogProperty[] {
  const demo = createDemoSeed();
  const slug = agencySlug(demo.agency.name);
  return demo.properties.map((item) => ({
    id: item.id,
    agency_id: demo.agency.id,
    agency_name: demo.agency.name,
    agency_slug: slug,
    title: item.title,
    description: item.description,
    price: item.price,
    type: item.type,
    intent: item.intent.toLowerCase(),
    beds: item.beds,
    baths: item.baths,
    area: item.sqft,
    locality: item.locality,
    city: item.city,
    amenities: "Lift, security, power backup",
    images: JSON.stringify([item.image]),
    furnishing: "semi_furnished",
    floor_number: 0,
    total_floors: null,
    car_parking: 1,
    two_wheeler_parking: 1,
    age_years: null,
    map_lat: 12.97,
    map_lng: 77.59,
    total_count: demo.properties.length,
    created_at: new Date().toISOString(),
  }));
}

function hasSupabaseAdminEnv(): boolean {
  return Boolean(
    !DEMO_MODE &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY,
  );
}

/**
 * Query strictly public-safe, customer-visible properties belonging to
 * approved and active agencies. Never exposes owner contacts, private street
 * addresses, or unpublished listings.
 */
export async function searchPublicProperties(filter: PublicCatalogFilter = {}): Promise<PublicCatalogResult> {
  const page = Math.max(1, Math.min(1000, Math.floor(filter.page ?? 1)));
  const limit = Math.max(1, Math.min(48, Math.floor(filter.limit ?? 12)));
  const searchText = (filter.searchText || "").trim().toLowerCase();
  const intent = filter.intent === "sale" || filter.intent === "rent" || filter.intent === "lease" ? filter.intent : "";
  const propertyType = (filter.propertyType || "").trim();
  const cityTerms = (filter.cityTerms || []).map((term) => term.toLowerCase()).filter(Boolean);
  const minPrice = Math.max(0, Number.isFinite(filter.minPrice) ? Number(filter.minPrice) : 0);
  const maxPrice = Math.max(minPrice, Number.isFinite(filter.maxPrice) ? Number(filter.maxPrice) : 1_000_000_000_000);
  const minBeds = Math.max(0, Math.min(50, Math.floor(filter.minBeds ?? 0)));
  const sort = filter.sort || "newest";

  const applyClientFilterAndSort = (rows: PublicCatalogProperty[]): PublicCatalogResult => {
    const matched = rows.filter((item) => {
      if (intent && item.intent.toLowerCase() !== intent) return false;
      if (propertyType && item.type.toLowerCase() !== propertyType.toLowerCase()) return false;
      if (item.price < minPrice || item.price > maxPrice) return false;
      if (item.beds < minBeds) return false;
      if (cityTerms.length > 0) {
        const place = `${item.city} ${item.locality}`.toLowerCase();
        if (!cityTerms.some((term) => place.includes(term))) return false;
      }
      if (searchText) {
        const hay = `${item.title} ${item.locality} ${item.city} ${item.type} ${item.description}`.toLowerCase();
        if (!hay.includes(searchText)) return false;
      }
      return true;
    });

    const sorted = [...matched].sort((a, b) => {
      if (sort === "price-low") return a.price - b.price;
      if (sort === "price-high") return b.price - a.price;
      return (b.created_at || "").localeCompare(a.created_at || "");
    });

    const offset = (page - 1) * limit;
    const sliced = sorted.slice(offset, offset + limit).map((item) => ({
      ...item,
      total_count: sorted.length,
    }));
    return { items: sliced, total: sorted.length };
  };

  if (DEMO_MODE) {
    return applyClientFilterAndSort(demoCatalogProperties());
  }

  if (!hasSupabaseAdminEnv()) {
    return { items: [], total: 0 };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: agenciesData, error: agenciesError } = await admin
      .from("agencies")
      .select("id,name,public_catalog_slug,status,is_active")
      .in("status", ["approved", "active"])
      .limit(1000);

    if (agenciesError || !agenciesData?.length) {
      return { items: [], total: 0 };
    }

    const activeAgencies = agenciesData.filter((agency) => agency.is_active !== false);
    if (!activeAgencies.length) return { items: [], total: 0 };

    const agencyMap = new Map(
      activeAgencies.map((agency) => [
        agency.id,
        {
          name: agency.name,
          slug: (agency.public_catalog_slug || "").trim() || agencySlug(agency.name),
        },
      ]),
    );

    let queryBuilder = admin
      .from("properties")
      .select(PUBLIC_PROPERTY_SELECT)
      .in("agency_id", [...agencyMap.keys()])
      .eq("status", "published")
      .eq("publicly_visible", true)
      .in("intent", intent ? [intent] : ["sale", "rent", "lease"])
      .gte("price", minPrice)
      .lte("price", maxPrice)
      .gte("beds", minBeds)
      .limit(500);

    if (propertyType) {
      queryBuilder = queryBuilder.eq("type", propertyType);
    }

    const { data: propsData, error: propsError } = await queryBuilder;
    if (propsError || !propsData) {
      return { items: [], total: 0 };
    }

    const mapped: PublicCatalogProperty[] = propsData
      .filter((row) => agencyMap.has(row.agency_id))
      .map((row) => {
        const agency = agencyMap.get(row.agency_id)!;
        return {
          id: row.id,
          agency_id: row.agency_id,
          agency_name: agency.name,
          agency_slug: agency.slug,
          title: row.title,
          intent: row.intent,
          property_category: row.property_category,
          type: row.type,
          price: row.price,
          beds: row.beds,
          baths: row.baths,
          area: row.area,
          locality: row.locality,
          city: row.city,
          description: row.description,
          amenities: row.amenities,
          images: row.images,
          floor_number: row.floor_number,
          total_floors: row.total_floors,
          car_parking: row.car_parking,
          two_wheeler_parking: row.two_wheeler_parking,
          furnishing: row.furnishing,
          age_years: row.age_years,
          map_lat: roundCoord(row.lat),
          map_lng: roundCoord(row.lng),
          total_count: 0,
          created_at: row.created_at,
        };
      });

    return applyClientFilterAndSort(mapped);
  } catch {
    return { items: [], total: 0 };
  }
}

/**
 * Look up a single public property + its approved, active agency by property ID.
 * Returns null for private, draft, sold, rented, or suspended-agency listings.
 */
export async function getPublicPropertyRouteInfo(propertyId: string): Promise<{
  id: string;
  agency_id: string;
  agency_name: string;
  agency_slug: string;
} | null> {
  if (DEMO_MODE) {
    const demo = createDemoSeed();
    const found = demo.properties.find((item) => item.id === propertyId);
    if (!found) return null;
    return {
      id: found.id,
      agency_id: demo.agency.id,
      agency_name: demo.agency.name,
      agency_slug: agencySlug(demo.agency.name),
    };
  }
  if (!hasSupabaseAdminEnv()) return null;
  try {
    const admin = createSupabaseAdminClient();
    const { data: property, error } = await admin
      .from("properties")
      .select("id,agency_id,status,publicly_visible,intent")
      .eq("id", propertyId)
      .eq("status", "published")
      .eq("publicly_visible", true)
      .in("intent", ["sale", "rent", "lease"])
      .maybeSingle();

    if (error || !property) return null;

    const { data: agency } = await admin
      .from("agencies")
      .select("id,name,public_catalog_slug,status,is_active")
      .eq("id", property.agency_id)
      .in("status", ["approved", "active"])
      .maybeSingle();

    if (!agency || agency.is_active === false) return null;
    return {
      id: property.id,
      agency_id: agency.id,
      agency_name: agency.name,
      agency_slug: (agency.public_catalog_slug || "").trim() || agencySlug(agency.name),
    };
  } catch {
    return null;
  }
}

/**
 * Fetch approved, active agencies for locality pages and directory links.
 */
export async function getPublicAgenciesForLocality(cityTerms: readonly string[]): Promise<PublicAgencySummary[]> {
  if (DEMO_MODE) {
    const demo = createDemoSeed();
    const matches = cityTerms.some((term) => demo.agency.address.toLowerCase().includes(term.toLowerCase()));
    if (!matches) return [];
    return [
      {
        id: demo.agency.id,
        name: demo.agency.name,
        slug: agencySlug(demo.agency.name),
        city: "Bengaluru",
        state: "Karnataka",
        description: "",
        logo_url: "",
        rera_verified: false,
        listingCount: demo.properties.length,
      },
    ];
  }
  if (!hasSupabaseAdminEnv()) return [];
  try {
    const admin = createSupabaseAdminClient();
    const { data: agencies } = await admin
      .from("agencies")
      .select(PUBLIC_AGENCY_SELECT)
      .in("status", ["approved", "active"])
      .limit(500);

    if (!agencies?.length) return [];

    const active = agencies.filter((agency) => agency.is_active !== false);
    const { data: countsData } = await admin
      .from("properties")
      .select("agency_id")
      .eq("status", "published")
      .eq("publicly_visible", true)
      .in("intent", ["sale", "rent", "lease"])
      .limit(5000);

    const counts = new Map<string, number>();
    for (const row of countsData || []) {
      counts.set(row.agency_id, (counts.get(row.agency_id) || 0) + 1);
    }

    const terms = cityTerms.map((term) => term.toLowerCase());
    return active
      .filter((agency) => {
        const hay = `${agency.city || ""} ${agency.state || ""}`.toLowerCase();
        return terms.some((term) => hay.includes(term));
      })
      .map((agency) => ({
        id: agency.id,
        name: agency.name,
        slug: (agency.public_catalog_slug || "").trim() || agencySlug(agency.name),
        city: agency.city || "",
        state: agency.state || "",
        description: agency.description || "",
        logo_url: agency.logo_url || "",
        rera_verified: Boolean(agency.rera_verified),
        updated_at: agency.approved_at || agency.created_at,
        listingCount: counts.get(agency.id) || 0,
      }))
      .filter((agency) => agency.listingCount > 0 || Boolean(agency.description.trim()));
  } catch {
    return [];
  }
}

/**
 * Fetch lightweight sitemap records for approved active agencies and eligible
 * public properties. Avoids loading large descriptions or private fields.
 */
export async function getPublicSitemapRecords(): Promise<{
  agencies: { id: string; slug: string; lastModified: Date }[];
  properties: { id: string; agencySlug: string; lastModified: Date; images: string[] }[];
}> {
  if (!hasSupabaseAdminEnv()) {
    return { agencies: [], properties: [] };
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: agenciesData, error: agencyError } = await admin
      .from("agencies")
      .select("id,name,public_catalog_slug,status,is_active,description,approved_at,created_at")
      .in("status", ["approved", "active"])
      .limit(5000);

    if (agencyError || !agenciesData?.length) {
      return { agencies: [], properties: [] };
    }

    const activeAgencies = agenciesData.filter((agency) => agency.is_active !== false);
    const agencyById = new Map(
      activeAgencies.map((agency) => [
        agency.id,
        {
          id: agency.id,
          slug: (agency.public_catalog_slug || "").trim() || agencySlug(agency.name),
          hasDescription: Boolean((agency.description || "").trim()),
          lastModified: new Date(agency.approved_at || agency.created_at || Date.now()),
        },
      ]),
    );

    const { data: propertiesData, error: propError } = await admin
      .from("properties")
      .select("id,agency_id,title,locality,city,images,created_at,publicly_visible_at")
      .in("agency_id", [...agencyById.keys()])
      .eq("status", "published")
      .eq("publicly_visible", true)
      .in("intent", ["sale", "rent", "lease"])
      .order("created_at", { ascending: false })
      .limit(10000);

    const eligibleProperties: { id: string; agencySlug: string; lastModified: Date; images: string[] }[] = [];
    const agenciesWithListings = new Set<string>();

    if (!propError && propertiesData) {
      for (const prop of propertiesData) {
        const agency = agencyById.get(prop.agency_id);
        if (!agency) continue;
        // Require minimal valid public content before indexing
        if (!prop.title?.trim() || !prop.city?.trim()) continue;
        agenciesWithListings.add(agency.id);
        eligibleProperties.push({
          id: prop.id,
          agencySlug: agency.slug,
          lastModified: new Date(prop.publicly_visible_at || prop.created_at || Date.now()),
          images: propertyImages(prop.images).slice(0, 3),
        });
      }
    }

    // Prevent thin/empty agency pages from entering the sitemap
    const indexableAgencies = activeAgencies
      .filter((agency) => agenciesWithListings.has(agency.id) || Boolean((agency.description || "").trim()))
      .map((agency) => {
        const info = agencyById.get(agency.id)!;
        return {
          id: info.id,
          slug: info.slug,
          lastModified: info.lastModified,
        };
      });

    return {
      agencies: indexableAgencies,
      properties: eligibleProperties,
    };
  } catch {
    return { agencies: [], properties: [] };
  }
}
