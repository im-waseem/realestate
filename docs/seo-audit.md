# NammaBhoomi — Complete SEO Audit (`docs/seo-audit.md`)

**Audited domain:** `https://nammabhoomi.in`  
**Stack:** Next.js 16.4.6 App Router, React 19.3, TypeScript, Tailwind CSS 4, Supabase / PostgreSQL.  
**Audit date:** 11 December 2026  

---

## 1. Executive Summary

Before this implementation, NammaBhoomi had a solid baseline for static trust pages, an `en-IN` HTML declaration, an initial `robots.ts` and `sitemap.ts`, and fast initial LCP (`0.5s`, `CLS 0`). However, inspecting the actual codebase revealed critical technical SEO gaps:

1. **Public property discovery routes were gated behind agency login:** `app/properties/page.tsx` and `app/properties/[id]/page.tsx` called `requireAgencyUser()` and returned `robots: { index: false, follow: false }`, while `app/robots.ts` disallowed `/properties`, `/register`, and `/media/`. Meanwhile, `HomeClient`, `SiteFooter`, `AboutPage`, and `NotFound` linked public visitors to `/properties`.
2. **Sitemap/canonical mismatch & missing inventory:** `app/sitemap.ts` emitted non-canonical `/agency/[id]` URLs (while `generateMetadata` canonicalized to `/<slug>`), omitted `/properties`, `/properties/buy`, `/properties/rent`, `/properties/lease`, Karnataka locality pages, feature pages, and eligible public property detail pages (`/<slug>/property/[propertyId]`).
3. **Structured data was absent on public pages:** Only the auth-gated `/properties/[id]` page had JSON-LD. The homepage, agency storefronts (`/<slug>`), public property pages (`/<slug>/property/[propertyId]`), `/faq`, `/guide`, `/guide/[slug]`, `/about`, and `/contact` had no JSON-LD.
4. **Root layout metadata conflicts:** `app/layout.tsx` hardcoded `openGraph.url: "/"` and `twitter.title: "NammaBhoomi | Real Estate Marketplace"`, conflicting with child page metadata and omitting the Agency Operating System positioning.
5. **INP (621 ms) & Mobile Usability root causes identified in code:**
   - `app/HomeClient.tsx` hydrated a 1,083-line client tree with `PropertyDetailsDialog` bundled eagerly.
   - `MotionReveal` and `MotionStagger` synchronously called `node.getBoundingClientRect()` inside `useEffect` on mount and triggered `requestAnimationFrame` double re-renders.
   - `app/globals.css` applied heavy `backdrop-filter: blur(26px–28px)` on mobile drawers/headers and used `< 16px` input font sizes and `< 44px` tap targets on mobile breakpoints.

---

## 2. Independent Verification of Supplied Semrush Audit

| Semrush Finding | Verification Result in Codebase | Status & Action Taken |
| :--- | :--- | :--- |
| **Valid sitemap** | Confirmed `app/sitemap.ts` existed, but emitted non-canonical `/agency/[id]` and omitted `/properties/*` & public listings. | **Upgraded** to canonical `/<slug>`, `/<slug>/property/[propertyId]`, `/properties/*`, `/features/*`, `/properties/<city>`, and real `lastModified`. |
| **Valid robots.txt** | Confirmed `app/robots.ts` existed, but blocked `/properties`, `/register`, and `/media/` (which serves public property photos!). | **Fixed** to allow `/properties`, `/features`, `/guide`, `/register`, `/media/`, while disallowing `/dashboard`, `/login`, `/api/`, etc. |
| **Canonical URL** | Confirmed `/` and trust pages set `alternates.canonical`, but `/agency/[id]` conflicted with sitemap and OG `url: "/"` bled from root layout. | **Fixed** with `lib/seo/canonical.ts`, `lib/seo/metadata.ts`, 308 redirect from `/agency/[id]` -> `/<slug>`, and 308 redirect from `/properties/[id]` -> `/<slug>/property/[id]`. |
| **English-India language (`en-IN`)** | Confirmed `<html lang="en-IN">` in `app/layout.tsx`. | **Preserved**. |
| **LCP 0.5s, CLS 0, TBT 0.006s** | Confirmed hero uses Next.js `<Image priority sizes="...">` with explicit aspect/layout containers. | **Preserved**; added AVIF/WebP image format config and public photo caching in `/media/[name]`. |
| **Missing structured data** | Confirmed 0 JSON-LD scripts on `/`, `/<slug>`, `/<slug>/property/[propertyId]`, `/faq`, `/guide/*`, `/about`, `/contact`. | **Fixed** via `lib/seo/structured-data.ts` (`Organization`, `WebSite`, `WebPage`, `BreadcrumbList`, `RealEstateAgent`, `RealEstateListing`, `Article`, `FAQPage`). |
| **Missing image alt text** | Decorative icons/background images intentionally use `alt=""`; property cards & gallery used bare `{property.title}` without type/locality context. | **Improved** `PropertyCard`, `HomeClient`, `AgencyPropertyGallery`, and `PropertyDetailsDialog` with descriptive location + type alt text. |
| **Mobile usability warning** | Confirmed `< 16px` mobile input fonts (causing iOS zoom) and `36px` tap targets on mobile pills/buttons/links. | **Fixed** in `app/globals.css` and `components/property-market.module.css` (`16px` mobile inputs, `>= 44px` touch targets, `overflow-x: clip`). |
| **INP reported at 621 ms** | Confirmed `MotionReveal`/`MotionStagger` synchronous `getBoundingClientRect()` reflows, heavy mobile `backdrop-filter: blur(28px)`, and eager modal hydration. | **Fixed** via async `IntersectionObserver`, `next/dynamic` lazy modal loading, `touch-action: manipulation`, and lighter mobile blur. |
| **Missing social profile links** | Confirmed `SOCIAL_LINKS` in `lib/site-config.ts` had no populated env URLs yet (and lacked Facebook slot). | **Prepared** `Instagram`, `Facebook`, `LinkedIn`, `YouTube`, `X` env slots; no fake links added. |
| **Homepage title & description length** | Confirmed title/description were inconsistent between `layout.tsx`, `page.tsx`, and `twitter` metadata. | **Unified** to `NammaBhoomi \| Real Estate Platform & Agency Software` (52 chars) and 145-char description. |
| **Suspicious backlink sources** | External off-page signal; cannot be resolved solely in repo code. | **Documented** in `docs/seo-launch-checklist.md` (manual GSC inspection; do not auto-disavow without manual action or clear spam scheme). |

---

## 3. Route Inventory & Indexation Policy

### Indexable Public Routes
- `/` — Homepage (Property Discovery + Agency OS positioning)
- `/properties` — Public Property Discovery (unfiltered canonical; filtered/sorted/paginated query URLs are `noindex, follow`)
- `/properties/buy` — Properties for Sale in Karnataka
- `/properties/rent` — Properties for Rent in Karnataka
- `/properties/lease` — Properties for Lease in Karnataka
- `/properties/[city]` — Karnataka Locality Discovery (`bengaluru`, `mysuru`, `kolar`, `bangarapet`, `tumakuru`, `mandya`, `hubballi-dharwad`, `mangaluru`, `belagavi`)
- `/features` & `/features/[slug]` — Agency Operating System feature pages (`property-management`, `real-estate-crm`, `agency-website`, `qr-property-sharing`, `commission-management`, `real-estate-tools`)
- `/register` — Real Estate Agency Registration landing page
- `/[slug]` — Approved, active, non-thin Agency Storefronts (canonical)
- `/[slug]/property/[propertyId]` — Eligible customer-visible, published property detail pages
- `/guide` & `/guide/[slug]` — Karnataka Real Estate Guide & articles
- `/about`, `/contact`, `/faq`, `/safety`, `/listing-policy`, `/privacy-policy`, `/terms-and-conditions`, `/disclaimer`, `/cookie-policy` — Trust & governance pages

### Non-Indexable / Redirected / Private Routes
- `/agency/[id]` — 308 permanent redirect to canonical `/[slug]` when agency exists (`noindex` fallback otherwise)
- `/properties/[id]` (property ID) — 308 permanent redirect to canonical `/[slug]/property/[propertyId]` for public listings; `noindex, follow: false` & auth-gated for private agency properties
- `/dashboard/**` — Private authenticated workspace (`noindex, nofollow` + `robots.txt` Disallow + Supabase Auth + RLS)
- `/login`, `/forgot-password`, `/reset-password`, `/invite/**`, `/no-access`, `/account-status`, `/demo` — `noindex, nofollow` + `robots.txt` Disallow
- `/api/**` — Internal API endpoints (`robots.txt` Disallow)

---

## 4. Duplicate & Thin Content Risks Mitigated

1. **Duplicate agency URLs (`/agency/[id]` vs `/[slug]`):** Resolved via canonical URLs + 308 `permanentRedirect` to `/[slug]`.
2. **Duplicate property URLs (`/properties/[id]` vs `/[slug]/property/[propertyId]`):** Resolved via 308 `permanentRedirect` to `/[slug]/property/[propertyId]`.
3. **Unlimited filter URL combinations:** Query variants (`?q=`, `?intent=`, `?type=`, `?min=`, `?max=`, `?beds=`, `?sort=`, `?page=2+`) on `/properties*` and `/[slug]` set `robots: { index: false, follow: true }` and canonicalize to the clean base path.
4. **www vs non-www:** Configured 308 permanent host redirect in `next.config.ts` from `www.nammabhoomi.in` to `https://nammabhoomi.in`.
5. **Thin / empty agency storefronts:** Agencies with `0` customer-visible listings and empty `description` are set to `noindex, follow` and excluded from `sitemap.xml`.
6. **Sold / rented / withdrawn / private listings:** Database triggers and public RPCs hide closed/unpublished listings and return 404 (`notFound()`), ensuring stale listings are not left indexed.
