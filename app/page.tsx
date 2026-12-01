import type { Metadata } from "next";
import HomeClient, { type Home } from "./HomeClient";
import { currentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import type { Property } from "@/lib/db";
import { propertyImages } from "@/lib/property-images";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Waseem Realty | Good homes. Good people." },
  description: "A workspace for local real estate agencies to manage their property listings.",
  alternates: { canonical: "/" },
  openGraph: { title: "Waseem Realty | Good homes. Good people.", description: "A private workspace for local real estate agencies.", url: "/", type: "website" },
};

export default async function HomePage() {
  const user = await currentUser();
  const agencyId = user?.agency_status === "approved" && (user.role === "agency_admin" || user.role === "agent")
    ? user.agency_id
    : null;
  const supabase = await createSupabaseServerClient();
  let agency: { name: string; phone: string; address: string; lat: number | null; lng: number | null } | undefined;
  let properties: Property[] = [];
  if (agencyId) {
    const [agencyResult, propertyResult] = await Promise.all([
      supabase.from("agencies").select("name,phone,address,lat,lng").eq("id", agencyId).maybeSingle(),
      supabase.from("properties").select("*").eq("agency_id", agencyId).order("created_at", { ascending: false }).limit(30),
    ]);
    agency = supabaseData(agencyResult.data, agencyResult.error, "Unable to load agency profile") ?? undefined;
    properties = supabaseData(propertyResult.data, propertyResult.error, "Unable to load agency properties");
  }
  const homes: Home[] = properties.map((property) => {
    const images = propertyImages(property.images);
    return ({
    id: property.id,
    name: property.title,
    location: `${property.locality}, ${property.city}`,
    price: property.price,
    beds: property.beds,
    baths: property.baths,
    area: property.area,
    image: images[0] ?? null,
    images: JSON.stringify(images),
    type: property.type,
    intent: property.intent,
    status: property.status,
    workspaceHref: `/dashboard/properties/${property.id}`,
    floorNumber: property.floor_number,
    totalFloors: property.total_floors,
    carParking: property.car_parking,
    twoWheelerParking: property.two_wheeler_parking,
    description: property.description,
    amenities: property.amenities,
    furnishing: property.furnishing,
    ageYears: property.age_years,
    postalCode: property.postal_code,
    lat: property.lat,
    lng: property.lng,
    address: property.address,
    ownerName: property.owner_name,
    ownerPhone: property.owner_phone,
    ownerEmail: property.owner_email,
    });
  });
  return (
    <HomeClient
      homes={homes}
      year={new Date().getFullYear()}
      agencyName={agency?.name}
      agencyPhone={agency?.phone}
      agencyAddress={agency?.address}
      agencyLat={agency?.lat}
      agencyLng={agency?.lng}
      canEditAgency={user?.role === "agency_admin"}
      realEstateGuideEnabled={user?.features?.real_estate_guide === true}
    />
  );
}
