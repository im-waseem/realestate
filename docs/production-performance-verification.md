# NammaBhoomi — Phase 2: Production Performance Verification

**Verification Date:** 2026-12-25  
**Target Production Host:** `https://nammabhoomi.in` (Vercel)  
**Repository State:** Phase 1 local optimizations (`18` modified/new files in working tree) are **not yet committed/pushed to `origin/main`**, so the currently deployed Vercel application reflects pre-optimization code.

---

## 1. Environment & Infrastructure Topology (Measured Live)

| Layer | Observed Production Value | Evidence |
| --- | --- | --- |
| **Vercel Edge POP** | `bom1` (Mumbai, India) | HTTP response header `x-vercel-id: bom1::iad1::...` |
| **Vercel Function Region** | **`iad1` (Washington, D.C. / US East)** | HTTP response header `x-vercel-id: bom1::iad1::...` |
| **Supabase Project Host** | `konalslsrspiavybodvx.supabase.co` | Health response `cf-ray: ...-MAA` (Chennai, India edge -> South Asia/APAC origin) |
| **Storefront Cache Policy** | `private, no-cache, no-store, max-age=0, must-revalidate` (`x-vercel-cache: MISS`) | Live HTTP headers on `GET /urbannest-realty-demo` |

### Critical Region-Mismatch Discovery
Client traffic enters Vercel Edge at **`bom1` (Mumbai)**, crosses the globe to execute Next.js App Router SSR in **`iad1` (US East)**, crosses back to Supabase in South Asia for every sequential database/auth query, and returns to **`bom1`**. Any un-parallelized query waterfall multiplies this ~200–250ms cross-region RTT per sequential step.

---

## 2. Production Verification Status by Route Scope

### Blocker Summary for Authenticated Dashboard Routes (Sections 1 & 2)
Two prerequisites currently prevent capturing valid post-optimization authenticated dashboard timings on `https://nammabhoomi.in`:
1. **Un-deployed Changes:** The Phase 1 optimizations (`proxy.ts` query removal, `React.cache(currentUser)`, on-demand `/dashboard` view rendering, `unstable_cache` for global flags, `SELECT *` trimming, dynamic `jsPDF`/`jsQR`) are local uncommitted changes and have not been deployed to Vercel yet.
2. **Authentication Requirement:** No authorized test agency session is signed into `https://nammabhoomi.in` in the browser (`chrome-devtools-mcp` currently has no active dashboard session). Unauthenticated requests return `307` redirects to `/login`, which are explicitly excluded from this verification per requirements.

| Route | Route Notes | Production Status |
| --- | --- | --- |
| `/dashboard` | Main Agency Overview + hash sections | **Pending** deployment + authorized test login |
| `/dashboard/properties` | Dedicated property inventory route | **Pending** deployment + authorized test login |
| `/dashboard/leads` | Note: Standalone `/dashboard/leads` route does not exist; enquiries are served at `/dashboard?view=leads#leads` and `/dashboard/leads/new` | **Pending** deployment + authorized test login |
| `/dashboard/ai` | AI Studio Overview | **Pending** deployment + authorized test login |
| `/dashboard/marketing/qr-poster` | QR Poster Designer | **Pending** deployment + authorized test login |
| `/urbannest-realty-demo` | Public agency storefront (unauthenticated) | **Measured Live (6 runs + Chrome DevTools Trace)** |

---

## 3. Public Storefront Investigation (`/urbannest-realty-demo`)

### A. Live HTTP Multi-Run Timing (6 Sequential Uncached Requests to `https://nammabhoomi.in/urbannest-realty-demo`)

| Run | Status | Total Duration | HTML Payload | `x-vercel-id` | `x-vercel-cache` |
| --- | --- | --- | --- | --- | --- |
| 1 | `200` | **6,148 ms** | 87,714 bytes | `bom1::iad1::mgtrx-...` | `MISS` |
| 2 | `200` | 3,528 ms | 87,714 bytes | `bom1::iad1::2djg9-...` | `MISS` |
| 3 | `200` | 2,039 ms | 87,714 bytes | `bom1::iad1::gvw6q-...` | `MISS` |
| 4 | `200` | 2,743 ms | 87,714 bytes | `bom1::iad1::k9lpk-...` | `MISS` |
| 5 | `200` | 3,136 ms | 87,714 bytes | `bom1::iad1::n7mmz-...` | `MISS` |
| 6 | `200` | 2,315 ms | 87,714 bytes | `bom1::iad1::5tsbl-...` | `MISS` |

- **Median (Run 5 of 6 sorted `[2039, 2315, 2743, 3136, 3528, 6148]`):** `3,136 ms` (middle-pair average: `2,940 ms`)
- **p95 (6-sample):** `6,148 ms`

### B. Chrome DevTools Performance Trace & Network Profiling (`https://nammabhoomi.in/urbannest-realty-demo`)

- **Performance Trace (`NAVIGATION_0`, 1x CPU, no network throttling):**
  - **LCP:** **`4,076 ms`** (`TTFB`: `170 ms`, **`Load delay`: `3,814 ms`**, `Load duration`: `0.6 ms`, `Render delay`: `91 ms`)
  - **CLS:** **`0.00`**
  - **INP:** Not captured (no interactive user input trace recorded on storefront)
- **Navigation Timing & Resource Summary (`list_network_requests` + `performance` API):**
  - **DOM Interactive:** `5,998 ms`
  - **First Paint / FCP (initial un-traced navigation):** `6,112 ms` (`loadEventEnd`: `6,199 ms`)
  - **Network Requests:** `33` resource requests (`34` total including document) — **`997 KB`** total transferred
  - **Slowest Client Requests (Background Prefetches & Assets):**
    1. `GET /urbannest-realty-demo/contact?_rsc=PtuHyfgyuWThM-0L`: **`2,321 ms`** (eager `_rsc` prefetch!)
    2. `GET /urbannest-realty-demo/about?_rsc=PtuHyfgyuWThM-0L`: **`1,649 ms`** (eager `_rsc` prefetch!)
    3. `GET /urbannest-realty-demo/contact?_rsc=fiKHtXimFL41cXRh`: `1,191 ms` (duplicate `_rsc` token prefetch!)
    4. `GET /urbannest-realty-demo/properties?_rsc=PtuHyfgyuWThM-0L`: `992 ms` (eager `_rsc` prefetch!)
    5. `GET /cookie-policy?_rsc=PtuHyfgyuWThM-0L`: `587 ms` (prefetched twice!)
    6. `GET /images/architecture.jpg`: `467 ms`, **`329,045 bytes` (`321 KB`)** served directly without Next.js `<Image>` AVIF/WebP optimization.

### C. Storefront Root Causes Supported by Code Inspection
Inspecting `app/[slug]/page.tsx`, `lib/seo/agency-metadata.ts`, `lib/public-agency.ts`, `lib/agency-website/viewer.ts`, and `lib/agency-website/data.ts` reveals why every storefront hit takes ~2.0s–3.5s warm and spawns multi-second background prefetches:

1. **Duplicate Un-Memoized SSR Work Between `generateMetadata()` and `AgencySlugPage()`**:
   - `generateAgencyCatalogMetadata(slug, query)` calls `publicAgencyByIdOrSlug(slug)` AND `getPublicAgencyProperties({ ..., limit: 1 })`.
   - Immediately afterward, `AgencySlugPage` calls `publicAgencyByIdOrSlug(slug)` **again**, `resolveWebsitePageContext()` (calling `currentUser()`), and `getPublicAgencyProperties({ ..., limit: 50 })` **again** — neither `publicAgencyByIdOrSlug` nor `getPublicAgencyProperties` uses `React.cache()`.
2. **Sequential Fallbacks & Duplicate Agency Checks Inside Storefront Queries**:
   - `publicAgencyByIdOrSlug("urbannest-realty-demo")` first queries `agencies` by `.eq("id", normalizedKey)` (which misses because the input is a slug, paying a full US-to-India RTT!), and only then queries `.eq("public_catalog_slug", lower)`, followed sequentially by `loadAgencyWebsiteConfig()`.
   - `getPublicAgencyProperties()` runs its own redundant `agencies` check (`select("id,status,is_active")`) even though the caller already validated `agency`, and even when `limit: 1` is passed from `generateMetadata()`, fetches up to `500` rows of `properties` (including `description` & `amenities`).
3. **Zero HTTP/Edge Caching (`export const dynamic = "force-dynamic"`) + Background `_rsc` Prefetch Storm**:
   - Setting `force-dynamic` plus `resolveWebsitePageContext` reading session cookies forces `cache-control: private, no-store` (`x-vercel-cache: MISS`), preventing Vercel edge caching on `bom1`.
   - Navigation `<Link>` elements across the storefront trigger 8 background `_rsc` requests (`/properties`, `/about`, `/contact`, `/cookie-policy`, twice each), each re-running full Supabase SSR round-trips on `iad1`.

---

## 4. Before / After Summary (Dev vs. Local Production vs. Deployed Production)

| Environment | Context / Measurement | Observed Result |
| --- | --- | --- |
| **Local Dev (Pre-Optimization)** | `GET /dashboard?toast=login` (warm `200 OK`) | `9.9s` (`proxy.ts: 1,881ms`, `application-code: 7.9s`) |
| **Local Dev (Pre-Optimization)** | `GET /dashboard/properties` (warm `200 OK`) | `4.8s` (`proxy.ts: 1,422ms`, `application-code: 3.3s`) |
| **Local Production Build (Post-Opt)** | Client JS bundle footprint (`next build`) | `/dashboard`: `402 KB` -> **`276 KB` (-31.3%)**; `/dashboard/marketing/qr-poster`: `699 KB` -> **`293 KB` (-58.1%)** |
| **Deployed Vercel (Pre-Opt)** | `GET /urbannest-realty-demo` (6-run live) | Median **`3,136 ms`**, p95 **`6,148 ms`**, LCP **`4,076 ms`** |
| **Deployed Vercel (Post-Opt Dashboard)** | `/dashboard`, `/dashboard/properties`, `/dashboard/ai`, `/dashboard/marketing/qr-poster`, `/dashboard?view=leads#leads` | **Blocked — requires deploying local commit & signing into test agency account** |

---

## 5. Recommended Next Optimizations (Ordered by Impact)

1. **Pin Vercel Function Region to India (`bom1`) / Singapore (`sin1`) (`High Impact — Estimated -1,000ms to -2,000ms per SSR request`)**
   - Currently `x-vercel-id` shows `bom1::iad1`: serverless functions run in **US East (`iad1`)** while users (`bom1`) and Supabase (`MAA` / South Asia) are in India/APAC. Setting Vercel Project Function Region to **`bom1` (Mumbai)** or **`sin1` (Singapore)** (matching Supabase's primary region) eliminates cross-ocean RTT on every Supabase & Auth request without touching application code.
2. **Deploy Local Phase 1 Dashboard Optimizations to Vercel (`High Impact`)**
   - Push the verified local changes (`proxy.ts` query removal, `React.cache(currentUser)`, on-demand `/dashboard` views, global flag caching, column projections, dynamic `jsPDF`/`jsQR`) so Vercel runs the optimized code, then execute the 5-run authenticated benchmark on all 5 routes.
3. **Deduplicate & Cache Public Agency Storefronts (`/[slug]` & subroutes) (`High Impact`)**
   - Wrap `publicAgencyByIdOrSlug()`, `getPublicAgencyProperties()`, `getPublicAgencyTeam()`, and `getPublicAgencyServices()` in `React.cache()` so `generateMetadata()` and `AgencySlugPage` share one query pass.
   - Check `UUID` regex before querying `agencies.eq("id", ...)` so slug routes (`urbannest-realty-demo`) do not waste a sequential RTT on an impossible UUID lookup.
   - Add a lightweight `hasAgencyPublishedProperties(agencyId)` (`select("id", { count: "exact", head: true })`) for `generateAgencyCatalogMetadata` instead of fetching up to 500 full property rows.
   - Move staff preview detection (`resolveWebsitePageContext`) behind an explicit `?previewTemplate=...` param so normal public visitors get clean ISR (`revalidate = 60` + `revalidatePath` on publish/unpublish) and Vercel `bom1` CDN caching instead of `force-dynamic` + `no-store`.
4. **Stop Background Storefront `_rsc` Prefetch Storm & Optimize `/images/architecture.jpg` (`Medium Impact`)**
   - Set `prefetch={false}` on secondary storefront footer/nav `<Link>` elements and convert `architecture.jpg` (`329 KB`) rendering to Next.js `<Image>` / compressed WebP.

---

## 6. Redis Assessment

**Redis is NOT justified.**
- Authenticated dashboard tables remain small per tenant (`30`-record trigger cap on core CRM tables), and Overview KPIs run in a single SQL RPC.
- The `~2–6s` latencies measured in production on `nammabhoomi.in` stem from **Vercel `iad1` <-> South Asia Supabase cross-region RTT**, **un-memoized duplicate calls between `generateMetadata` and `Page`**, **un-cached `force-dynamic` public storefront routes**, and **eager `_rsc` prefetches** — all solvable directly via Vercel region alignment, `React.cache()`, and Next.js ISR/revalidation tags with zero external infrastructure cost.
