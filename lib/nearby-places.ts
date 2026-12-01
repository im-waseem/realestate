import type { NearbyPlace, NearbyPlaceCategory } from "@/lib/db";

type OSMElement = {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export const OVERPASS_ENDPOINTS = [
  // Asia mirror first: property locations are Indian and this regional mirror
  // returned data when both global public endpoints were unavailable.
  "https://ovp.dresel.systems/api-as/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

export function nearbyPlacesQuery(lat: number, lng: number) {
  const point = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  return `[out:json][timeout:12];(nwr(around:3500,${point})["railway"~"station|halt|tram_stop|subway_entrance"];nwr(around:3500,${point})["station"="subway"];nwr(around:3500,${point})["public_transport"~"station|platform|stop_position"];nwr(around:3500,${point})["highway"="bus_stop"];nwr(around:3500,${point})["leisure"~"park|playground"];nwr(around:3500,${point})["amenity"~"school|college|university|hospital|clinic|marketplace"];nwr(around:3500,${point})["shop"="supermarket"];);out center tags 100;`;
}

function categoryFor(tags: Record<string, string>): NearbyPlaceCategory | null {
  if (tags.highway === "bus_stop" || tags.bus === "yes" || tags.public_transport === "platform" || tags.public_transport === "stop_position") return "bus";
  if (tags.railway === "subway_entrance" || tags.station === "subway" || tags.subway === "yes") return "metro";
  if (["station", "halt", "tram_stop"].includes(tags.railway || "") || tags.public_transport === "station") return "railway";
  if (["park", "playground"].includes(tags.leisure || "")) return "park";
  if (tags.amenity === "school" || tags.amenity === "college" || tags.amenity === "university") return "school";
  if (["hospital", "clinic"].includes(tags.amenity || "")) return "hospital";
  if (tags.amenity === "marketplace" || tags.shop === "supermarket") return "market";
  return null;
}

function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function parseNearbyPlaces(elements: OSMElement[], lat: number, lng: number): NearbyPlace[] {
  const found = new Map<string, NearbyPlace>();
  for (const element of elements) {
    const tags = element.tags || {};
    const category = categoryFor(tags);
    const name = tags.name || tags["name:en"] || tags.operator;
    const placeLat = element.lat ?? element.center?.lat;
    const placeLng = element.lon ?? element.center?.lon;
    if (!category || !name || placeLat === undefined || placeLng === undefined) continue;
    const distance = distanceMeters(lat, lng, placeLat, placeLng);
    if (distance > 10000) continue;
    const key = `${category}:${name.toLowerCase()}`;
    const previous = found.get(key);
    if (!previous || distance < previous.distance_m) found.set(key, { name, category, distance_m: distance });
  }
  return [...found.values()].sort((a, b) => a.distance_m - b.distance_m).slice(0, 10);
}

export async function getNearbyPlaces(lat: number, lng: number): Promise<NearbyPlace[]> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return [];
  const query = nearbyPlacesQuery(lat, lng);
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
        headers: { "User-Agent": "WaseemRealty/1.0 (+https://realestatewaseem.vercel.app)" },
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(14000),
      });
      if (!response.ok) continue;
      const result = await response.json() as { elements?: OSMElement[] };
      const places = parseNearbyPlaces(result.elements || [], lat, lng);
      if (places.length) return places;
    } catch {
      // Try the next public Overpass instance when this one is slow or unavailable.
    }
  }
  return [];
}
