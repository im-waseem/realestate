# NammaBhoomi — SEO Architecture (`docs/seo-architecture.md`)

## 1. Reusable SEO Module Layout (`lib/seo/`)

| File | Responsibility |
| :--- | :--- |
| `lib/seo/config.ts` | Site name (`NammaBhoomi`), Kannada name (`ನಮ್ಮ ಭೂಮಿ`), tagline (`Your Agency. Your Properties. Your Digital Workspace.`), base URL (`https://nammabhoomi.in`), `en_IN` / `en-IN` locale, default OG image (`/opengraph-image`), verified social profile slots. |
| `lib/seo/canonical.ts` | `canonicalPath`, `absoluteUrl`, `agencyCanonicalPath`, `propertyCanonicalPath`, `hasActiveListingFilters`. |
| `lib/seo/metadata.ts` | `buildPageMetadata` helper generating consistent Next.js `Metadata` (`title`, `description`, `alternates.canonical`, `robots`, `openGraph`, `twitter`) with `DEMO_MODE` protection. |
| `lib/seo/keywords.ts` | Structured keyword clusters (Brand, Agency OS SaaS, Property Discovery, Karnataka Localities). |
| `lib/seo/structured-data.ts` | XSS-safe JSON-LD builders (`serializeJsonLd`, `wrapJsonLdGraph`, `Organization`, `WebSite`, `WebPage`, `BreadcrumbList`, `RealEstateAgent`, `RealEstateListing`, `Article`, `FAQPage`). |
| `lib/seo/localities.ts` | Curated Karnataka initial market definitions (9 cities/towns) and city-to-slug matching. |
| `lib/seo/features.ts` | Authentic, implemented feature page definitions for `/features/[slug]`. |
| `lib/seo/public-catalog.ts` | Privacy-preserving server query layer enforcing `agency.status IN ('approved','active')`, `agency.is_active = TRUE`, `property.status = 'published'`, `property.publicly_visible = TRUE`, `property.intent IN ('sale','rent','lease')`, rounded coordinates, and zero private owner/address fields. |
| `lib/seo/sitemap-utils.ts` | Sitemap URL allowlist filtering and deduplication (`normalizeSitemapEntries`, `isAllowedSitemapUrl`). |
| `lib/seo/agency-metadata.ts` | Shared dynamic `generateAgencyCatalogMetadata` helper for `/[slug]` and `/agency/[id]`. |

---

## 2. Metadata Templates

- **Root Layout (`app/layout.tsx`):**
  - `title.default`: `NammaBhoomi | Real Estate Platform & Agency Software`
  - `title.template`: `%s | NammaBhoomi`
  - `lang="en-IN"`
  - Default OG image: `/opengraph-image` (1200×630 generated PNG via `app/opengraph-image.tsx`)
- **Homepage (`app/page.tsx`):**
  - `title.absolute`: `NammaBhoomi | Real Estate Platform & Agency Software`
  - `H1`: `FIND YOUR PLACE. OWN YOUR FUTURE.`
- **Public Property Detail (`app/[slug]/property/[propertyId]/page.tsx`):**
  - Template: `{beds ? `${beds} BHK ` : ""}{type} for {Sale|Rent|Lease} in {locality}, {city} | NammaBhoomi`
  - OG image: `images[0]` (primary public property photo) with fallback to agency logo / default OG image.
- **Agency Storefront (`app/[slug]/page.tsx`):**
  - Template: `{agency.name} | Properties in {city, state} | NammaBhoomi`
  - OG image: `agency.logo_url` with fallback to default OG image.
- **Locality Pages (`app/properties/[id]/page.tsx`):**
  - Template: `Properties in {City} | {Segment} | NammaBhoomi`

---

## 3. Security & Tenant Isolation Boundaries

SEO strictly respects Supabase RLS and tenant isolation:
1. Public discovery (`lib/seo/public-catalog.ts`) projects an explicit public-safe column list (`id`, `title`, `intent`, `type`, `price`, `beds`, `baths`, `area`, `locality`, `city`, `description`, `amenities`, `images`, `floor_number`, `total_floors`, `car_parking`, `two_wheeler_parking`, `furnishing`, `age_years`, rounded `lat`/`lng`).
2. `owner_name`, `owner_phone`, `owner_email`, `address`, `rera_certificate_path`, `leads`, `property_deals`, and `loan_leads` are **never** queried or returned in public metadata, JSON-LD, sitemaps, or public pages.
3. Disabled (`is_active = FALSE`), pending, rejected, or suspended agencies and `draft`, `pending`, `sold`, `rented`, `withdrawn`, or `publicly_visible = FALSE` properties are excluded from public discovery, sitemaps, and public routes (`notFound()`).
