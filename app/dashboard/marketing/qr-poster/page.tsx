import type { Metadata } from "next";
import { DashboardRouteShell } from "@/components/dashboard/dashboard-route-shell";
import { PosterDesigner } from "@/components/dashboard/marketing/PosterDesigner";
import { requireAgencyUser } from "@/lib/auth";
import type { PosterAgencyContext, PosterPropertyItem } from "@/lib/qr-poster/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";

export const metadata: Metadata = {
  title: "QR Poster Designer | Marketing | NammaBhoomi",
  robots: { index: false, follow: false },
};

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  }
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
      }
    } catch {
      return [];
    }
  }
  return [];
}

function firstPropertyImage(imagesField: unknown): string | null {
  const arr = parseStringArray(imagesField);
  if (arr.length > 0) return arr[0];
  if (typeof imagesField === "string" && (imagesField.startsWith("/") || imagesField.startsWith("https://"))) {
    return imagesField;
  }
  return null;
}

async function checkNanoBananaAvailable(): Promise<boolean> {
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("ai_providers")
      .select("id,encrypted_api_key")
      .eq("provider_key", "openrouter")
      .eq("is_enabled", true)
      .maybeSingle();
    return Boolean(data?.id && data?.encrypted_api_key);
  } catch {
    return false;
  }
}

export default async function QrPosterDesignerPage() {
  const user = await requireAgencyUser("/dashboard/marketing/qr-poster");
  const agencyId = user.agency_id!;
  const supabase = await createSupabaseServerClient();

  const [agencyRes, propertiesRes, nanoBananaAvailable] = await Promise.all([
    supabase
      .from("agencies")
      .select(
        "id,name,public_catalog_slug,description,logo_url,phone,whatsapp,contact_email,website,address,city,state,postal_code,working_hours,card_color,card_accent",
      )
      .eq("id", agencyId)
      .maybeSingle(),
    supabase
      .from("properties")
      .select("id,title,description,locality,city,address,price,intent,type,property_category,beds,baths,area,floor_number,total_floors,furnishing,car_parking,two_wheeler_parking,amenities,images,status")
      .eq("agency_id", agencyId)
      .order("created_at", { ascending: false })
      .limit(60),
    checkNanoBananaAvailable(),
  ]);

  const rawAgency = supabaseData(agencyRes.data, agencyRes.error, "Unable to load agency profile.") as Record<
    string,
    unknown
  >;
  const rawProperties = supabaseData(
    propertiesRes.data,
    propertiesRes.error,
    "Unable to load agency properties.",
  ) as Array<Record<string, unknown>>;

  const publishedProperties = rawProperties.filter(
    (p) => p.status === "active" || p.status === "published",
  );
  const propertyList: PosterPropertyItem[] = rawProperties
    .filter((p) => p.status !== "sold" && p.status !== "rented")
    .map((p) => {
      const photos = parseStringArray(p.images);
      return {
        id: String(p.id),
        title: String(p.title || "Property Listing"),
        description: typeof p.description === "string" ? p.description : "",
        locality: String(p.locality || ""),
        city: String(p.city || ""),
        address: typeof p.address === "string" ? p.address : "",
        price: typeof p.price === "number" ? p.price : p.price ? Number(p.price) : null,
        intent: String(p.intent || "sale"),
        type: String(p.type || "Property"),
        category: typeof p.property_category === "string" ? p.property_category : "",
        beds: typeof p.beds === "number" ? p.beds : p.beds !== null ? Number(p.beds) : null,
        baths: typeof p.baths === "number" ? p.baths : p.baths !== null ? Number(p.baths) : null,
        area: typeof p.area === "number" ? p.area : p.area !== null ? Number(p.area) : null,
        floorNumber: typeof p.floor_number === "number" ? p.floor_number : null,
        totalFloors: typeof p.total_floors === "number" ? p.total_floors : null,
        furnishing: typeof p.furnishing === "string" ? p.furnishing : null,
        carParking: typeof p.car_parking === "number" ? p.car_parking : null,
        twoWheelerParking: typeof p.two_wheeler_parking === "number" ? p.two_wheeler_parking : null,
        amenities: parseStringArray(p.amenities),
        status: typeof p.status === "string" ? p.status : "",
        imageUrl: photos[0] ?? firstPropertyImage(p.images),
        images: photos,
      };
    });

  const agencyContext: PosterAgencyContext = {
    id: String(rawAgency.id),
    name: String(rawAgency.name || user.agency_name || "Agency"),
    publicSlug: String(rawAgency.public_catalog_slug || ""),
    tagline: String(rawAgency.card_tagline || ""),
    description: String(rawAgency.description || ""),
    logoUrl: String(rawAgency.logo_url || ""),
    contactName: String(rawAgency.contact_name || ""),
    phone: String(rawAgency.phone || ""),
    whatsapp: String(rawAgency.whatsapp || ""),
    email: String(rawAgency.contact_email || ""),
    website: String(rawAgency.website || ""),
    address: String(rawAgency.address || ""),
    city: String(rawAgency.city || ""),
    state: String(rawAgency.state || ""),
    postalCode: String(rawAgency.postal_code || ""),
    workingHours: String(rawAgency.working_hours || ""),
    publishedPropertyCount: publishedProperties.length,
  };

  return (
    <DashboardRouteShell user={user} title="QR Poster Designer">
      <main className="workspace dashboard">
        <PosterDesigner
          agency={agencyContext}
          properties={propertyList}
          nanoBananaAvailable={nanoBananaAvailable}
        />
      </main>
    </DashboardRouteShell>
  );
}
