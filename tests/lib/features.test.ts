import { describe, expect, it } from "vitest";
import { hasAgencyFeature, normalizeAgencyFeatures } from "@/lib/features";

describe("agency feature flags", () => {
  it("defaults missing, malformed, and non-true values to disabled", () => {
    expect(normalizeAgencyFeatures(null)).toEqual({
      home_loans: false,
      loans: false,
      tools: false,
      real_estate_guide: false,
      whatsapp: false,
      ai_agents: false,
    });
    expect(normalizeAgencyFeatures({ home_loans: true, tools: "true", whatsapp: true })).toEqual({
      home_loans: true,
      loans: false,
      tools: false,
      real_estate_guide: false,
      whatsapp: true,
      ai_agents: false,
    });
  });

  it("allows platform admins regardless of the agency flags", () => {
    expect(hasAgencyFeature({
      role: "super_admin",
      features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: false, ai_agents: false },
    }, "tools")).toBe(true);
  });

  it("checks agency feature state for agency users", () => {
    expect(hasAgencyFeature({
      role: "agency_admin",
      features: { home_loans: true, loans: false, tools: false, real_estate_guide: false, whatsapp: false, ai_agents: false },
    }, "home_loans")).toBe(true);
    expect(hasAgencyFeature({
      role: "agent",
      features: { home_loans: true, loans: false, tools: false, real_estate_guide: false, whatsapp: false, ai_agents: false },
    }, "tools")).toBe(false);
    expect(hasAgencyFeature({
      role: "agency_admin",
      features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: true, ai_agents: true },
    }, "whatsapp")).toBe(true);
    expect(hasAgencyFeature({
      role: "agency_admin",
      features: { home_loans: false, loans: false, tools: false, real_estate_guide: false, whatsapp: false, ai_agents: true },
    }, "ai_agents")).toBe(true);
  });
});
