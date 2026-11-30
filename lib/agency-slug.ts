export function agencySlug(name: string) {
  const normalized = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const withoutAgency = normalized.replace(/\s+agency\s*$/i, "");
  return withoutAgency.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "agency";
}
