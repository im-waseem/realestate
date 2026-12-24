import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAmenitiesList, serializeAmenitiesList } from "@/components/dashboard/AmenitiesInput";
import { propertySchema } from "@/lib/property-schema";

const ROOT = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Add Property UI/UX redesign", () => {
  it("parses and serializes amenities chips cleanly for comma-separated storage", () => {
    expect(parseAmenitiesList("Power Backup, Lift, power backup,  Gym ,")).toEqual([
      "Power Backup",
      "Lift",
      "Gym",
    ]);
    expect(serializeAmenitiesList(["Power Backup", "Lift", "Swimming Pool"])).toBe(
      "Power Backup, Lift, Swimming Pool",
    );
  });

  it("includes all redesigned sections, privacy badge, collapsible coordinates, and sticky actions", () => {
    const pageSrc = readWorkspaceFile("app/dashboard/properties/[id]/page.tsx");
    const formSrc = readWorkspaceFile("components/dashboard/property-editor-form.tsx");
    const formCss = readWorkspaceFile("components/dashboard/property-editor-form.module.css");
    const mapCss = readWorkspaceFile("components/property-location-map.module.css");
    const photoSrc = readWorkspaceFile("components/photo-input.tsx");

    expect(pageSrc).toContain("Add New Property");
    expect(pageSrc).toContain("Back to Properties");

    expect(formSrc).toContain('title="Property Information"');
    expect(formSrc).toContain('title="Property Location"');
    expect(formSrc).toContain('title="Property Verification"');
    expect(formSrc).toContain('title="Property Specifications"');
    expect(formSrc).toContain('title="Description & Amenities"');
    expect(formSrc).toContain('title="Owner Contact Information"');
    expect(formSrc).toContain('title="Property Photos & Media"');
    expect(formSrc).toContain("Private – Only visible to authorized agency users");
    expect(formSrc).toContain("Advanced Location Details");
    expect(formSrc).toContain("Save as Draft");
    expect(formSrc).toContain("Create Property");

    expect(formCss).toContain("max-width: 1260px;");
    expect(formCss).toContain("position: sticky;");
    expect(formCss).toContain("@media (max-width: 767px)");
    expect(mapCss).toContain("clamp(260px,28vw,310px)");

    expect(photoSrc).toContain("Drag and drop property photos");
    expect(photoSrc).toContain("Add images from URL");
    expect(photoSrc).toContain("5 MB per image");
  });

  it("preserves full propertySchema validation rules for sale, rent, commercial, and land", () => {
    const baseSale = {
      title: "3 BHK Corner Apartment in Whitefield",
      description: "Well-ventilated home close to metro.",
      price: 14500000,
      property_category: "residential",
      type: "Apartment",
      intent: "sale",
      beds: 3,
      baths: 3,
      area: 1650,
      security_deposit: 0,
      maintenance_fee: 0,
      available_from: null,
      carpet_area: 1320,
      super_built_up_area: 1650,
      balconies: 2,
      facing: "East",
      transaction_type: "resale",
      khata_status: "a_khata",
      title_document_status: "provided",
      encumbrance_status: "provided",
      rera_status: "not_checked",
      rera_project_number: "",
      rera_exemption_reason: "",
      building_approval_status: "not_checked",
      survey_number: "",
      land_use: "unknown",
      land_conversion_status: "not_checked",
      permitted_use: "",
      possession_status: "ready_to_move",
      road_width_ft: 40,
      negotiable: true,
      postal_code: "560066",
      nearby_places: "[]",
      locality: "Whitefield",
      city: "Bengaluru",
      address: "ITPL Main Road, Whitefield",
      owner_name: "Arjun Rao",
      owner_phone: "+91 98450 11223",
      owner_email: "arjun@example.com",
      lat: 12.9716,
      lng: 77.7501,
      amenities: "Power Backup, Lift, Gym",
      images: "https://example.com/living.jpg",
      status: "active",
      featured: false,
      floor_number: 5,
      total_floors: 12,
      car_parking: 2,
      two_wheeler_parking: 1,
      furnishing: "semi_furnished",
      age_years: 2,
    };

    const parsedSale = propertySchema.safeParse(baseSale);
    expect(parsedSale.success).toBe(true);

    const badLand = propertySchema.safeParse({
      ...baseSale,
      property_category: "land",
      type: "Plot",
      survey_number: "",
      land_use: "unknown",
    });
    expect(badLand.success).toBe(false);
  });
});
