import type { MetadataRoute } from "next";
import { SEO_CONFIG } from "./config";

const DISALLOWED_SITEMAP_PREFIXES = [
  "/dashboard",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/invite",
  "/no-access",
  "/account-status",
  "/demo",
  "/api/",
] as const;

export function isAllowedSitemapUrl(url: string): boolean {
  if (!url.startsWith(SEO_CONFIG.baseUrl)) return false;
  const path = url.slice(SEO_CONFIG.baseUrl.length) || "/";
  return !DISALLOWED_SITEMAP_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix));
}

export function normalizeSitemapEntries(entries: MetadataRoute.Sitemap): MetadataRoute.Sitemap {
  const byUrl = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const entry of entries) {
    if (!isAllowedSitemapUrl(entry.url)) continue;
    const existing = byUrl.get(entry.url);
    if (!existing) {
      byUrl.set(entry.url, entry);
      continue;
    }
    const existingPriority = existing.priority ?? 0;
    const nextPriority = entry.priority ?? 0;
    if (nextPriority > existingPriority) {
      byUrl.set(entry.url, entry);
    }
  }
  return [...byUrl.values()];
}
