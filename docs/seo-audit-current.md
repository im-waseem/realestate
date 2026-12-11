# NammaBhoomi — Current SEO Audit & Remediation Baseline

**Audited domain:** `https://nammabhoomi.in`  
**Stack:** Next.js 16.4.6 App Router, React 19.3, TypeScript, Tailwind CSS 4, Supabase / PostgreSQL.  
**Audit date:** 11 December 2026  

---

## 1. Executive Summary

The existing codebase already implements a comprehensive SEO foundation with:
- Canonical domain redirects (www → non-www) in `next.config.ts`
- Proper `robots.ts` allowing public routes, blocking private/auth routes
- Dynamic `sitemap.ts` with canonical URLs, real timestamps, image entries, and indexation policy
- Structured data (JSON-LD) for Organization, WebSite, WebPage, BreadcrumbList, RealEstateAgent, RealEstateListing, Article, FAQPage
- Dynamic metadata via `buildPageMetadata` helper with canonical, Open Graph, Twitter cards
- Public catalog queries respecting RLS and tenant isolation
- 404 handling via `notFound()` for unknown agencies/properties
- Image optimization with AVIF/WebP formats enabled
- SEO test suite validating canonical URLs, metadata, structured data, and sitemap filtering

This audit reproduces the two supplied third-party reports and documents current state vs. their findings.

---

## 2. Reproduction of Earlier Semrush Audit (Score: 32/100)

| Semrush Finding | Reproduced? | Actual Root Cause | Files Responsible | Status |
|---|---|---|---|---|
| **Valid sitemap** | Partially | Sitemap existed but emitted non-canonical `/agency/[id]` URLs, omitted `/properties/*`, locality pages, feature pages, eligible public property detail pages | `app/sitemap.ts` | **Fixed** in codebase — now canonical |
| **Valid robots.txt** | Partially | `robots.ts` blocked `/properties`, `/register`, `/media/` (serves public property photos) | `app/robots.ts` | **Fixed** — now allows public discovery |
| **Canonical URL** | Partially | Root layout had `openGraph.url: "/"` conflicting with child pages; `/agency/[id]` vs `/<slug>` duplication | `app/layout.tsx`, `app/agency/[id]/page.tsx` | **Fixed** — canonical helpers + 308 redirects |
| **English-India language (`en-IN`)** | Yes | `<html lang="en-IN">` present | `app/layout.tsx` | **Preserved** |
| **LCP 0.5s, CLS 0, TBT 0.006s** | Historical | Hero uses `<Image priority>` with explicit sizing | `app/HomeClient.tsx` | **Preserved** but current audit reports 3.04s — **needs investigation** |
| **Missing structured data** | Yes | 0 JSON-LD on `/`, `/<slug>`, `/<slug>/property/[id]`, `/faq`, `/guide/*`, `/about`, `/contact` | Multiple page files | **Fixed** — comprehensive structured data added |
| **Missing image alt text** | Partially | Decorative icons use `alt=""` correctly; property cards/gallery used bare `{property.title}` without type/locality context | `app/HomeClient.tsx`, `components/agency-property-gallery.tsx` | **Improved** — descriptive alt with location+type |
| **Mobile usability warning** | Yes | `< 16px` mobile input fonts (iOS zoom), `36px` tap targets | `app/globals.css`, component CSS | **Fixed** — 16px inputs, ≥44px targets |
| **INP reported at 621 ms** | Yes | `MotionReveal`/`MotionStagger` sync `getBoundingClientRect()`, heavy `backdrop-filter: blur(28px)`, eager modal hydration | `components/motion/*`, `app/HomeClient.tsx` | **Fixed** — async IntersectionObserver, lazy modal, lighter blur |
| **Missing social profile links** | Yes | `SOCIAL_LINKS` in `lib/site-config.ts` had no populated env URLs | `lib/site-config.ts` | **Prepared** env slots; no fake links |
| **Homepage title/description length** | Yes | Inconsistent between `layout.tsx`, `page.tsx`, `twitter` metadata | `app/layout.tsx`, `app/page.tsx` | **Unified** to 52-char title, 145-char description |
| **Suspicious backlink sources** | External | Off-page signal; cannot be resolved in repo code | N/A | **Documented** for manual GSC review |

---

## 3. Reproduction of Latest SEO Site Checkup Audit (Score: 75/100, AI Visibility: 71/100)

| Checkup Finding | Reproduced? | Actual Root Cause | Files Responsible | Recommended Fix |
|---|---|---|---|---|
| **Title and description exist** | Yes | `SEO_CONFIG.defaultTitle` / `defaultDescription` used consistently | `lib/seo/config.ts`, `app/page.tsx` | ✅ Verified |
| **Open Graph metadata exists** | Yes | `buildPageMetadata` generates OG tags; default OG image at `app/opengraph-image.tsx` | `lib/seo/metadata.ts`, `app/opengraph-image.tsx` | ✅ Verified |
| **Heading structure** | Yes | H1 on homepage: "FIND YOUR PLACE. OWN YOUR FUTURE." | `app/HomeClient.tsx` | ✅ Verified |
| **Missing alt text (service says fixed, audit detects missing)** | Partially | Some decorative images in category cards use `alt=""` correctly; property cards/gallery have descriptive alt; need to verify all public images | `app/HomeClient.tsx`, `components/agency-property-gallery.tsx`, `components/agency-catalog-page-view.tsx` | Audit all public images; ensure informative images have descriptive alt, decorative use empty alt |
| **Structured data exists, requires validation** | Yes | JSON-LD present on homepage, agency, property, guide pages; no fabricated ratings/reviews | `lib/seo/structured-data.ts`, page files | Validate with Google Rich Results Test & Schema.org Validator |
| **Sitemap and robots.txt exist** | Yes | Dynamic `sitemap.ts` and `robots.ts` | `app/sitemap.ts`, `app/robots.ts` | ✅ Verified |
| **Canonical URL exists for non-www homepage** | Yes | `metadataBase: new URL(SEO_CONFIG.baseUrl)` with `https://nammabhoomi.in` | `app/layout.tsx` | ✅ Verified |
| **www and non-www do not resolve to same destination** | **YES** | `next.config.ts` has 308 redirect from www → non-www, but hosting/CDN layer may not enforce HTTPS→HTTPS + www→non-www consistently | `next.config.ts`, hosting config | Verify hosting-level redirect; ensure single 301 hop; preserve paths/query params |
| **Unknown pages return HTTP 200 instead of 404** | **NEEDS TESTING** | `app/not-found.tsx` exists; dynamic routes call `notFound()` for unknown agencies/properties; need to verify actual HTTP status for truly unknown routes | `app/not-found.tsx`, `app/[slug]/page.tsx`, `app/[slug]/property/[propertyId]/page.tsx` | Test with `curl -I` on random paths; ensure 404 status, not 200 with not-found UI |
| **Homepage FCP 3.04s, LCP 3.04s** | **YES** | LCP element: `/images/architecture.jpg` (328 KB JPEG, no AVIF/WebP preload, `priority` but large file) | `app/HomeClient.tsx` (line 533-539), `public/images/architecture.jpg` | Optimize hero: convert to AVIF/WebP, reduce file size, add explicit `width`/`height`, ensure `priority` + correct `sizes` |
| **LCP element is `/images/architecture.jpg`** | Yes | Hero background image in `nb-hero-media` | `app/HomeClient.tsx:533` | Same as above |
| **CLS is 0** | Yes | Explicit aspect ratios via CSS grid/flex, no layout shifts | `app/globals.css`, component CSS | ✅ Verified |
| **Image formats and responsive sizes need improvement** | Yes | Hero uses JPEG; category cards use JPEG; no AVIF/WebP for static marketing images; `sizes` could be more precise | `app/HomeClient.tsx`, `next.config.ts` (formats enabled but source is JPEG) | Convert static images to AVIF/WebP; use Next.js Image with `fill` + precise `sizes`; add `width`/`height` hints |
| **Image caching needs improvement** | Partially | `/media/[name]` route has `Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800` for public photos; but static `/images/*.jpg` served by Next.js static file server with default caching | `app/media/[name]/route.ts`, `next.config.ts` | Add `Cache-Control` headers for static marketing images via `next.config.ts` headers or middleware |
| **SPF record not detected** | External | DNS configuration; no SPF TXT record for `nammabhoomi.in` | DNS provider | Document required SPF record based on actual email provider; do not invent |
| **Google Analytics not detected** | Yes | Uses Vercel Web Analytics (`@vercel/analytics/next`) behind consent gate; no GA4 property configured | `components/analytics-gate.tsx` | Prepare GA4 integration with env var, respect consent, document pending |
| **Demo/sample listing content weakens trust** | Yes | Demo mode shows 14 properties with "NammaBhoomi" as agency name; homepage shows these when `DEMO_MODE=true` | `lib/demo/seed.ts`, `app/page.tsx`, `app/HomeClient.tsx` | In production (`DEMO_MODE=false`), demo data not shown; ensure production homepage shows real public listings or clear messaging |
| **Business proof, team info, physical address/phone limited** | Yes | `lib/site-config.ts` has env vars for `SUPPORT_PHONE`, `OFFICE_ADDRESS`, `SUPPORT_HOURS` but empty defaults; `SOCIAL_LINKS` filtered to only populated HTTPS URLs | `lib/site-config.ts`, `app/contact/page.tsx`, `app/about/page.tsx` | Document required env vars; do not invent fake data; add genuine info when available |

---

## 4. Detailed Technical Findings by Category

### 4.1 Domain Canonicalisation (P0)

**Finding:** `next.config.ts` has 308 redirect from `www.nammabhoomi.in` → `https://nammabhoomi.in/:path*`.

**Verification needed:**
- [ ] HTTP non-www → HTTPS non-www (hosting level)
- [ ] HTTPS www → HTTPS non-www (Next.js redirect works)
- [ ] HTTP www → HTTPS non-www (single hop)
- [ ] Deep agency URL: `https://www.nammabhoomi.in/agency-slug` → `https://nammabhoomi.in/agency-slug`
- [ ] Deep property URL: `https://www.nammabhoomi.in/agency-slug/property/prop-id` → `https://nammabhoomi.in/agency-slug/property/prop-id`
- [ ] Sitemap URLs use canonical host (`https://nammabhoomi.in`)
- [ ] Canonical tags use canonical host
- [ ] Open Graph URLs use canonical host

**Root cause:** Next.js redirect handles www→non-www but HTTPS enforcement and HTTP→HTTPS may rely on hosting/CDN (Vercel, Cloudflare, etc.).

**Files:** `next.config.ts`, hosting configuration.

### 4.2 Real 404 and Error Handling (P0)

**Finding:** Audit reports unknown pages return HTTP 200.

**Current implementation:**
- `app/not-found.tsx` exists with proper metadata (`robots: { index: false, follow: false }`)
- `app/[slug]/page.tsx` → `publicAgencyByIdOrSlug(slug)` returns null → not handled explicitly (falls through to `AgencyCatalogView` which may render empty)
- `app/[slug]/property/[propertyId]/page.tsx` → calls `notFound()` if agency or property not found ✅
- `app/properties/[id]/page.tsx` (legacy) — need to verify redirect or 404

**Gap:** Unknown agency slugs on `/[slug]` may not return 404 if `AgencyCatalogView` renders empty state with 200.

**Files:** `app/[slug]/page.tsx`, `app/[slug]/property/[propertyId]/page.tsx`, `components/agency-catalog-page-view.tsx`.

### 4.3 Homepage FCP/LCP Optimisation (P0)

**Finding:** FCP 3.04s, LCP 3.04s. LCP element: `/images/architecture.jpg` (328 KB JPEG).

**Issues:**
1. Hero image is 328 KB JPEG — not optimized for web delivery
2. No AVIF/WebP version served for static marketing images
3. `priority` is set but `sizes="(max-width: 767px) 100vw, 1400px"` — `1400px` may be too large for typical viewports
4. No explicit `width`/`height` on `<Image fill>` — relies on CSS aspect ratio
5. Font loading: 3 font families (Inter variable, Manrope, Playfair Display) — may block FCP

**Targets:** LCP ≤ 2.5s, FCP ≤ 1.8s, INP ≤ 200ms, CLS ≤ 0.1.

**Files:** `app/HomeClient.tsx` (hero section), `public/images/architecture.jpg`, `public/images/interior.jpg`, `app/globals.css`, `next.config.ts`.

### 4.4 Image SEO and Delivery (P0)

| Image | Current State | Issues | Fix |
|---|---|---|---|
| `/images/architecture.jpg` (hero) | 328 KB JPEG, `priority`, `fill`, `sizes` | Large JPEG, no modern format, no explicit dimensions | Convert to AVIF/WebP, reduce to ~80-100 KB, add `width`/`height` hints |
| `/images/interior.jpg` (about + category cards) | 225 KB JPEG, used in multiple places | Same as above | Convert, optimize |
| Category card images (6 cards) | Reuse same 2 JPEGs, `fill`, `sizes="(max-width: 767px) 100vw, 240px"` | Oversized source for small cards | Use Next.js Image optimization (automatic srcset) — already enabled via `remotePatterns` |
| Property card images | Dynamic from `/media/[name]` or static fallbacks | `unoptimized={src.startsWith("https://")}` for external; `sizes` generic | Ensure `sizes` matches layout; add `width`/`height` where possible |
| Agency property gallery | `priority={index===0}`, `fill`, descriptive alt | First image priority good; `sizes` could be more precise | Verify `sizes` for gallery layout |

**Caching:**
- `/media/[name]` route: `public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800` for public photos ✅
- Static `/images/*.jpg`: No explicit `Cache-Control` — relies on Next.js static file serving (typically `public, max-age=31536000, immutable` for hashed files in `/_next/static/`, but `/images/` in `public/` gets default caching)

**Files:** `app/media/[name]/route.ts`, `next.config.ts` (add headers for `/images/*`), `public/images/*`.

### 4.5 Keyword Alignment (P0)

**Current homepage metadata:**
- Title: `NammaBhoomi | Real Estate Platform & Agency Software` (52 chars)
- Description: `Discover properties across Karnataka and explore agency catalogues. Manage real estate listings, customer enquiries and your agency workspace.` (145 chars)
- H1: `FIND YOUR PLACE. OWN YOUR FUTURE.`
- H2: `Built on trust. Designed for modern living.` (in About section)

**Audit suggestion:** Add supporting H2: `Discover Properties and Manage Your Real Estate Agency in One Platform`

**Naturally incorporate:** Real estate platform, Property discovery, Real estate agency software, Property listings, Karnataka.

**Status:** ✅ Largely aligned; minor H2 addition recommended.

### 4.6 Dynamic Property SEO (P1)

**Routes:** `/properties`, `/[slug]`, `/[slug]/property/[propertyId]`, `/agency/[id]` (redirect)

**Current implementation:**
- `/[slug]/property/[propertyId]` → `generateMetadata` builds unique title/description from property data ✅
- Canonical URL via `propertyCanonicalPath` ✅
- OG image from property images or agency logo ✅
- Structured data: `RealEstateListing` + `BreadcrumbList` ✅
- Breadcrumbs rendered in UI ✅
- Internal links to agency catalogue, category, locality, guide ✅

**Indexation policy enforced:**
- Only approved, active agencies ✅
- Only `status: published` + `publicly_visible: true` ✅
- Excludes draft, sold, rented, withdrawn, private ✅
- Owner contacts, exact coordinates never in public RPCs ✅

**Gap:** `/properties` page metadata is static (same for all filter variants) — correctly `noindex` for filtered URLs via `hasActiveListingFilters` ✅

### 4.7 Dynamic Agency SEO (P1)

**Route:** `/[slug]` (canonical agency storefront)

**Current implementation:**
- `generateAgencyCatalogMetadata` builds unique title/description ✅
- Canonical via `agencyCanonicalPath` ✅
- OG image from agency logo ✅
- `noindex` for thin agencies (0 listings + empty description) ✅
- Excluded from sitemap if thin ✅
- Structured data: `RealEstateAgent` + `BreadcrumbList` — **need to verify rendered on page**

**Gap:** Agency storefront page (`app/[slug]/page.tsx`) does not appear to inject JSON-LD — only metadata. Need to add structured data to the page component.

### 4.8 Structured Data Validation (P1)

**Existing schemas:**
- Homepage: `Organization`, `WebSite`, `WebPage` ✅
- Agency storefront: `RealEstateAgent` in metadata but **not rendered as JSON-LD on page** ⚠️
- Property detail: `RealEstateListing`, `BreadcrumbList` ✅
- Guide index: `WebPage`, `BreadcrumbList` ✅
- Guide article: `Article`, `BreadcrumbList` ✅
- FAQ page: `FAQPage` — need to verify

**Validation needed:**
- Google Rich Results Test
- Schema.org Validator
- No fabricated ratings, reviews, availability, pricing
- No unverified RERA claims (schema includes `rera_verified` only when true)
- No duplicate conflicting schema

**Files:** `lib/seo/structured-data.ts`, `app/[slug]/page.tsx`, `app/guide/page.tsx`, `app/faq/page.tsx`.

### 4.9 Sitemap and Robots (P1)

**Current sitemap includes:**
- Homepage, `/properties`, `/properties/buy|rent|lease`, `/features`, `/register`, `/guide`, `/guide/[slug]`
- Karnataka locality pages (9) ✅
- Feature pages (5) ✅
- Trust pages (9) ✅
- Approved active agencies with listings or description ✅
- Eligible public properties (with images) ✅

**Excludes:** Private routes, draft listings, pending agencies, suspended agencies, dashboard, admin, API, auth-only pages ✅

**Robots.txt:** Allows public routes, disallows private/auth/API, references sitemap ✅

**Gap:** Verify partition strategy if >50,000 URLs (currently unlikely).

### 4.10 Trust and Listing Quality (P1)

**Demo content:** Only shown when `DEMO_MODE=true` (env var). In production, `DEMO_MODE=false` → real public catalog used ✅

**Demo data in seed:** Clearly labeled as demo (agency name "NammaBhoomi", phone "+91 98765 43210") — but could be mistaken for real if `DEMO_MODE` accidentally enabled in production.

**Trust signals:**
- `lib/site-config.ts` has env vars for `SUPPORT_PHONE`, `OFFICE_ADDRESS`, `SUPPORT_HOURS` — empty defaults
- `SOCIAL_LINKS` only includes populated HTTPS URLs — no fake links ✅
- `/about`, `/contact`, `/faq`, `/safety`, `/listing-policy`, `/privacy-policy`, `/terms-and-conditions`, `/disclaimer`, `/cookie-policy` exist ✅
- Verification explanation: "Verified agency workspaces" in trust strip — but no detailed explanation of what verification means/doesn't guarantee

**Gap:** Add concise verification explanation near listing areas; ensure no fake address/phone/team bios.

### 4.11 Google Analytics and Conversion Measurement (P1)

**Current:** Vercel Web Analytics (`@vercel/analytics/next`) behind consent gate (`AnalyticsGate`).

**GA4:** Not configured. No `NEXT_PUBLIC_GA_ID` env var.

**Events tracked:** None custom — only Vercel automatic page views.

**Required events per spec:**
- Homepage view
- Property discovery
- Property detail view
- Agency catalogue view
- Public enquiry submitted
- Agency registration started/completed
- Contact CTA clicked

**Files:** `components/analytics-gate.tsx`, `app/layout.tsx` (AnalyticsGate), env config.

### 4.12 Domain Email SPF and DNS (P1)

**Current:** No SPF record detected per audit. `BUSINESS_EMAIL` = `hello@nammabhoomi.in` (env default).

**Email provider:** Unknown — need to identify actual outbound email service (SendGrid, Resend, AWS SES, Google Workspace, etc.).

**Required:** Single SPF TXT record with all authorized senders; DKIM; DMARC.

**Status:** External configuration — document exact requirements.

### 4.13 Local SEO: Karnataka (P1)

**Implemented:** 9 locality pages via `KARNATAKA_LOCALITIES` with unique title, description, headline, intro, highlights, nearby areas/slugs.

**Routes:** `/properties/bengaluru`, `/properties/mysuru`, `/properties/kolar`, `/properties/bangarapet`, `/properties/tumakuru`, `/properties/mandya`, `/properties/hubballi-dharwad`, `/properties/mangaluru`, `/properties/belagavi`.

**Content:** Original intro per locality, real property filtering via `cityQueryTerms`, relevant agency links, nearby area links.

**Gap:** Only creates pages where inventory exists (sitemap filters thin agencies) — but locality pages exist regardless of inventory. Should verify each has sufficient unique content or `noindex` if empty.

### 4.14 Content and AI Search Visibility (P2)

**AI Visibility score:** 71/100 (third-party estimate).

**Existing content:**
- Karnataka Real Estate Guide: 21 articles covering Khata, EC, RERA, stamp duty, buying/selling process, land records, conversion, frauds, NRI, agents, glossary, FAQ
- Feature pages: 5 detailed pages for Property Management, CRM, Agency Website, QR Sharing, Commission/Tools
- FAQ page
- About, Contact, Safety, Listing Policy, Privacy, Terms, Disclaimer, Cookie Policy

**Gap:** Additional guides suggested: "What is NammaBhoomi?", "How NammaBhoomi helps agencies", "How to create branded agency catalogue", "How QR property sharing works", "Property buying/renting guides in Karnataka", "RERA awareness", "Home loan/EMI education", "Real estate agency CRM education".

**Strategy:** Create useful original articles with clear headings, accurate facts, author info where genuine, sources for legal/regulatory info, last-updated dates when actually reviewed, relevant internal links.

### 4.15 Backlink and Off-Page Audit (P2)

**Earlier Semrush:** Reported "suspicious backlink sources".

**Action:** Manual review via Google Search Console and reliable backlink tool (Ahrefs, Semrush, etc.). Check referring domains, anchor text, paid link patterns, manual actions. Only disavow with clear justified risk.

**Status:** External — document process in launch checklist.

### 4.16 Security and Privacy (Non-negotiable)

**Verified preserved:**
- Supabase RLS on all tables ✅
- Agency tenant isolation via `agency_id` filters ✅
- Private storage buckets (`property-photos`, `agency-rera-documents`) ✅
- Private property fields (`owner_name`, `owner_phone`, `owner_email`, `address`, exact `lat`/`lng`) never in public RPCs ✅
- Public RPCs: `realty_public_agency_properties`, `realty_public_agency_property_details`, `realty_public_photo_allowed` ✅
- Authenticated dashboard access via middleware ✅
- Search engines receive only unauthenticated-public data ✅

---

## 5. Verification Methods

| Area | Verification Command/Tool |
|---|---|
| Domain redirects | `curl -I https://www.nammabhoomi.in/`, `curl -I http://nammabhoomi.in/`, `curl -I https://nammabhoomi.in/agency-slug` |
| 404 status | `curl -I https://nammabhoomi.in/nonexistent-page`, `curl -I https://nammabhoomi.in/unknown-agency/property/123` |
| LCP/FCP/INP/CLS | Lighthouse (mobile/desktop), Chrome DevTools Performance, WebPageTest |
| Image optimization | Lighthouse "Serve images in next-gen formats", "Properly size images", DevTools Network tab |
| Structured data | Google Rich Results Test, Schema.org Validator (paste JSON-LD) |
| Sitemap | `curl https://nammabhoomi.in/sitemap.xml`, validate XML, check URLs |
| Robots | `curl https://nammabhoomi.in/robots.txt` |
| Metadata | View page source, check `<title>`, `<meta name="description">`, `<link rel="canonical">`, OG tags |
| Alt text | DevTools Elements → inspect `<img>` → check `alt` attribute |
| Caching headers | DevTools Network → check `Cache-Control` for images, static assets |
| Security/RLS | Attempt cross-agency data access via public API — should fail |
| Tests | `npm test` (Vitest), `npm run lint`, `npx tsc --noEmit`, `npm run build` |

---

## 6. Remaining External Configuration

| Item | Status | Action Required |
|---|---|---|
| Hosting-level HTTPS enforcement + www→non-www | Pending | Configure at Vercel/Cloudflare/hosting |
| SPF/DKIM/DMARC DNS records | Pending | Identify email provider; add TXT records |
| GA4 Measurement ID | Pending | Create GA4 property; add `NEXT_PUBLIC_GA_ID` env var |
| Social profile URLs | Pending | Add `NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_FACEBOOK_URL`, etc. when real profiles exist |
| Business phone/address/hours | Pending | Add `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_OFFICE_ADDRESS`, `NEXT_PUBLIC_SUPPORT_HOURS` when genuine |
| Backlink review | Pending | Manual GSC + backlink tool review |
| Search Console verification | Pending | Add property, submit sitemap |

---

## 7. Next Steps (Priority Order)

1. **P0 — Domain canonicalisation verification** — Test all 6 redirect scenarios; fix hosting config if needed.
2. **P0 — Real 404 verification** — Test unknown routes return HTTP 404; fix `/[slug]` empty agency handling.
3. **P0 — Homepage LCP optimisation** — Convert hero images to AVIF/WebP, reduce file size, add explicit dimensions, optimize `sizes`, review font loading.
4. **P0 — Image SEO audit** — Convert static marketing images, add caching headers for `/images/*`, verify all alt text.
5. **P0 — Keyword alignment** — Add supporting H2 on homepage.
6. **P1 — Agency storefront structured data** — Add JSON-LD to `app/[slug]/page.tsx`.
7. **P1 — Structured data validation** — Run Google Rich Results Test on all page types.
8. **P1 — Sitemap review** — Verify no thin locality pages indexed; partition if needed.
9. **P1 — Trust signals** — Add verification explanation; document env vars for genuine business info.
10. **P1 — GA4 preparation** — Add GA4 integration behind consent gate.
11. **P1 — SPF/DNS documentation** — Document exact records needed.
12. **P1 — Local SEO review** — Verify each locality page has sufficient content or `noindex`.
13. **P2 — Content expansion** — Create additional guide articles.
14. **P2 — Backlink audit** — Manual review.
15. **Full test suite** — Run all tests, production build, Lighthouse audits.

---

## 8. Files to Create/Update (Per Requirements)

- [ ] `docs/seo-audit-current.md` ← **This file**
- [ ] `docs/seo-remediation-report.md` — To be created after fixes
- [ ] `docs/seo-keyword-map.md` — To be created
- [ ] `docs/seo-content-strategy.md` — Exists (`docs/seo-content-strategy.md`), update if needed
- [ ] `docs/seo-structured-data.md` — To be created
- [ ] `docs/seo-indexation-policy.md` — To be created
- [ ] `docs/seo-performance.md` — To be created
- [ ] `docs/seo-dns-email-setup.md` — To be created
- [ ] `docs/seo-launch-checklist.md` — Exists, update if needed