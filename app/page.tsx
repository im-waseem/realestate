import type { Metadata } from "next";
import HomeClient, { type Home } from "./HomeClient";
import { currentUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseData } from "@/lib/supabase/results";
import type { Property } from "@/lib/db";
import { propertyImages } from "@/lib/property-images";
import { DEMO_MODE } from "@/lib/demo/config";
import { createDemoSeed } from "@/lib/demo/seed";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { SEO_CONFIG } from "@/lib/seo/config";
import { searchPublicProperties } from "@/lib/seo/public-catalog";
import {
  buildOrganizationSchema,
  buildWebPageSchema,
  buildWebSiteSchema,
  serializeJsonLd,
  wrapJsonLdGraph,
} from "@/lib/seo/structured-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = buildPageMetadata({
  absoluteTitle: SEO_CONFIG.defaultTitle,
  description: SEO_CONFIG.defaultDescription,
  path: "/",
});

export default async function HomePage() {
  if (DEMO_MODE) {
    const demo = createDemoSeed();
    const homes: Home[] = demo.properties.slice(0, 8).map((property) => ({
      id: property.id, name: property.title, location: `${property.locality}, ${property.city}`, price: property.price,
      beds: property.beds, baths: property.baths, area: property.sqft, image: property.image, images: JSON.stringify([property.image]),
      type: property.type, intent: property.intent.toLowerCase(), status: property.status.toLowerCase(), workspaceHref: "/dashboard",
      floorNumber: 0, totalFloors: null, carParking: 1, twoWheelerParking: 1, description: property.description,
      amenities: "Lift, security, power backup", furnishing: "semi_furnished", ageYears: null, postalCode: "560038",
      address: property.locality,
    }));
    return <HomeClient homes={homes} year={new Date().getFullYear()} agencyName={demo.agency.name} agencyPhone={demo.agency.phone} agencyAddress={demo.agency.address} canEditAgency realEstateGuideEnabled />;
  }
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
  let publicHomes: Home[] = [];
  if (!agencyId) {
    const publicCatalog = await searchPublicProperties({ limit: 6 });
    publicHomes = publicCatalog.items.map((item) => {
      const images = propertyImages(item.images);
      return {
        id: item.id,
        name: item.title,
        location: `${item.locality}, ${item.city}`,
        price: item.price,
        beds: item.beds,
        baths: item.baths,
        area: item.area,
        image: images[0] ?? null,
        images: JSON.stringify(images),
        type: item.type,
        intent: item.intent,
        status: "published",
        publicHref: `/${encodeURIComponent(item.agency_slug)}/property/${encodeURIComponent(item.id)}`,
        agencyName: item.agency_name,
        floorNumber: item.floor_number,
        totalFloors: item.total_floors,
        carParking: item.car_parking,
        twoWheelerParking: item.two_wheeler_parking,
        description: item.description,
        amenities: item.amenities,
        furnishing: item.furnishing,
        ageYears: item.age_years,
      };
    });
  }

  const jsonLd = wrapJsonLdGraph([
    buildOrganizationSchema(),
    buildWebSiteSchema(),
    buildWebPageSchema({
      path: "/",
      name: SEO_CONFIG.defaultTitle,
      description: SEO_CONFIG.defaultDescription,
    }),
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <HomeClient
        homes={homes}
        publicHomes={publicHomes}
        year={new Date().getFullYear()}
        agencyName={agency?.name}
        agencyPhone={agency?.phone}
        agencyAddress={agency?.address}
        agencyLat={agency?.lat}
        agencyLng={agency?.lng}
        canEditAgency={user?.role === "agency_admin"}
        realEstateGuideEnabled={user?.features?.real_estate_guide === true}
      />
    </>
  );
}
