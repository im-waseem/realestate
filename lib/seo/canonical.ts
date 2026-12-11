import { agencySlug } from "@/lib/agency-slug";
import { SEO_CONFIG } from "./config";

/**
 * Normalize a relative route path (leading slash, no trailing slash except `/`, no hash).
 */
export function canonicalPath(path: string): string {
  const clean = path.split("#")[0]?.trim() || "/";
  const withSlash = clean.startsWith("/") ? clean : `/${clean}`;
  if (withSlash.length > 1 && withSlash.endsWith("/")) {
    return withSlash.slice(0, -1);
  }
  return withSlash;
}

/**
 * Resolve an absolute canonical URL on the configured primary domain.
 */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = canonicalPath(path);
  return normalized === "/" ? SEO_CONFIG.baseUrl : `${SEO_CONFIG.baseUrl}${normalized}`;
}

/**
 * Compute the single preferred canonical path for a public agency storefront.
 */
export function agencyCanonicalPath(agency: {
  id?: string;
  name: string;
  public_catalog_slug?: string | null;
}): string {
  const slug = (agency.public_catalog_slug || "").trim() || agencySlug(agency.name);
  return `/${encodeURIComponent(slug)}`;
}

/**
 * Compute the single preferred canonical path for a public property detail page.
 */
export function propertyCanonicalPath(
  agency: { id?: string; name: string; public_catalog_slug?: string | null },
  propertyId: string,
): string {
  return `${agencyCanonicalPath(agency)}/property/${encodeURIComponent(propertyId)}`;
}

const NON_CANONICAL_FILTER_KEYS = ["q", "intent", "type", "min", "max", "beds", "sort", "page"] as const;

/**
 * Determine whether a listing query has active filters, sorting, or pagination
 * that should not be indexed as duplicate URLs.
 */
export function hasActiveListingFilters(query: Record<string, string | undefined>): boolean {
  return NON_CANONICAL_FILTER_KEYS.some((key) => {
    const val = query[key]?.trim();
    if (!val) return false;
    if (key === "page" && val === "1") return false;
    if (key === "beds" && val === "0") return false;
    if (key === "sort" && val === "newest") return false;
    return true;
  });
}
