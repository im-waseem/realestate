# NammaBhoomi — Indexation Policy

**Date:** 11 December 2026  
**Domain:** `https://nammabhoomi.in`  
**Purpose:** Define which URLs are indexable, non-indexable, redirected, or blocked for search engines.

---

## 1. Indexation Decision Matrix

| Route Pattern | Indexable? | Canonical URL | Robots Meta | Sitemap | Notes |
|---|---|---|---|---|---|
| `/` | ✅ Yes | `https://nammabhoomi.in/` | `index, follow` | ✅ | Homepage |
| `/properties` | ✅ Yes | `https://nammabhoomi.in/properties` | `index, follow` | ✅ | Unfiltered canonical |
| `/properties/buy` | ✅ Yes | `https://nammabhoomi.in/properties/buy` | `index, follow` | ✅ | Sale intent |
| `/properties/rent` | ✅ Yes | `https://nammabhoomi.in/properties/rent` | `index, follow` | ✅ | Rent intent |
| `/properties/lease` | ✅ Yes | `https://nammabhoomi.in/properties/lease` | `index, follow` | ✅ | Lease intent |
| `/properties/[city]` | ✅ Yes | `https://nammabhoomi.in/properties/[city]` | `index, follow` | ✅ | 9 Karnataka cities |
| `/properties?q=...` | ❌ No | Canonical → `/properties` | `noindex, follow` | ❌ | Filtered/search |
| `/properties?intent=...` | ❌ No | Canonical → `/properties/[buy\|rent\|lease]` | `noindex, follow` | ❌ | Intent filter |
| `/properties?type=...` | ❌ No | Canonical → `/properties` | `noindex, follow` | ❌ | Type filter |
| `/properties?page=2+` | ❌ No | Canonical → base URL | `noindex, follow` | ❌ | Pagination |
| `/features` | ✅ Yes | `https://nammabhoomi.in/features` | `index, follow` | ✅ | Feature overview |
| `/features/[slug]` | ✅ Yes | `https://nammabhoomi.in/features/[slug]` | `index, follow` | ✅ | 5 feature pages |
| `/register` | ✅ Yes | `https://nammabhoomi.in/register` | `index, follow` | ✅ | Agency registration |
| `/[agency-slug]` | ✅ Conditional | `https://nammabhoomi.in/[agency-slug]` | `index, follow` / `noindex, follow` | Conditional | Approved, active agencies with content |
| `/[agency-slug]?q=...` | ❌ No | Canonical → `/[agency-slug]` | `noindex, follow` | ❌ | Filtered agency catalog |
| `/[agency-slug]?page=2+` | ❌ No | Canonical → `/[agency-slug]` | `noindex, follow` | ❌ | Pagination |
| `/[agency-slug]/property/[propertyId]` | ✅ Conditional | `https://nammabhoomi.in/[agency-slug]/property/[propertyId]` | `index, follow` | Conditional | Published, publicly visible properties |
| `/guide` | ✅ Yes | `https://nammabhoomi.in/guide` | `index, follow` | ✅ | Guide index |
| `/guide/[slug]` | ✅ Yes | `https://nammabhoomi.in/guide/[slug]` | `index, follow` | ✅ | 21 articles |
| `/about` | ✅ Yes | `https://nammabhoomi.in/about` | `index, follow` | ✅ | Trust page |
| `/contact` | ✅ Yes | `https://nammabhoomi.in/contact` | `index, follow` | ✅ | Trust page |
| `/faq` | ✅ Yes | `https://nammabhoomi.in/faq` | `index, follow` | ✅ | Trust page |
| `/safety` | ✅ Yes | `https://nammabhoomi.in/safety` | `index, follow` | ✅ | Trust page |
| `/listing-policy` | ✅ Yes | `https://nammabhoomi.in/listing-policy` | `index, follow` | ✅ | Trust page |
| `/privacy-policy` | ✅ Yes | `https://nammabhoomi.in/privacy-policy` | `index, follow` | ✅ | Trust page |
| `/terms-and-conditions` | ✅ Yes | `https://nammabhoomi.in/terms-and-conditions` | `index, follow` | ✅ | Trust page |
| `/disclaimer` | ✅ Yes | `https://nammabhoomi.in/disclaimer` | `index, follow` | ✅ | Trust page |
| `/cookie-policy` | ✅ Yes | `https://nammabhoomi.in/cookie-policy` | `index, follow` | ✅ | Trust page |
| `/agency/[id]` | ❌ No (Redirect) | 308 → `/[agency-slug]` | N/A | ❌ | Legacy route |
| `/properties/[id]` | ❌ No (Redirect) | 308 → `/[agency-slug]/property/[id]` | N/A | ❌ | Legacy route |
| `/dashboard/**` | ❌ No | N/A | `noindex, nofollow` | ❌ | Private auth |
| `/login` | ❌ No | N/A | `noindex, nofollow` | ❌ | Auth |
| `/forgot-password` | ❌ No | N/A | `noindex, nofollow` | ❌ | Auth |
| `/reset-password` | ❌ No | N/A | `noindex, nofollow` | ❌ | Auth |
| `/invite/**` | ❌ No | N/A | `noindex, nofollow` | ❌ | Auth |
| `/no-access` | ❌ No | N/A | `noindex, nofollow` | ❌ | Auth |
| `/account-status` | ❌ No | N/A | `noindex, nofollow` | ❌ | Auth |
| `/demo` | ❌ No | N/A | `noindex, nofollow` | ❌ | Demo mode |
| `/api/**` | ❌ No | N/A | `noindex, nofollow` | ❌ | API endpoints |
| `/media/[name]` | ❌ No | N/A | N/A (image) | ❌ | Images (via image sitemap) |
| `/opengraph-image` | ❌ No | N/A | N/A (image) | ❌ | OG image |
| `/?unknown=param` | ❌ No | Canonical → `/` | `noindex, follow` | ❌ | Unknown params |

---

## 2. Conditional Indexation Rules

### 2.1 Agency Storefronts (`/[agency-slug]`)
**Indexable (`index, follow` + in sitemap) when:**
- Agency `status` = `approved` or `active`
- Agency `is_active` ≠ `false`
- **AND** (agency has ≥1 customer-visible published property **OR** agency has non-empty `description`)

**Non-indexable (`noindex, follow` + excluded from sitemap) when:**
- Agency `status` ≠ `approved`/`active` (pending, suspended, rejected)
- Agency `is_active` = `false`
- Agency has 0 customer-visible properties **AND** empty `description`

**Rationale:** Prevent thin/empty agency pages from diluting crawl budget and index quality.

### 2.2 Property Detail Pages (`/[agency-slug]/property/[propertyId]`)
**Indexable (`index, follow` + in sitemap) when:**
- Property `status` = `published`
- Property `publicly_visible` = `true`
- Property `intent` ∈ [`sale`, `rent`, `lease`]
- Agency `status` = `approved`/`active`
- Agency `is_active` ≠ `false`
- Property has valid `title` and `city`

**Non-indexable (404) when:**
- Any of the above conditions not met
- Property `status` ∈ [`draft`, `sold`, `rented`, `withdrawn`, `archived`]
- Property `publicly_visible` = `false`
- Agency not approved/active

**Rationale:** Only genuinely available, customer-facing listings enter the index.

### 2.3 Locality Pages (`/properties/[city]`)
**Always indexable** — 9 predefined Karnataka cities with unique content.
- If a city has 0 matching properties, page still renders with "no listings" message + guide links
- No `noindex` — pages have original intros, highlights, nearby areas, agency links

---

## 3. Canonical URL Rules

### 3.1 Canonical Domain
- **Primary:** `https://nammabhoomi.in` (non-www, HTTPS)
- **Redirect:** `www.nammabhoomi.in` → `https://nammabhoomi.in` (308 permanent)
- **All canonical tags, sitemap URLs, OG URLs, structured data URLs** use primary domain

### 3.2 Path Normalization
- Trailing slashes removed (except root `/`)
- Hash fragments stripped
- Lowercase for agency slugs (via `public_catalog_slug` or `agencySlug()`)
- URL encoding for special characters in slugs

### 3.3 Parameter Handling
| Parameter | Canonical Behavior |
|---|---|
| `q` (search) | Strip → canonical base path |
| `intent` | Strip → canonical base path (or `/properties/buy\|rent\|lease`) |
| `type` | Strip → canonical base path |
| `min`, `max` | Strip → canonical base path |
| `beds` | Strip → canonical base path |
| `sort` | Strip → canonical base path (default `newest`) |
| `page` | Strip → canonical base path (page 1) |
| `sent`, `message` | Strip → canonical base path |

**Implementation:** `lib/seo/canonical.ts` → `hasActiveListingFilters()` returns `true` for any active filter → `generateMetadata` sets `index: false` and canonical to base path.

---

## 4. Robots.txt Policy

**File:** `app/robots.ts`

### Allow (Public Discovery)
```
/*
/properties
/properties/
/features
/features/
/guide
/guide/
/register
/media/
/opengraph-image
/about
/contact
/faq
/safety
/listing-policy
/privacy-policy
/terms-and-conditions
/disclaimer
/cookie-policy
```

### Disallow (Private / Non-Public)
```
/dashboard
/login
/forgot-password
/reset-password
/invite
/no-access
/account-status
/demo
/api/
```

### Sitemap Reference
```
Sitemap: https://nammabhoomi.in/sitemap.xml
Host: https://nammabhoomi.in
```

**Note:** `robots.txt` is a crawling directive, not a security control. Private data protected by Supabase RLS and authentication.

---

## 5. Sitemap.xml Policy

**File:** `app/sitemap.ts` (dynamic, force-dynamic)

### Included URL Categories
1. **Core pages** — Homepage, properties, features, register, guide, trust pages
2. **Karnataka localities** — 9 city pages
3. **Feature pages** — 5 agency OS feature pages
4. **Trust pages** — 9 governance/trust pages
5. **Guide articles** — 21 articles (static params)
6. **Approved agencies** — Only those with listings or description
7. **Eligible properties** — Only published, publicly visible, with title+city

### Excluded from Sitemap
- Private routes (`/dashboard/**`, `/login`, etc.)
- Draft/sold/rented/withdrawn properties
- Pending/suspended/inactive agencies
- Thin agencies (0 listings + empty description)
- Filtered/paginated URLs
- API endpoints, auth pages, demo

### Sitemap Entry Properties
| Field | Value |
|---|---|
| `url` | Absolute canonical URL (`https://nammabhoomi.in/...`) |
| `lastModified` | Real timestamp: `publicly_visible_at` or `created_at` (properties), `approved_at` or `created_at` (agencies), fixed dates for static pages |
| `changeFrequency` | `weekly` (homepage, properties, agencies), `daily` (property listings), `monthly` (features, guide, trust), `yearly` (legal) |
| `priority` | 1.0 (homepage), 0.9 (properties), 0.85-0.7 (others) |
| `images` | Up to 3 property images (absolute URLs) for property entries |

### Large Sitemap Handling
- Current estimate: < 10,000 URLs (well under 50,000 limit)
- If exceeded: Partition by type (agencies.xml, properties.xml, static.xml) with sitemap index

---

## 6. HTTP Status Code Policy

| Scenario | Status Code | Behavior |
|---|---|---|
| Valid public page | 200 | Render page with content |
| Valid page with `noindex` | 200 | Render page + `robots: noindex` meta |
| Unknown agency slug | 404 | `notFound()` → `app/not-found.tsx` |
| Unknown property ID | 404 | `notFound()` → `app/not-found.tsx` |
| Legacy `/agency/[id]` | 308 | Permanent redirect to `/[agency-slug]` |
| Legacy `/properties/[id]` | 308 | Permanent redirect to `/[agency-slug]/property/[id]` |
| Private route (unauthenticated) | 302 | Redirect to `/login?next=...` |
| Private route (unauthorized) | 302 | Redirect to `/no-access` or `/dashboard` |
| Server error | 500 | `app/error.tsx` boundary |
| Deleted property (permanent) | 410 | If policy changes; currently 404 |

---

## 7. Content Quality Thresholds

### Minimum Content for Indexation
| Page Type | Minimum Requirements |
|---|---|
| Agency storefront | ≥1 published public property **OR** non-empty `description` |
| Property detail | `title` + `city` + `status=published` + `publicly_visible=true` |
| Locality page | Always (predefined 9 cities with unique content) |
| Guide article | Always (21 curated articles) |
| Feature page | Always (5 curated pages) |

### Thin Content Prevention
- Agencies with 0 listings + empty description → `noindex, follow` + excluded from sitemap
- Properties without title or city → excluded from sitemap
- Filtered/paginated URLs → `noindex, follow` + canonical to base

---

## 8. Internationalization (Future)

### Current
- Single language: English (India) — `en-IN`
- HTML lang: `en-IN`
- Kannada brand name in schema: `alternateName: "ನಮ್ಮ ಭೂಮი"`

### Planned (All-India Expansion)
| Market | Subdirectory | hreflang | Content Strategy |
|---|---|---|---|
| India (English) | `/` (default) | `en-IN` | Current |
| India (Hindi) | `/hi/` | `hi-IN` | Translated guide articles, UI |
| Karnataka (Kannada) | `/kn/` | `kn-IN` | Translated guide articles, UI |

**Implementation:** Next.js i18n routing with `middleware.ts` for locale detection, separate sitemaps per locale.

---

## 9. Monitoring & Auditing

### Monthly Checks
- [ ] Search Console → Indexing → Pages: Verify no unexpected "Excluded" or "Not indexed" patterns
- [ ] Search Console → Sitemaps: Confirm sitemap processed, no errors
- [ ] `site:nammabhoomi.in` search: Spot-check indexed URLs match policy
- [ ] Crawl stats: Verify crawl budget not wasted on disallowed paths

### Quarterly Audit
- [ ] Full crawl with Screaming Frog / Sitebulb
- [ ] Compare crawl results vs. indexation policy matrix
- [ ] Verify no new thin content indexed
- [ ] Check for parameter URLs accidentally indexed
- [ ] Validate canonical tags on sample pages

### Alert Conditions
- Sudden spike in "Excluded by noindex" pages
- New "Blocked by robots.txt" for allowed paths
- Sitemap processing errors
- Manual actions in Search Console

---

## 10. Change Management

### Adding New Indexable Routes
1. Add route to `app/sitemap.ts` with proper `lastModified`, `changeFrequency`, `priority`
2. Add `allow` rule to `app/robots.ts` if new path pattern
3. Implement `generateMetadata` with `buildPageMetadata` and proper canonical
4. Add structured data (JSON-LD) appropriate for page type
5. Add to `PUBLIC_TRUST_PATHS` if trust/governance page
6. Update this document

### Removing/Deprecating Routes
1. Implement 308 redirect to nearest relevant page (if replacement exists) or 404/410
2. Remove from `app/sitemap.ts`
3. Add `disallow` to `app/robots.ts` if needed
4. Update this document

### Modifying Indexation Rules
1. Update logic in `lib/seo/canonical.ts` (`hasActiveListingFilters`)
2. Update logic in `lib/seo/public-catalog.ts` (`getPublicSitemapRecords`)
3. Update metadata generation in relevant page files
4. Update this document
5. Test with `npm test -- tests/app/seo-routes.test.ts`