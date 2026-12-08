"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type AgencySearchDockProps = {
  publicSlug: string;
  initialIntent: string;
  initialQuery: string;
  initialType: string;
  propertyTypes: readonly string[];
  minPrice?: string;
  maxPrice?: string;
  beds?: string;
};

export function AgencySearchDock({
  publicSlug,
  initialIntent,
  initialQuery,
  initialType,
  propertyTypes,
  minPrice = "",
  maxPrice = "",
  beds = "",
}: AgencySearchDockProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [intent, setIntent] = useState(initialIntent);
  const [query, setQuery] = useState(initialQuery);
  const [propertyType, setPropertyType] = useState(initialType);

  function buildUrl(nextIntent: string, nextQuery: string, nextType: string) {
    const params = new URLSearchParams();
    const trimmed = nextQuery.trim();
    if (trimmed) params.set("q", trimmed);
    if (nextIntent) params.set("intent", nextIntent);
    if (nextType) params.set("type", nextType);
    if (minPrice) params.set("min", minPrice);
    if (maxPrice) params.set("max", maxPrice);
    if (beds && beds !== "0") params.set("beds", beds);
    const qs = params.toString();
    return qs ? `/${encodeURIComponent(publicSlug)}?${qs}` : `/${encodeURIComponent(publicSlug)}`;
  }

  function applySearch(
    nextIntent: string,
    nextQuery: string,
    nextType: string,
    scrollToListings: boolean,
  ) {
    const href = buildUrl(nextIntent, nextQuery, nextType);
    startTransition(() => {
      router.push(href, { scroll: false });
    });
    if (scrollToListings) {
      document.getElementById("agency-listings-title")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applySearch(intent, query, propertyType, true);
  }

  function handleIntentChange(nextIntent: string) {
    setIntent(nextIntent);
    applySearch(nextIntent, query, propertyType, false);
  }

  function handleTypeChange(nextType: string) {
    setPropertyType(nextType);
    applySearch(intent, query, nextType, false);
  }

  return (
    <div className="nb-search-dock" id="property-search">
      <form className="nb-search-form" onSubmit={handleSubmit} role="search" aria-label="Search agency properties">
        <div className="nb-intent-pills" role="radiogroup" aria-label="Property intent">
          {[
            { value: "", label: "All" },
            { value: "sale", label: "Buy" },
            { value: "rent", label: "Rent" },
          ].map((opt) => (
            <label key={opt.label}>
              <input
                type="radio"
                name="intent"
                value={opt.value}
                checked={intent === opt.value}
                onChange={() => handleIntentChange(opt.value)}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>

        <label className="nb-search-field">
          <span>Location or Keyword</span>
          <input
            type="search"
            name="q"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search properties by title or location..."
            maxLength={100}
          />
        </label>

        <label className="nb-search-field">
          <span>Property Type</span>
          <select name="type" value={propertyType} onChange={(event) => handleTypeChange(event.target.value)}>
            <option value="">All types</option>
            {propertyTypes.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </label>

        <button type="submit" className="btn" disabled={isPending}>
          <svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ flexShrink: 0 }}
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <span>{isPending ? "Searching..." : "Search"}</span>
        </button>
      </form>
    </div>
  );
}
