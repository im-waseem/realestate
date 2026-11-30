import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getNearbyPlaces } from "@/lib/nearby-places";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    return NextResponse.json({ error: "Add a valid property PIN code or map location first." }, { status: 400 });
  }
  // This route powers public property detail pages, so visitors need not sign in.
  // Use the forwarded client address for a modest public request limit.
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const clientKey = request.headers.get("x-real-ip") || forwardedFor || "unknown";
  const admin = createSupabaseAdminClient();
  const { data: allowed, error } = await admin.rpc("realty_take_rate_limit", {
    target_key: `nearby:public:${clientKey}`,
    max_attempts: 30,
    window_seconds: 60,
  });
  if (error || !allowed) return NextResponse.json({ error: "Nearby search is temporarily limited. Try again shortly." }, { status: error ? 503 : 429 });
  const places = await getNearbyPlaces(lat, lng);
  return NextResponse.json({ places, attribution: "© OpenStreetMap contributors" }, { headers: { "Cache-Control": "private, max-age=300" } });
}
