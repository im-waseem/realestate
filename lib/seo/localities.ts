export type LocalityDefinition = {
  slug: string;
  name: string;
  cityQueryTerms: readonly string[];
  region: string;
  title: string;
  description: string;
  headline: string;
  intro: string;
  highlights: readonly string[];
  nearbyAreas: readonly string[];
  nearbySlugs: readonly string[];
};

export const KARNATAKA_LOCALITIES: readonly LocalityDefinition[] = [
  {
    slug: "bengaluru",
    name: "Bengaluru",
    cityQueryTerms: ["bengaluru", "bangalore"],
    region: "Karnataka",
    title: "Properties in Bengaluru | Houses, Flats & Plots",
    description:
      "Explore customer-visible apartments, independent houses, plots, and commercial spaces in Bengaluru from approved real estate agencies on NammaBhoomi.",
    headline: "Properties in Bengaluru",
    intro:
      "Browse customer-visible flats for sale, rental homes, residential plots, and commercial spaces across Bengaluru neighbourhoods—listed directly by approved real estate agencies with transparent specifications.",
    highlights: [
      "Apartments & villas across East, North, South, and Central Bengaluru corridors",
      "Clear carpet area vs super built-up disclosures and approximate neighbourhood maps",
      "Direct enquiries routed straight to the listing agency's CRM workspace",
    ],
    nearbyAreas: ["Whitefield", "Indiranagar", "Yelahanka", "Electronic City", "Sarjapur Road", "Hebbal"],
    nearbySlugs: ["kolar", "tumakuru", "mysuru"],
  },
  {
    slug: "mysuru",
    name: "Mysuru",
    cityQueryTerms: ["mysuru", "mysore"],
    region: "Karnataka",
    title: "Properties in Mysuru | Homes, Plots & Commercial",
    description:
      "Discover residential houses, plots, apartments, and commercial properties in Mysuru listed by approved agencies on NammaBhoomi.",
    headline: "Properties in Mysuru",
    intro:
      "Explore residential layouts, independent homes, flats, and commercial spaces in Mysuru. Compare specifications, verify Khata and K-RERA details using our Karnataka guides, and contact listing agencies directly.",
    highlights: [
      "Residential layouts, independent houses, and commercial spaces across Mysuru",
      "Built-in Karnataka stamp duty, Khata, and document verification resources",
      "Shareable agency storefronts and direct buyer-to-agency enquiries",
    ],
    nearbyAreas: ["Vijayanagar", "Gokulam", "Saraswathipuram", "Hebbal", "Bogadi", "Hunsur Road"],
    nearbySlugs: ["mandya", "bengaluru", "tumakuru"],
  },
  {
    slug: "kolar",
    name: "Kolar",
    cityQueryTerms: ["kolar"],
    region: "Karnataka",
    title: "Properties in Kolar | Plots, Land & Homes",
    description:
      "Browse plots for sale, residential houses, and commercial spaces in Kolar, Karnataka from approved agencies on NammaBhoomi.",
    headline: "Properties in Kolar",
    intro:
      "Discover plotted developments, independent homes, and commercial properties in and around Kolar along the Bengaluru–Chennai industrial and highway corridor.",
    highlights: [
      "Residential plots, independent homes, and agricultural or converted land listings",
      "Guidance on RTC/Pahani, DC conversion, and e-Swathu document checks",
      "Direct connection to local real estate agencies operating in Kolar",
    ],
    nearbyAreas: ["Kolar Town", "Narasapura", "Vemagal", "Malur", "Mulbagal"],
    nearbySlugs: ["bangarapet", "bengaluru", "tumakuru"],
  },
  {
    slug: "bangarapet",
    name: "Bangarapet",
    cityQueryTerms: ["bangarapet"],
    region: "Karnataka",
    title: "Properties in Bangarapet | Residential & Plots",
    description:
      "Find residential plots, houses, and local property listings in Bangarapet, Kolar district, Karnataka on NammaBhoomi.",
    headline: "Properties in Bangarapet",
    intro:
      "Explore customer-visible residential houses, plots, and commercial opportunities in Bangarapet, a key rail-connected town in Kolar district.",
    highlights: [
      "Local residential houses, plots, and rental homes in Bangarapet",
      "Plain-language guidance on Karnataka e-Swathu and Encumbrance Certificate checks",
      "Direct agency enquiry without middleman spam",
    ],
    nearbyAreas: ["Bangarapet Town", "KGF", "Robertsonpet", "Kolar"],
    nearbySlugs: ["kolar", "bengaluru"],
  },
  {
    slug: "tumakuru",
    name: "Tumakuru",
    cityQueryTerms: ["tumakuru", "tumkur"],
    region: "Karnataka",
    title: "Properties in Tumakuru | Homes, Plots & Commercial",
    description:
      "Explore residential houses, plots, apartments, and commercial properties in Tumakuru, Karnataka on NammaBhoomi.",
    headline: "Properties in Tumakuru",
    intro:
      "Browse customer-visible homes, plotted layouts, and commercial spaces in Tumakuru—a growing educational and industrial hub northwest of Bengaluru.",
    highlights: [
      "Independent houses, residential layouts, and commercial properties",
      "Clear property area conversions (sq ft, gunta, acre) and stamp duty estimators",
      "Direct enquiries with approved agencies serving Tumakuru",
    ],
    nearbyAreas: ["Kyathsandra", "Batawadi", "Sira Road", "Gubbi", "Kunigal"],
    nearbySlugs: ["bengaluru", "mandya", "kolar"],
  },
  {
    slug: "mandya",
    name: "Mandya",
    cityQueryTerms: ["mandya"],
    region: "Karnataka",
    title: "Properties in Mandya | Houses, Plots & Land",
    description:
      "Browse houses, residential plots, and land listings in Mandya along the Bengaluru–Mysuru corridor on NammaBhoomi.",
    headline: "Properties in Mandya",
    intro:
      "Discover residential homes, plots, and land listings in Mandya along the Bengaluru–Mysuru corridor, backed by Karnataka land-record verification guides.",
    highlights: [
      "Residential properties and plots between Bengaluru and Mysuru",
      "Guides to RTC/Pahani, mutation records, and Kaveri Online EC checks",
      "Direct enquiries with approved local real estate agencies",
    ],
    nearbyAreas: ["Mandya City", "Maddur", "Srirangapatna", "Pandavapura"],
    nearbySlugs: ["mysuru", "bengaluru", "tumakuru"],
  },
  {
    slug: "hubballi-dharwad",
    name: "Hubballi-Dharwad",
    cityQueryTerms: ["hubballi", "hubli", "dharwad", "hubballi-dharwad"],
    region: "Karnataka",
    title: "Properties in Hubballi-Dharwad | Homes & Plots",
    description:
      "Explore apartments, independent houses, residential plots, and commercial properties in Hubballi-Dharwad, Karnataka on NammaBhoomi.",
    headline: "Properties in Hubballi-Dharwad",
    intro:
      "Browse residential and commercial listings across North Karnataka's twin-city commercial hub, Hubballi-Dharwad, with structured specifications and direct agency contact.",
    highlights: [
      "Flats, independent homes, plots, and retail/office spaces across twin cities",
      "Interactive home-loan EMI, affordability, and rental yield calculators",
      "Approved agency catalogues with direct enquiry routing",
    ],
    nearbyAreas: ["Vidyanagar", "Keshwapur", "Gokul Road", "Sattur", "Dharwad"],
    nearbySlugs: ["belagavi", "bengaluru", "tumakuru"],
  },
  {
    slug: "mangaluru",
    name: "Mangaluru",
    cityQueryTerms: ["mangaluru", "mangalore"],
    region: "Karnataka",
    title: "Properties in Mangaluru | Flats, Villas & Commercial",
    description:
      "Discover flats, independent houses, plots, and commercial properties in Mangaluru, coastal Karnataka on NammaBhoomi.",
    headline: "Properties in Mangaluru",
    intro:
      "Explore residential apartments, independent homes, commercial spaces, and plots across Mangaluru with transparent specifications and direct agency enquiries.",
    highlights: [
      "Coastal Karnataka residential apartments, villas, and commercial listings",
      "Built-in guidance on Khata, K-RERA, and EC verification",
      "Direct enquiries sent straight to the listing agency",
    ],
    nearbyAreas: ["Kadri", "Bejai", "Kankanady", "Surathkal", "Derebail"],
    nearbySlugs: ["mysuru", "bengaluru", "hubballi-dharwad"],
  },
  {
    slug: "belagavi",
    name: "Belagavi",
    cityQueryTerms: ["belagavi", "belgaum"],
    region: "Karnataka",
    title: "Properties in Belagavi | Houses, Plots & Commercial",
    description:
      "Browse residential homes, plots, apartments, and commercial properties in Belagavi, Karnataka on NammaBhoomi.",
    headline: "Properties in Belagavi",
    intro:
      "Discover residential properties, plots, and commercial spaces across Belagavi with structured property specifications and direct agency contact.",
    highlights: [
      "Residential homes, flats, plots, and commercial listings in Belagavi",
      "Karnataka property document and stamp duty calculation guides",
      "Approved agency catalogues with QR sharing and direct enquiries",
    ],
    nearbyAreas: ["Tilakwadi", "Hindwadi", "Shahapur", "Sadashiva Nagar", "Udyambag"],
    nearbySlugs: ["hubballi-dharwad", "bengaluru"],
  },
] as const;

export function getLocalityBySlug(slug: string): LocalityDefinition | undefined {
  const normalized = slug.trim().toLowerCase();
  return KARNATAKA_LOCALITIES.find((item) => item.slug === normalized);
}

export function getLocalitySlugForCity(city: string): string | null {
  const lower = city.trim().toLowerCase();
  if (!lower) return null;
  const match = KARNATAKA_LOCALITIES.find((item) =>
    item.cityQueryTerms.some((term) => lower.includes(term)),
  );
  return match?.slug || null;
}
