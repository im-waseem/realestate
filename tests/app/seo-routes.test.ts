import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/demo/config", () => ({
  DEMO_MODE: false,
  DEMO_SESSION_COOKIE: "waseem_demo_session",
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(),
}));

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { getPublicSitemapRecords, searchPublicProperties } from "@/lib/seo/public-catalog";

const mockCreateAdmin = vi.mocked(createSupabaseAdminClient);

function makeSupabaseMock(agencies: Record<string, unknown>[], properties: Record<string, unknown>[]) {
  return {
    from: vi.fn((table: string) => {
      const state = {
        filters: [] as ((row: Record<string, unknown>) => boolean)[],
        selected: "",
      };
      const chain = {
        select: vi.fn((cols: string) => {
          state.selected = cols;
          return chain;
        }),
        in: vi.fn((col: string, vals: unknown[]) => {
          state.filters.push((row) => vals.includes(row[col]));
          return chain;
        }),
        eq: vi.fn((col: string, val: unknown) => {
          state.filters.push((row) => row[col] === val);
          return chain;
        }),
        gte: vi.fn((col: string, val: number) => {
          state.filters.push((row) => Number(row[col] ?? 0) >= val);
          return chain;
        }),
        lte: vi.fn((col: string, val: number) => {
          state.filters.push((row) => Number(row[col] ?? 0) <= val);
          return chain;
        }),
        order: vi.fn(() => chain),
        limit: vi.fn(async () => {
          const source = table === "agencies" ? agencies : properties;
          const rows = source.filter((row) => state.filters.every((fn) => fn(row)));
          return { data: rows, error: null };
        }),
      };
      return chain;
    }),
  };
}

describe("Robots, Sitemap & Public Catalog Security", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
    delete process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;
  });

  it("robots.ts allows public discovery, features, guides, media and blocks private/auth routes", () => {
    const config = robots();
    const rule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(rule.allow).toContain("/properties");
    expect(rule.allow).toContain("/features/");
    expect(rule.allow).toContain("/guide/");
    expect(rule.allow).toContain("/media/");
    expect(rule.disallow).toContain("/dashboard");
    expect(rule.disallow).toContain("/login");
    expect(rule.disallow).toContain("/api/");
    expect(config.sitemap).toBe("https://nammabhoomi.in/sitemap.xml");
  });

  it("public catalog never returns private owner details, unpublished properties, or inactive agencies", async () => {
    const agencies = [
      { id: "ag-active", name: "Kaveri Homes", public_catalog_slug: "kaveri-homes", status: "approved", is_active: true, description: "Bengaluru agency" },
      { id: "ag-disabled", name: "Hidden Realty", public_catalog_slug: "hidden-realty", status: "approved", is_active: false, description: "Disabled" },
      { id: "ag-pending", name: "Pending Realty", public_catalog_slug: "pending-realty", status: "pending", is_active: true, description: "Pending" },
    ];
    const properties = [
      {
        id: "prop-public",
        agency_id: "ag-active",
        title: "2 BHK Flat in Whitefield",
        intent: "sale",
        property_category: "residential",
        type: "Apartment",
        price: 7800000,
        beds: 2,
        baths: 2,
        area: 1120,
        locality: "Whitefield",
        city: "Bengaluru",
        description: "Bright corner flat",
        amenities: "Lift",
        images: '["/media/00000000-0000-0000-0000-000000000001.jpg"]',
        floor_number: 3,
        total_floors: 8,
        car_parking: 1,
        two_wheeler_parking: 1,
        furnishing: "semi_furnished",
        age_years: 2,
        lat: 12.971612,
        lng: 77.750123,
        status: "published",
        publicly_visible: true,
        owner_name: "Secret Owner",
        owner_phone: "+91 9999999999",
        owner_email: "secret@example.com",
        address: "Secret Door #42",
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        id: "prop-draft",
        agency_id: "ag-active",
        title: "Draft Listing",
        intent: "sale",
        type: "Plot",
        price: 3000000,
        beds: 0,
        baths: 0,
        area: 1200,
        locality: "Kolar",
        city: "Kolar",
        description: "",
        amenities: "",
        images: "[]",
        status: "draft",
        publicly_visible: false,
        lat: 13.13,
        lng: 78.13,
        created_at: "2026-12-02T10:00:00Z",
      },
      {
        id: "prop-disabled-agency",
        agency_id: "ag-disabled",
        title: "Disabled Agency Listing",
        intent: "sale",
        type: "Villa",
        price: 9000000,
        beds: 3,
        baths: 3,
        area: 2200,
        locality: "Indiranagar",
        city: "Bengaluru",
        description: "",
        amenities: "",
        images: "[]",
        status: "published",
        publicly_visible: true,
        lat: 12.97,
        lng: 77.64,
        created_at: "2026-12-02T10:00:00Z",
      },
    ];

    mockCreateAdmin.mockReturnValue(makeSupabaseMock(agencies, properties) as never);

    const result = await searchPublicProperties();
    expect(result.total).toBe(1);
    expect(result.items[0]?.id).toBe("prop-public");
    expect(result.items[0]?.map_lat).toBe(12.97);
    expect(result.items[0]?.map_lng).toBe(77.75);
    expect("owner_phone" in result.items[0]!).toBe(false);
    expect("owner_email" in result.items[0]!).toBe(false);
    expect("address" in result.items[0]!).toBe(false);

    const sitemapData = await getPublicSitemapRecords();
    expect(sitemapData.agencies.map((a) => a.slug)).toEqual(["kaveri-homes"]);
    expect(sitemapData.properties.map((p) => p.id)).toEqual(["prop-public"]);
  });

  it("sitemap.ts generates valid absolute canonical URLs without duplicates or private paths", async () => {
    mockCreateAdmin.mockReturnValue(
      makeSupabaseMock(
        [
          {
            id: "ag-1",
            name: "Kaveri Homes",
            public_catalog_slug: "kaveri-homes",
            status: "approved",
            is_active: true,
            description: "Bengaluru brokerage",
            updated_at: "2026-12-05T00:00:00Z",
          },
          {
            id: "ag-thin",
            name: "Empty Agency",
            public_catalog_slug: "empty-agency",
            status: "approved",
            is_active: true,
            description: "",
            updated_at: "2026-12-05T00:00:00Z",
          },
        ],
        [
          {
            id: "p-1",
            agency_id: "ag-1",
            title: "Plot in Kolar",
            locality: "Narasapura",
            city: "Kolar",
            images: '["/media/00000000-0000-0000-0000-000000000001.jpg"]',
            status: "published",
            publicly_visible: true,
            intent: "sale",
            created_at: "2026-12-06T00:00:00Z",
          },
        ],
      ) as never,
    );

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) {
      expect(url.startsWith("https://nammabhoomi.in")).toBe(true);
      expect(url).not.toContain("/dashboard");
      expect(url).not.toContain("/login");
      expect(url).not.toContain("/agency/");
    }

    expect(urls).toContain("https://nammabhoomi.in");
    expect(urls).toContain("https://nammabhoomi.in/properties");
    expect(urls).toContain("https://nammabhoomi.in/properties/buy");
    expect(urls).toContain("https://nammabhoomi.in/properties/bengaluru");
    expect(urls).toContain("https://nammabhoomi.in/features/real-estate-crm");
    expect(urls).toContain("https://nammabhoomi.in/kaveri-homes");
    expect(urls).toContain("https://nammabhoomi.in/kaveri-homes/property/p-1");
    expect(urls).not.toContain("https://nammabhoomi.in/empty-agency");
  });
});
