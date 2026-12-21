import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildDefaultWebsiteConfig,
  getWebsiteTemplate,
  normalizeWebsiteConfig,
  WEBSITE_TEMPLATES,
} from "@/lib/agency-website/templates";
import {
  contrastTextForHex,
  formatIntentBadge,
  formatPublicPrice,
  formatWhatsAppHref,
  parseServiceAreas,
} from "@/components/agency-website/helpers";

describe("Agency Website Templates & Configuration", () => {
  it("provides 8 distinct real estate website templates", () => {
    expect(WEBSITE_TEMPLATES).toHaveLength(8);
    const ids = new Set(WEBSITE_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(8);
    expect([...ids]).toEqual([
      "estate-luxe",
      "modern-living",
      "urban-realty",
      "minimal-homes",
      "signature-estates",
      "green-habitat",
      "property-finder",
      "professional-agency",
    ]);
  });

  it("resolves templates safely with fallback for unknown IDs", () => {
    expect(getWebsiteTemplate("urban-realty").name).toBe("Urban Realty");
    expect(getWebsiteTemplate("non-existent").id).toBe("modern-living");
  });

  it("builds dynamic agency defaults without hardcoding demo tenants", () => {
    const cfg = buildDefaultWebsiteConfig({
      templateId: "modern-living",
      agencyName: "Kaveri Homes",
      city: "Mysuru",
      state: "Karnataka",
      description: "Residential experts in Mysuru.",
    });
    expect(cfg.templateId).toBe("modern-living");
    expect(cfg.published).toBe(true);
    expect(cfg.heroDescription).toBe("Residential experts in Mysuru.");
    expect(cfg.heroHeadline).not.toContain("UrbanNest");
    expect(cfg.sections.hero).toBe(true);
    expect(cfg.sections.contact).toBe(true);
  });

  it("sanitizes invalid colors, typography, and trims long featured lists", () => {
    const cfg = normalizeWebsiteConfig(
      {
        templateId: "green-habitat",
        primaryColor: "not-a-hex",
        accentColor: "#B7F000",
        typography: "unknown-font",
        featuredPropertyIds: Array.from({ length: 20 }, (_, i) => `prop-${i}`),
        published: false,
      },
      { name: "Deccan Spaces", city: "Bengaluru" },
    );
    expect(cfg.templateId).toBe("green-habitat");
    expect(cfg.published).toBe(false);
    expect(cfg.primaryColor).toBe(getWebsiteTemplate("green-habitat").defaultPrimaryColor);
    expect(cfg.accentColor).toBe("#B7F000");
    expect(cfg.typography).toBe(getWebsiteTemplate("green-habitat").defaultTypography);
    expect(cfg.featuredPropertyIds).toHaveLength(12);
  });
});

describe("Agency Website UI Formatting Helpers", () => {
  it("formats Indian real estate prices cleanly for sale and rental intents", () => {
    expect(formatPublicPrice(14500000, "sale")).toBe("₹1.45 Cr");
    expect(formatPublicPrice(8500000, "sale")).toBe("₹85 L");
    expect(formatPublicPrice(48000, "rent")).toBe("₹48,000/mo");
    expect(formatPublicPrice(0, "sale")).toBe("Price on request");
  });

  it("computes high-contrast button text for bright and dark accents", () => {
    expect(contrastTextForHex("#B7F000")).toBe("#0d1310");
    expect(contrastTextForHex("#0B2017")).toBe("#ffffff");
  });

  it("formats WhatsApp URLs and parses service areas safely", () => {
    const wa = formatWhatsAppHref("9876543210", "Hi there");
    expect(wa).toBe("https://wa.me/919876543210?text=Hi%20there");
    expect(formatIntentBadge("rent")).toBe("For Rent");
    expect(parseServiceAreas("Whitefield, Indiranagar; HSR Layout")).toEqual([
      "Whitefield",
      "Indiranagar",
      "HSR Layout",
    ]);
  });
});

describe("Public Agency Data Privacy & Tenant Isolation", () => {
  it("excludes private owner contact fields and exact street address from public property queries", () => {
    const dataSource = readFileSync(join(process.cwd(), "lib/agency-website/data.ts"), "utf8");
    expect(dataSource).toContain('.eq("agency_id", options.agencyId)');
    expect(dataSource).toContain('.eq("status", "published")');
    expect(dataSource).toContain('.eq("publicly_visible", true)');
    const selectLine = dataSource.match(/const PUBLIC_AGENCY_PROPERTY_SELECT =\s*"([^"]+)"/)?.[1] || "";
    expect(selectLine).not.toContain("owner_name");
    expect(selectLine).not.toContain("owner_phone");
    expect(selectLine).not.toContain("owner_email");
    expect(selectLine).not.toContain("address");
  });

  it("enforces approved/active agency checks and excludes missing legacy DB columns", () => {
    const publicAgencySource = readFileSync(join(process.cwd(), "lib/public-agency.ts"), "utf8");
    expect(publicAgencySource).toContain('.in("status", ["approved", "active"])');
    expect(publicAgencySource).toContain("is_active === false");
    expect(publicAgencySource).not.toContain("FROM agencies");
    const colLine = publicAgencySource.match(/const PUBLIC_AGENCY_COLUMNS =\s*"([^"]+)"/)?.[1] || "";
    expect(colLine).not.toContain("card_title");
    expect(colLine).not.toContain("card_color");
  });

  it("scopes website configuration writes strictly to user.agency_id and agency_admin role", () => {
    const routeSource = readFileSync(
      join(process.cwd(), "app/api/marketing/website/route.ts"),
      "utf8",
    );
    const storageSource = readFileSync(
      join(process.cwd(), "lib/agency-website/storage.ts"),
      "utf8",
    );
    expect(routeSource).toContain('user.role !== "agency_admin"');
    expect(routeSource).toContain("agencyId: user.agency_id");
    expect(storageSource).toContain('.eq("agency_id", options.agencyId)');
    expect(storageSource).toContain("is_active: false");
  });
});
