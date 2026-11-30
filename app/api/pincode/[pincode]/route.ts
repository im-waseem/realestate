import { NextResponse } from "next/server";

export async function GET(_request: Request, { params }: { params: Promise<{ pincode: string }> }) {
  const { pincode } = await params;
  if (!/^[1-9][0-9]{5}$/.test(pincode)) return NextResponse.json({ error: "Enter a valid 6-digit PIN code." }, { status: 400 });
  try {
    const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, { next: { revalidate: 86400 } });
    if (!response.ok) return NextResponse.json({ error: "PIN code lookup is unavailable." }, { status: 502 });
    const data = await response.json();
    const office = data?.[0]?.PostOffice?.[0] as { Name?: string; Block?: string; District?: string; State?: string } | undefined;
    if (!office) return NextResponse.json({ error: "No Indian post office found for this PIN code." }, { status: 404 });
    const coordinateResponse = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&country=India&postalcode=${pincode}`, {
      headers: { "User-Agent": "WaseemRealty/1.0 (+https://realestatewaseem.vercel.app)" },
      next: { revalidate: 604800 },
      signal: AbortSignal.timeout(7000),
    }).catch(() => null);
    const coordinateMatches = coordinateResponse?.ok ? await coordinateResponse.json().catch(() => []) as { lat?: string; lon?: string }[] : [];
    const point = coordinateMatches[0];
    const city = office.Block && office.Block !== "NA" ? office.Block : office.District || "";
    return NextResponse.json({
      district: office.District || "",
      state: office.State || "",
      city,
      locality: office.Name || "",
      lat: point?.lat ? Number(point.lat) : null,
      lng: point?.lon ? Number(point.lon) : null,
    });
  } catch {
    return NextResponse.json({ error: "PIN code lookup is unavailable." }, { status: 502 });
  }
}
