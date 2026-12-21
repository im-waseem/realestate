import type {
  AiPosterModifier,
  AiPosterStyleId,
  PosterAgencyContext,
  PosterDesignState,
  PosterPropertyItem,
  PosterTemplateId,
} from "./types";
import { formatIndianPrice } from "./templates";

export interface AiPosterStyleDefinition {
  id: AiPosterStyleId;
  label: string;
  shortLabel: string;
  pairedTemplateId: PosterTemplateId;
  architecturalMood: string;
  colorAtmosphere: string;
  reservedSpacePlan: string;
}

export const AI_POSTER_STYLES: AiPosterStyleDefinition[] = [
  {
    id: "ultra-luxury",
    label: "Ultra Luxury Real Estate",
    shortLabel: "Ultra Luxury",
    pairedTemplateId: "luxury-gold",
    architecturalMood:
      "Dramatic architectural twilight photography featuring travertine stone, warm indirect cove lighting, floor-to-ceiling glass, and refined indoor-outdoor depth.",
    colorAtmosphere: "Deep forest emerald greens, warm limestone ivory, and subtle brushed brass tones.",
    reservedSpacePlan:
      "Keep the architectural hero subject clearly visible through the upper-center and left-center while reserving a calm dark-toned upper strip and a smooth uncluttered lower-right foreground area.",
  },
  {
    id: "modern-bengaluru",
    label: "Modern Bengaluru Real Estate",
    shortLabel: "Modern Bengaluru",
    pairedTemplateId: "modern-minimal",
    architecturalMood:
      "Sunlit contemporary Indian residential architecture with airy terrace balconies, manicured tropical planter foliage, warm timber louvers, and clean glass geometry.",
    colorAtmosphere: "Crisp gallery daylight neutrals, sage-emerald botanical tones, and warm oak warmth.",
    reservedSpacePlan:
      "Concentrate crisp architectural detail in the upper half transitioning naturally into soft, bright uncluttered off-white neutral space in the lower half.",
  },
  {
    id: "premium-villa",
    label: "Premium Villa Advertisement",
    shortLabel: "Premium Villa",
    pairedTemplateId: "luxury-gold",
    architecturalMood:
      "Serene luxury villa exterior photography with landscaped courtyard gardens, warm architectural facade sconces, natural stone terrace decking, and calm dusk sky.",
    colorAtmosphere: "Rich botanical green foliage, warm sandstone earth, and soft golden evening glow.",
    reservedSpacePlan:
      "Place the villa architecture across the center horizon while maintaining a clean tranquil upper sky region and an uncluttered lower-right patio/shadow ground area.",
  },
  {
    id: "apartment-marketing",
    label: "Apartment Marketing",
    shortLabel: "Apartment",
    pairedTemplateId: "property-launch",
    architecturalMood:
      "High-end apartment living room photography with natural morning window light, open contemporary seating, soft neutral curtains, and subtle city garden backdrop.",
    colorAtmosphere: "Balanced slate blues, soft warm taupe stone, and natural sunlight warmth.",
    reservedSpacePlan:
      "Frame the bright residential interior in the upper visual band fading softly into an uncluttered, deeper matte neutral foreground lower band.",
  },
  {
    id: "plot-land",
    label: "Plot & Land Advertisement",
    shortLabel: "Plot & Land",
    pairedTemplateId: "agency-catalogue",
    architecturalMood:
      "Authentic architectural elevated view of green landscaped residential avenue trees, warm sunlight across manicured grass, stone pathways, and clear golden-hour sky.",
    colorAtmosphere: "Lush natural pine greens, warm sunlit stone paths, and clean twilight atmosphere.",
    reservedSpacePlan:
      "Keep natural aerial horizon trees in the upper middle while reserving calm soft-focused sky above and smooth tranquil ground tones across the bottom right.",
  },
  {
    id: "rental-property",
    label: "Rental Property Advertisement",
    shortLabel: "Rental",
    pairedTemplateId: "open-house",
    architecturalMood:
      "Warm, welcoming furnished residential interior with bright morning sunshine, indoor plants, oak dining furniture, and cozy neutral fabrics.",
    colorAtmosphere: "Warm cream sunlight, soft terracotta wood accents, and inviting airy tones.",
    reservedSpacePlan:
      "Showcase bright furnished warmth across the upper half fading into clean, serene ivory space across the lower zone.",
  },
  {
    id: "property-launch",
    label: "Property Launch Campaign",
    shortLabel: "Launch",
    pairedTemplateId: "property-launch",
    architecturalMood:
      "Crisp contemporary residential tower facade photographed at golden sunset hour with glowing warm interior windows, reflection glass, and serene open sky.",
    colorAtmosphere: "Deep dusk slate tones with warm amber architectural window glow.",
    reservedSpacePlan:
      "Keep the architectural facade framed cleanly in the upper section with an uncluttered matte neutral expanse in the lower section.",
  },
  {
    id: "minimal-editorial",
    label: "Minimal Editorial Property Poster",
    shortLabel: "Minimal Editorial",
    pairedTemplateId: "elegant-cream",
    architecturalMood:
      "Minimalist sunlit architectural wall plane and travertine staircase edge with delicate botanical palm shadows and tranquil gallery negative space.",
    colorAtmosphere: "Soft warm parchment cream, sunlit beige plaster, and subtle pine shadow hints.",
    reservedSpacePlan:
      "Maintain expansive serene wall negative space through the entire center and lower middle so editorial typography and a central square frame sit cleanly.",
  },
];

export const AI_MODIFIER_INSTRUCTIONS: Record<AiPosterModifier, { label: string; promptAddendum: string }> = {
  "more-luxurious": {
    label: "More Luxurious",
    promptAddendum:
      "Enhance architectural materiality with natural marble surfaces, warm indirect lighting, and calm evening ambiance.",
  },
  "more-minimal": {
    label: "More Minimal",
    promptAddendum:
      "Simplify visual elements drastically, leaving expansive calm uncluttered neutral surfaces.",
  },
  "more-modern": {
    label: "More Modern",
    promptAddendum:
      "Emphasize crisp contemporary glass, minimalist beams, clean planes, and fresh bright daylight.",
  },
  "more-architectural": {
    label: "More Architectural",
    promptAddendum:
      "Showcase sharper real-world structural depth, authentic facades, and natural wide-angle architectural optics.",
  },
  "better-lighting": {
    label: "Better Lighting",
    promptAddendum:
      "Use balanced golden-hour directional sunlight creating soft natural highlights and gentle depth.",
  },
  "alt-composition": {
    label: "Change Composition",
    promptAddendum:
      "Frame from a serene elevated three-quarter architectural perspective with wider open negative space.",
  },
};

export function autoSelectAiStyleForProperty(property?: PosterPropertyItem): AiPosterStyleId {
  if (!property) return "modern-bengaluru";
  const typeLower = (property.type || "").toLowerCase();
  const intentLower = (property.intent || "").toLowerCase();
  if (intentLower === "rent" || intentLower === "lease") return "rental-property";
  if (typeLower.includes("plot") || typeLower.includes("land") || property.category === "land") {
    return "plot-land";
  }
  if (typeLower.includes("villa") || typeLower.includes("independent") || typeLower.includes("farm")) {
    return "premium-villa";
  }
  if (typeLower.includes("penthouse") || (property.price && property.price >= 25_000_000)) {
    return "ultra-luxury";
  }
  return "modern-bengaluru";
}

function getPhotographicSubjectByProperty(
  property: PosterPropertyItem | undefined,
  cityFallback: string,
): string {
  if (!property) {
    return `contemporary residential architecture and sunlit luxury living interiors inspired by upscale neighborhoods in ${cityFallback || "South India"}`;
  }

  const t = (property.type || "").toLowerCase();
  const intent = (property.intent || "").toLowerCase();
  const cat = (property.category || "").toLowerCase();

  if (t.includes("plot") || t.includes("land") || cat === "land") {
    return "realistic residential green landscape and landscaped avenue development surroundings seen from a clean architectural aerial perspective";
  }
  if (cat === "commercial" || t.includes("office") || t.includes("shop") || t.includes("showroom")) {
    return "modern architectural commercial office glass exterior and bright clean contemporary workspace interior with natural daylight";
  }
  if (t.includes("villa") || t.includes("independent") || t.includes("farm")) {
    return "contemporary luxury residential villa exterior architecture with landscaped private courtyard garden and warm daylight or evening ambiance";
  }
  if (intent === "rent" || intent === "lease") {
    return "welcoming modern residential apartment living room and open kitchen interior filled with bright natural daylight";
  }
  return "modern residential apartment architecture featuring a bright refined living space, natural window light, and landscaped balcony terrace";
}

export interface BuildPosterPromptInput {
  property?: PosterPropertyItem;
  agency: PosterAgencyContext;
  state: PosterDesignState;
  destinationUrl?: string;
  styleId: AiPosterStyleId;
  dimensions: { width: number; height: number; label: string };
  modifiers?: AiPosterModifier[];
  customDirection?: string;
  hasReferencePhoto?: boolean;
}

export interface BuiltRealEstatePrompt {
  prompt: string;
  summaryChips: string[];
  styleDefinition: AiPosterStyleDefinition;
}

/**
 * Generates an image-only architectural backdrop prompt for Nano Banana.
 * Intentionally omits all text strings (titles, prices, phones, URLs, agency names)
 * and hexadecimal codes so the model produces clean photography without garbled letters
 * or fake QR boxes. Foreground layers are rendered sharply by the poster compositor.
 */
export function buildRealEstatePosterPrompt(input: BuildPosterPromptInput): BuiltRealEstatePrompt {
  const {
    property,
    agency,
    state,
    styleId,
    dimensions,
    modifiers = [],
    customDirection = "",
    hasReferencePhoto = false,
  } = input;

  const styleDef = AI_POSTER_STYLES.find((s) => s.id === styleId) ?? AI_POSTER_STYLES[0];
  const isPropertyMode = state.destinationType === "property-page" && Boolean(property);

  // Build concise UI summary chips for the designer sidebar only (never sent as text to render!)
  const summaryChips: string[] = [];
  if (isPropertyMode && property) {
    const price = formatIndianPrice(property.price);
    const loc = [property.locality, property.city].filter(Boolean).join(", ");
    summaryChips.push(property.type);
    if (loc) summaryChips.push(loc);
    if (price) summaryChips.push(price);
    if (property.beds) summaryChips.push(`${property.beds} BHK`);
  } else {
    summaryChips.push(agency.name, [agency.city, agency.state].filter(Boolean).join(", ") || "Portfolio");
  }

  const ratioDesc =
    dimensions.width === dimensions.height
      ? "square canvas"
      : dimensions.height > dimensions.width
        ? "vertical portrait canvas"
        : "landscape canvas";

  const photographicSubject = getPhotographicSubjectByProperty(
    isPropertyMode ? property : undefined,
    agency.city || "Bengaluru",
  );

  const modifierTexts = modifiers
    .map((m) => AI_MODIFIER_INSTRUCTIONS[m]?.promptAddendum)
    .filter(Boolean);

  // Note: sanitize custom user notes from hex strings so model doesn't draw hex codes
  const sanitizedCustom = customDirection.replace(/#[0-9a-fA-F]{3,8}\b/g, "").trim();

  const parts: string[] = [
    "Create a premium real estate advertising background image featuring realistic architectural photography.",
    "The output must contain NO TEXT, NO LETTERS, NO NUMBERS, NO WORDS, NO LOGOS, NO QR CODES, NO WATERMARKS, NO SYMBOLS THAT RESEMBLE TEXT, NO TYPOGRAPHIC ELEMENTS AND NO PLACEHOLDER LABELS.",
    "Focus entirely on beautiful architectural photography and professional visual composition.",
    "Create a clean, elegant and sophisticated real estate marketing background.",
    "Preserve clearly defined negative-space areas where actual property information and branding will be placed later by the application.",
    "Do not generate a complete poster. Generate only the photographic background artwork.",
    `Subject & Architectural Direction (${ratioDesc}): Feature ${photographicSubject}. ${styleDef.architecturalMood}`,
    `Color Atmosphere: ${styleDef.colorAtmosphere}`,
    `Composition & Negative Space Plan: ${styleDef.reservedSpacePlan} Keep the upper sky or ceiling uncluttered and maintain spacious, smooth, out-of-focus architectural negative space across the lower third of the photograph.`,
  ];

  if (hasReferencePhoto) {
    parts.push(
      "Reference Photograph Guidance: Stay closely faithful to the architecture, room proportions, finishes, and lighting palette of the provided property photograph without inventing an unrelated building.",
    );
  }

  if (modifierTexts.length > 0) {
    parts.push(`Atmosphere Adjustments: ${modifierTexts.join(" ")}`);
  }

  if (sanitizedCustom) {
    parts.push(`Visual Style Focus: ${sanitizedCustom}. Remember: strictly zero text or symbols inside the scene.`);
  }

  parts.push(
    "Final Constraint: Real-world architectural materials and lighting only. Never include signs, billboards with words, banners, UI cards, certificates, maps with labels, food items, payment stickers, blurry gibberish letters, or square matrix patterns.",
  );

  return {
    prompt: parts.join("\n\n"),
    summaryChips,
    styleDefinition: styleDef,
  };
}
