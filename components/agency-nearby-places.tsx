"use client";

import { useEffect, useMemo, useState } from "react";
import type { NearbyPlace, NearbyPlaceCategory } from "@/lib/db";
import { UiIcon, type UiIconName } from "@/components/ui-icon";
import styles from "./agency-property-detail.module.css";

const filters: { label: string; category: NearbyPlaceCategory | "all"; icon: UiIconName }[] = [
  { label: "All nearby", category: "all", icon: "map" },
  { label: "Railway", category: "railway", icon: "train" },
  { label: "Metro", category: "metro", icon: "metro" },
  { label: "Bus stops", category: "bus", icon: "bus" },
  { label: "Parks", category: "park", icon: "park" },
  { label: "Schools", category: "school", icon: "school" },
  { label: "Hospitals", category: "hospital", icon: "hospital" },
  { label: "Markets", category: "market", icon: "market" },
];

function distanceLabel(distance: number) {
  return distance < 1000 ? `${distance} m` : `${(distance / 1000).toFixed(1)} km`;
}

export function AgencyNearbyPlaces({ places, locality, city, postalCode, lat, lng }: { places: NearbyPlace[]; locality: string; city: string; postalCode: string; lat: number; lng: number }) {
  const [filter, setFilter] = useState<NearbyPlaceCategory | "all">("all");
  const [livePlaces, setLivePlaces] = useState(places.slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  useEffect(() => {
    if (places.length || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
    const controller = new AbortController();
    queueMicrotask(() => setLoading(true));
    void (async () => {
      try {
        const response = await fetch(`/api/property-nearby?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]) });
        const result = await response.json() as { places?: NearbyPlace[]; error?: string };
        if (!response.ok) throw new Error(result.error || "Nearby search failed.");
        setLivePlaces((result.places || []).slice(0, 10));
        setLookupMessage(result.places?.length ? "" : "No named nearby places were found for this map point.");
      } catch {
        if (controller.signal.aborted) return;
        setLookupMessage("Nearby places could not load right now. Please try again shortly.");
      } finally {
        setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [places, lat, lng]);
  const latestPlaces = useMemo(() => (places.length ? places : livePlaces).slice(0, 10), [places, livePlaces]);
  const visible = useMemo(() => latestPlaces.filter(place => filter === "all" || place.category === filter), [latestPlaces, filter]);
  const selectedFilter = filters.find(item => item.category === filter);
  return <section className={styles.nearby} aria-labelledby="nearby-title">
    <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>THE NEIGHBOURHOOD</p><h2 id="nearby-title">Around this property</h2></div><span className={styles.nearbyCount}>{latestPlaces.length} places</span></div>
    <p className={styles.nearbySubtitle}>{[locality, city, postalCode].filter(Boolean).join(", ")} <span>· Nearby distances are approximate</span></p>
    <div className={styles.nearbyFilters} role="group" aria-label="Filter nearby places">
      {filters.map(item => <button type="button" key={item.category} className={filter === item.category ? styles.filterActive : ""} aria-pressed={filter === item.category} onClick={() => setFilter(item.category)}><span aria-hidden="true"><UiIcon name={item.icon} size={14} /></span>{item.label}</button>)}
    </div>
    {visible.length ? <ul className={styles.nearbyList}>{visible.map((place, index) => <li key={`${place.category}-${place.name}-${index}`}>
      <span className={styles.nearbyIcon} aria-hidden="true"><UiIcon name={filters.find(item => item.category === place.category)?.icon || "map"} size={15} /></span>
      <span className={styles.nearbyName}><strong>{place.name}</strong><small>{filters.find(item => item.category === place.category)?.label.replace(/s$/, "")}</small></span>
      <span className={styles.distance}>{distanceLabel(place.distance_m)}</span>
    </li>)}</ul> : <div className={styles.nearbyEmpty}>{latestPlaces.length ? `No ${selectedFilter?.label.toLowerCase()} found in the 10 closest places.` : loading ? "Finding the 10 closest places…" : lookupMessage || "Nearby places are temporarily unavailable for this map point. Please check back soon."}</div>}
    <a className={styles.mapLink} href={`https://www.openstreetmap.org/search?query=${encodeURIComponent([locality, city, postalCode].filter(Boolean).join(", "))}`} target="_blank" rel="noreferrer">Explore this area on OpenStreetMap ↗</a>
    <small className={styles.attribution}>Place data © OpenStreetMap contributors</small>
  </section>;
}
