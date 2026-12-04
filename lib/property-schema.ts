import { z } from "zod";

export const PROPERTY_TYPES = [
  "Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Plot",
  "Farm house", "Office", "Shop", "Showroom", "Warehouse",
] as const;
export const PROPERTY_CATEGORIES = ["residential", "commercial", "land"] as const;
export const PROPERTY_TYPES_BY_CATEGORY = {
  residential: ["Apartment", "Villa", "Independent house", "Builder floor", "Penthouse", "Studio", "Farm house"],
  commercial: ["Office", "Shop", "Showroom", "Warehouse"],
  land: ["Plot"],
} as const;

export function propertyCategoryFromType(type?: string) {
  if (type === "Office" || type === "Shop" || type === "Showroom" || type === "Warehouse") return "commercial" as const;
  if (type === "Plot") return "land" as const;
  return "residential" as const;
}

const optionalNumber = (min: number, max: number, integer = false) =>
  z.preprocess((value) => value === "" || value === null || value === undefined ? null : value,
    z.coerce.number().min(min).max(max).refine((value) => !integer || Number.isInteger(value)).nullable());

const imageUrlIsAllowed = (value: string) => {
  if (/^\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(value) || /^\/images\/(interior|architecture)\.jpg$/.test(value)) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
};

const nearbyPlacesAreValid = (value: string) => {
  try {
    const places = JSON.parse(value) as unknown;
    return Array.isArray(places) && places.length <= 50 && places.every((place) =>
      place && typeof place.name === "string" && place.name.length <= 180 &&
      ["railway", "metro", "bus", "park", "school", "hospital", "market"].includes(place.category) &&
      Number.isInteger(place.distance_m) && place.distance_m >= 0 && place.distance_m <= 50000,
    );
  } catch { return false; }
};

export const propertySchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(150),
  description: z.string().trim().min(1, "Add a property description.").max(5000),
  price: z.coerce.number().min(1).max(1e12),
  property_category: z.enum(PROPERTY_CATEGORIES),
  type: z.enum(PROPERTY_TYPES),
  intent: z.enum(["sale", "rent", "lease"]),
  beds: z.coerce.number().int().min(0).max(50),
  security_deposit: z.coerce.number().min(0).max(1e12),
  maintenance_fee: z.coerce.number().min(0).max(1e12),
  available_from: z.preprocess((value) => value === "" || value === null || value === undefined ? null : value,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  baths: z.coerce.number().int().min(0).max(50),
  area: z.coerce.number().min(1).max(1e8),
  carpet_area: optionalNumber(1, 1e8),
  super_built_up_area: optionalNumber(1, 1e8),
  balconies: z.coerce.number().int().min(0).max(50),
  facing: z.enum(["", "North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"]),
  transaction_type: z.enum(["", "resale", "new_booking", "auction"]),
  khata_status: z.enum(["not_checked", "a_khata", "b_khata", "e_khata", "other", "not_applicable"]),
  title_document_status: z.enum(["not_provided", "provided", "reviewed", "not_applicable"]),
  encumbrance_status: z.enum(["not_provided", "provided", "reviewed", "not_applicable"]),
  rera_status: z.enum(["not_checked", "registered", "claimed_exempt", "not_applicable"]),
  rera_project_number: z.string().trim().max(100).regex(/^[A-Za-z0-9/-]*$/),
  rera_exemption_reason: z.string().trim().max(300),
  building_approval_status: z.enum(["not_checked", "not_provided", "provided", "reviewed", "not_applicable"]),
  survey_number: z.string().trim().max(100),
  land_use: z.enum(["unknown", "residential", "commercial", "agricultural", "industrial", "mixed"]),
  land_conversion_status: z.enum(["not_checked", "converted", "not_converted", "not_applicable"]),
  permitted_use: z.string().trim().max(150),
  possession_status: z.enum(["", "ready_to_move", "under_construction", "within_3_months", "within_6_months", "within_1_year"]),
  road_width_ft: optionalNumber(1, 1000),
  negotiable: z.preprocess((value) => value === true || value === "on", z.boolean()),
  postal_code: z.string().trim().regex(/^$|^[1-9][0-9]{5}$/, "Enter a valid 6-digit Indian PIN code."),
  nearby_places: z.string().max(30000).refine(nearbyPlacesAreValid, "Nearby places data is invalid. Please look up the PIN code again."),
  locality: z.string().trim().min(1).max(150),
  city: z.string().trim().min(1).max(100),
  address: z.string().trim().min(1).max(500),
  owner_name: z.string().trim().max(100),
  owner_phone: z.string().trim().max(25).refine((value) => !value || /^[+\d ()-]{7,25}$/.test(value), "Enter a valid owner phone number."),
  owner_email: z.string().trim().max(254).refine((value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a valid owner email address."),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  amenities: z.string().max(1000),
  images: z.string().max(6000)
    .refine((value) => value.split(/\r?\n/).map((image) => image.trim()).filter(Boolean).length <= 5, "Use up to 5 images.")
    .refine((value) => value.split(/\r?\n/).map((image) => image.trim()).filter(Boolean).every(imageUrlIsAllowed), "Images must be uploaded photos or HTTPS URLs."),
  status: z.enum(["draft", "active", "sold", "rented"]),
  featured: z.preprocess((value) => value === true || value === "on", z.boolean()),
  floor_number: z.coerce.number().int().min(0).max(200),
  total_floors: optionalNumber(1, 200, true),
  car_parking: z.coerce.number().int().min(0).max(100),
  two_wheeler_parking: z.coerce.number().int().min(0).max(100),
  furnishing: z.enum(["furnished", "semi_furnished", "unfurnished", "not_applicable"]),
  age_years: optionalNumber(0, 200, true),
}).refine((value) => value.total_floors === null || value.floor_number <= value.total_floors, {
  path: ["total_floors"],
  message: "Total floors must be at least the selected floor.",
}).refine((value) => (PROPERTY_TYPES_BY_CATEGORY[value.property_category] as readonly string[]).includes(value.type), {
  path: ["type"],
  message: "Choose a property type that matches its category.",
}).refine((value) => value.intent !== "sale" || Boolean(value.transaction_type), {
  path: ["transaction_type"],
  message: "Choose whether this is a resale, new project, or auction listing.",
}).refine((value) => value.intent !== "sale" || value.transaction_type !== "new_booking" || ["registered", "claimed_exempt"].includes(value.rera_status), {
  path: ["rera_status"],
  message: "For a new project, mark RERA as registered or provide the claimed exemption reason.",
}).refine((value) => value.intent !== "sale" || value.transaction_type !== "new_booking" || value.rera_status !== "registered" || Boolean(value.rera_project_number), {
  path: ["rera_project_number"],
  message: "Enter the RERA project registration number.",
}).refine((value) => value.intent !== "sale" || value.transaction_type !== "new_booking" || value.rera_status !== "claimed_exempt" || Boolean(value.rera_exemption_reason), {
  path: ["rera_exemption_reason"],
  message: "Add the reason the project is claimed to be exempt from RERA registration.",
}).refine((value) => value.property_category !== "land" || Boolean(value.survey_number), {
  path: ["survey_number"],
  message: "Enter the survey number for a land or plot listing.",
}).refine((value) => value.property_category !== "land" || value.land_use !== "unknown", {
  path: ["land_use"],
  message: "Select the reported land use for this plot.",
});

export type PropertyFormInput = z.input<typeof propertySchema>;
export type PropertyFormValues = z.output<typeof propertySchema>;

export function propertyStatusFromDatabase(status: string): PropertyFormValues["status"] {
  if (status === "published") return "active";
  if (status === "sold" || status === "rented") return status;
  return "draft";
}

export function propertyStatusToDatabase(status: PropertyFormValues["status"]) {
  if (status === "active") return "published";
  if (status === "draft") return "pending";
  return status;
}
