import { describe, expect, it } from "vitest";
import {
  AI_POSTER_STYLES,
  autoSelectAiStyleForProperty,
  buildRealEstatePosterPrompt,
} from "@/lib/qr-poster/prompt-builder";
import {
  buildDestinationUrl,
  buildInitialPosterState,
  formatIndianPrice,
  POSTER_TEMPLATES,
} from "@/lib/qr-poster/templates";
import { getQrContrastRatio, hasRecommendedQrContrast } from "@/lib/qr-poster/validate";
import type { PosterAgencyContext, PosterPropertyItem } from "@/lib/qr-poster/types";

const SAMPLE_AGENCY: PosterAgencyContext = {
  id: "agency-1",
  name: "UrbanNest Realty",
  publicSlug: "urbannest-realty-demo",
  tagline: "Bengaluru Residential & Commercial Advisors",
  description: "Trusted real estate guidance.",
  logoUrl: "/images/urbannest-demo-logo.svg",
  phone: "+91 80 0000 0100",
  whatsapp: "+91 80 0000 0100",
  email: "admin@urbannest-demo.example",
  website: "https://urbannest-demo.example",
  address: "100 Feet Road, Indiranagar",
  city: "Bengaluru",
  state: "Karnataka",
  postalCode: "560038",
  workingHours: "Mon–Sat 9:30 AM – 7:00 PM",
  publishedPropertyCount: 16,
};

const SAMPLE_PROPERTIES: PosterPropertyItem[] = [
  {
    id: "prop-01",
    title: "Premium 3 BHK Apartment — Whitefield",
    locality: "Whitefield",
    city: "Bengaluru",
    price: 14500000,
    intent: "sale",
    type: "Apartment",
    beds: 3,
    baths: 3,
    area: 1650,
    imageUrl: "/images/interior.jpg",
  },
];

describe("Real Estate QR Poster templates & destination URLs", () => {
  it("provides 8 templates spanning 5 distinct editorial compositions", () => {
    expect(POSTER_TEMPLATES).toHaveLength(8);
    const compositions = new Set(POSTER_TEMPLATES.map((t) => t.composition));
    expect(compositions.size).toBe(5);
  });

  it("builds valid QR destination URLs for all destination modes", () => {
    const origin = "https://nammabhoomi.in";
    expect(
      buildDestinationUrl(
        { destinationType: "agency-catalogue", selectedPropertyId: "prop-01", customUrl: "", whatsapp: "" },
        SAMPLE_AGENCY,
        origin,
      ),
    ).toBe("https://nammabhoomi.in/urbannest-realty-demo");

    expect(
      buildDestinationUrl(
        { destinationType: "property-page", selectedPropertyId: "prop-01", customUrl: "", whatsapp: "" },
        SAMPLE_AGENCY,
        origin,
      ),
    ).toBe("https://nammabhoomi.in/urbannest-realty-demo/property/prop-01");

    expect(
      buildDestinationUrl(
        { destinationType: "contact-agency", selectedPropertyId: "prop-01", customUrl: "", whatsapp: "" },
        SAMPLE_AGENCY,
        origin,
      ),
    ).toBe("https://nammabhoomi.in/urbannest-realty-demo#enquire");

    const waUrl = buildDestinationUrl(
      { destinationType: "whatsapp-enquiry", selectedPropertyId: "prop-01", customUrl: "", whatsapp: "" },
      SAMPLE_AGENCY,
      origin,
    );
    expect(waUrl.startsWith("https://wa.me/918000000100?text=")).toBe(true);

    expect(
      buildDestinationUrl(
        { destinationType: "custom-url", selectedPropertyId: "", customUrl: "urbannest-demo.example/launch", whatsapp: "" },
        SAMPLE_AGENCY,
        origin,
      ),
    ).toBe("https://urbannest-demo.example/launch");
  });

  it("auto-populates agency defaults and hides missing fields cleanly", () => {
    const state = buildInitialPosterState(
      { ...SAMPLE_AGENCY, whatsapp: "", website: "" },
      SAMPLE_PROPERTIES,
      "luxury-gold",
    );
    expect(state.agencyName).toBe("UrbanNest Realty");
    expect(state.visibility.showLogo).toBe(true);
    expect(state.visibility.showWhatsApp).toBe(false);
    expect(state.visibility.showWebsite).toBe(false);
    expect(formatIndianPrice(14500000)).toBe("₹1.45 Cr");
  });

  it("validates high vs low QR contrast ratios", () => {
    expect(getQrContrastRatio("#0D2219", "#FFFFFF")).toBeGreaterThan(10);
    expect(hasRecommendedQrContrast("#0D2219", "#FFFFFF")).toBe(true);
    expect(hasRecommendedQrContrast("#E5E7EB", "#FFFFFF")).toBe(false);
  });

  it("builds property-specific Nano Banana prompts across 8 real estate styles", () => {
    expect(AI_POSTER_STYLES).toHaveLength(8);
    const baseState = buildInitialPosterState(SAMPLE_AGENCY, SAMPLE_PROPERTIES, "luxury-gold");
    const state = { ...baseState, destinationType: "property-page" as const };

    const plotProp: PosterPropertyItem = {
      id: "plot-01",
      title: "Corner Residential Plot — Yelahanka",
      locality: "Yelahanka",
      city: "Bengaluru",
      price: 11000000,
      intent: "sale",
      type: "Plot",
      category: "land",
      beds: 0,
      baths: 0,
      area: 2400,
      imageUrl: "/images/architecture.jpg",
    };

    const rentalProp: PosterPropertyItem = {
      id: "rent-01",
      title: "Furnished 2 BHK Family Apartment — HSR Layout",
      locality: "HSR Layout",
      city: "Bengaluru",
      price: 42000,
      intent: "rent",
      type: "Apartment",
      category: "residential",
      beds: 2,
      baths: 2,
      area: 1240,
      furnishing: "fully_furnished",
      imageUrl: "/images/interior.jpg",
    };

    expect(autoSelectAiStyleForProperty(plotProp)).toBe("plot-land");
    expect(autoSelectAiStyleForProperty(rentalProp)).toBe("rental-property");

    const builtPlot = buildRealEstatePosterPrompt({
      property: plotProp,
      agency: SAMPLE_AGENCY,
      state,
      destinationUrl: "https://nammabhoomi.in/urbannest-realty-demo/property/plot-01",
      styleId: "plot-land",
      dimensions: { width: 1080, height: 1350, label: "Instagram Portrait" },
      modifiers: ["better-lighting"],
      hasReferencePhoto: true,
    });

    expect(builtPlot.prompt).toContain("NO TEXT, NO LETTERS, NO NUMBERS, NO WORDS, NO LOGOS, NO QR CODES");
    expect(builtPlot.prompt).toContain("Generate only the photographic background artwork.");
    expect(builtPlot.prompt).toContain("aerial perspective");
    expect(builtPlot.prompt).toContain("Reference Photograph Guidance");
    expect(builtPlot.prompt).toContain("golden-hour directional sunlight");

    // Verify no text leakage, phone numbers, URLs, or hex codes into the AI image prompt
    expect(builtPlot.prompt).not.toContain("UrbanNest Realty");
    expect(builtPlot.prompt).not.toContain("Corner Residential Plot — Yelahanka");
    expect(builtPlot.prompt).not.toContain("+91");
    expect(builtPlot.prompt).not.toContain("nammabhoomi.in");
    expect(builtPlot.prompt).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });
});
