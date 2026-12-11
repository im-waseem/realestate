import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

vi.mock("@/lib/demo/config", () => ({
  DEMO_MODE: false,
  DEMO_SESSION_COOKIE: "waseem_demo_session",
}));

import {
  absoluteUrl,
  agencyCanonicalPath,
  canonicalPath,
  hasActiveListingFilters,
  propertyCanonicalPath,
} from "@/lib/seo/canonical";
import { SEO_CONFIG } from "@/lib/seo/config";
import { FEATURE_PAGES } from "@/lib/seo/features";
import { KARNATAKA_LOCALITIES } from "@/lib/seo/localities";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { isAllowedSitemapUrl, normalizeSitemapEntries } from "@/lib/seo/sitemap-utils";
import {
  buildAgencySchema,
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildOrganizationSchema,
  buildPropertySchema,
  buildWebSiteSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";

describe("SEO canonical & URL utilities", () => {
  it("normalizes relative paths and builds absolute canonical URLs", () => {
    expect(canonicalPath("/properties/")).toBe("/properties");
    expect(canonicalPath("/guide#top")).toBe("/guide");
    expect(canonicalPath("/")).toBe("/");
    expect(absoluteUrl("/")).toBe(SEO_CONFIG.baseUrl);
    expect(absoluteUrl("/properties/buy")).toBe(`${SEO_CONFIG.baseUrl}/properties/buy`);
  });

  it("computes consistent agency and property canonical paths", () => {
    const agency = { id: "ag-uuid", name: "Bengaluru Homes Agency", public_catalog_slug: "bengaluru-homes" };
    expect(agencyCanonicalPath(agency)).toBe("/bengaluru-homes");
    expect(propertyCanonicalPath(agency, "prop-123")).toBe("/bengaluru-homes/property/prop-123");
  });

  it("flags parameterized filter, sort, and pagination queries as non-canonical", () => {
    expect(hasActiveListingFilters({})).toBe(false);
    expect(hasActiveListingFilters({ page: "1", beds: "0", sort: "newest" })).toBe(false);
    expect(hasActiveListingFilters({ q: "whitefield" })).toBe(true);
    expect(hasActiveListingFilters({ page: "2" })).toBe(true);
    expect(hasActiveListingFilters({ sort: "price-low" })).toBe(true);
  });
});

describe("Metadata builder", () => {
  it("generates complete metadata with canonical, Open Graph, and Twitter tags", () => {
    const meta = buildPageMetadata({
      title: "Properties in Bengaluru",
      description: "Explore properties in Bengaluru on NammaBhoomi.",
      path: "/properties/bengaluru",
    });

    expect(meta.title).toBe("Properties in Bengaluru");
    expect(meta.description).toBe("Explore properties in Bengaluru on NammaBhoomi.");
    expect(meta.alternates?.canonical).toBe(`${SEO_CONFIG.baseUrl}/properties/bengaluru`);
    expect(meta.openGraph?.url).toBe(`${SEO_CONFIG.baseUrl}/properties/bengaluru`);
    expect(meta.openGraph?.title).toBe("Properties in Bengaluru | NammaBhoomi");
    expect(meta.twitter?.title).toBe("Properties in Bengaluru | NammaBhoomi");
    expect(meta.robots).toEqual({ index: true, follow: true });
  });

  it("ensures unique titles across feature pages and Karnataka localities", () => {
    const titles = [
      ...FEATURE_PAGES.map((f) => f.metaTitle),
      ...KARNATAKA_LOCALITIES.map((l) => l.title),
    ];
    expect(new Set(titles).size).toBe(titles.length);
  });
});

describe("Structured data (JSON-LD)", () => {
  it("escapes HTML `<` safely and produces valid JSON-LD without fabricated ratings or fake social links", () => {
    const graph = wrapJsonLdGraph([
      buildOrganizationSchema(),
      buildWebSiteSchema(),
      buildBreadcrumbSchema([
        { name: "Home", path: "/" },
        { name: "Properties", path: "/properties" },
      ]),
      buildAgencySchema({
        id: "ag-1",
        name: "Kaveri Realty <script>alert(1)</script>",
        public_catalog_slug: "kaveri-realty",
        city: "Bengaluru",
        state: "Karnataka",
      }),
      buildPropertySchema({
        property: {
          id: "prop-1",
          title: "2 BHK Apartment in Whitefield",
          type: "Apartment",
          intent: "sale",
          price: 8500000,
          beds: 2,
          baths: 2,
          area: 1180,
          locality: "Whitefield",
          city: "Bengaluru",
          map_lat: 12.97,
          map_lng: 77.75,
        },
        agency: { id: "ag-1", name: "Kaveri Realty", public_catalog_slug: "kaveri-realty" },
        images: ["/media/00000000-0000-0000-0000-000000000001.jpg"],
      }),
      buildArticleSchema({
        title: "Understanding Khata in Karnataka",
        description: "Plain-language guide to Khata extracts.",
        path: "/guide/khata",
        dateModified: "2026-11-29",
      }),
      buildFaqSchema([{ question: "What is NammaBhoomi?", answer: "A real estate platform." }]),
    ]);

    const serialized = serializeJsonLd(graph);
    expect(serialized).not.toContain("<script>");
    expect(serialized).toContain("\\u003cscript>");
    expect(serialized).not.toContain("AggregateRating");

    const parsed = JSON.parse(serialized) as { "@context": string; "@graph": Record<string, unknown>[] };
    expect(parsed["@context"]).toBe("https://schema.org");
    expect(parsed["@graph"]).toHaveLength(7);
  });
});

describe("Sitemap filtering & image SEO checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects private routes and deduplicates sitemap entries", () => {
    expect(isAllowedSitemapUrl(`${SEO_CONFIG.baseUrl}/dashboard`)).toBe(false);
    expect(isAllowedSitemapUrl(`${SEO_CONFIG.baseUrl}/login`)).toBe(false);
    expect(isAllowedSitemapUrl(`${SEO_CONFIG.baseUrl}/api/uploads`)).toBe(false);
    expect(isAllowedSitemapUrl(`${SEO_CONFIG.baseUrl}/properties`)).toBe(true);

    const deduped = normalizeSitemapEntries([
      { url: `${SEO_CONFIG.baseUrl}/properties`, priority: 0.5 },
      { url: `${SEO_CONFIG.baseUrl}/properties`, priority: 0.9 },
      { url: `${SEO_CONFIG.baseUrl}/dashboard/admin`, priority: 1 },
    ]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.priority).toBe(0.9);
  });

  it("ensures meaningful property images use descriptive alt text and decorative marks use empty alt", () => {
    const propertyCardSrc = readFileSync(join(process.cwd(), "components/property-card.tsx"), "utf8");
    expect(propertyCardSrc).toContain("property.type");
    expect(propertyCardSrc).toContain("property.locality");

    const gallerySrc = readFileSync(join(process.cwd(), "components/agency-property-gallery.tsx"), "utf8");
    expect(gallerySrc).toContain("photo ${index + 1}");
    expect(gallerySrc).toContain("locality");

    const brandMarkSrc = readFileSync(join(process.cwd(), "components/brand-mark.tsx"), "utf8");
    expect(brandMarkSrc).toContain('alt=""');
  });
});
