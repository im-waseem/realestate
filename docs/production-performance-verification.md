# NammaBhoomi — Phase 2: Production Performance Verification

**Verification Date:** 2026-12-25  
**Target Production Host:** `https://nammabhoomi.in` (Vercel)  
**Authenticated Test Account:** `Test Agency Admin` (`test@nammabhoomi.in`)  
**Verified Commits:** `7b8555c` (Phase 1 performance pass + production schema projection `#441` fix) + timezone hydration `#418` fix in this branch

---

## 1. Environment & Test Methodology

### Infrastructure Topology (Measured Live)

| Layer | Observed Production Value | Evidence |
| --- | --- | --- |
| **Vercel Edge POP** | `bom1` (Mumbai, India) | HTTP response header `x-vercel-id: bom1::iad1::...` |
| **Vercel Function Region** | **`iad1` (Washington, D.C. / US East)** | HTTP response header `x-vercel-id: bom1::iad1::...` |
| **Supabase Project Host** | `konalslsrspiavybodvx.supabase.co` | Health response `cf-ray: ...-MAA` (Chennai, India Cloudflare edge) |
| **Supabase Warm RTT (India POP -> Auth Health)** | `35.7 ms` keep-alive (`258 ms` TCP+TLS connect) | Live `curl` against `/auth/v1/health` |
| **Supabase Direct PostgREST Latency** | `312–425 ms` warm (`947 ms` first hit) | 6-run `sb.from("agencies").select("id,name").limit(1)` timing probe (`[947, 425, 403, 312, 384, 422]` ms) |
| **Storefront Cache Policy** | `private, no-cache, no-store, max-age=0, must-revalidate` (`x-vercel-cache: MISS`) | Live HTTP headers on `GET /urbannest-realty-demo` |

### Methodology
- **Authenticated Document & RSC Multi-Run Benchmark:** Executed inside an authenticated browser session on `https://nammabhoomi.in` across all five target dashboard routes (5 full HTML document requests + 5 `rsc: "1"` App Router payload requests per route). Note: standalone `/dashboard/leads` does not exist; customer enquiries are served at `/dashboard?view=leads#leads` (and `/dashboard/leads/new`).
- **Chrome DevTools Trace & Navigation Timing:** Captured full reload traces (`performance_start_trace`, 1x CPU, no artificial network throttling), interactive warm SPA `<Link>` navigation traces (`reload: false`), Core Web Vitals (`TTFB`, `FCP`, `LCP`, `CLS`, `INP`), `LCPBreakdown`, `CLSCulprits`, `NetworkDependencyTree`, and console error inspection.
- **Public Storefront Profiling:** Captured 6 sequential uncached requests and Chrome DevTools Performance trace + network waterfall on `https://nammabhoomi.in/urbannest-realty-demo`.

---

## 2. Production Errors Discovered & Fixed During Verification

1. **Minified React Error `#441` (Fixed & Verified Live in `7b8555c`)**
   - **Cause:** Column-trimming `.select(...)` lists in `app/dashboard/properties/page.tsx`, `app/dashboard/marketing/qr-poster/page.tsx`, and `components/dashboard/sections/SecondarySections.tsx` requested unmigrated/dropped columns (`carpet_area`, `super_built_up_area`, `balconies`, `facing`, `possession_status`, `road_width_ft`, `negotiable`, and dropped `card_*` agency fields) against live Supabase PostgreSQL, causing RSC payload serialization failures caught by `app/dashboard/error.tsx`.
   - **Result:** After trimming projections to verified live columns and adding regression tests in `tests/components/dashboard-layout.test.ts`, all 5 authenticated dashboard routes returned HTTP `200` with `errors: []`.

2. **Minified React Error `#418; args[]=text` on `/dashboard/properties` (Fixed Locally & Verified by Unit Test + Build)**
   - **Cause:** `formatShortDate` in `components/dashboard/properties-workspace.tsx` and `components/dashboard/shared/format.ts` formatted ISO timestamps using `en-IN` without an explicit `timeZone`. Vercel SSR runs in `UTC` while Indian clients run in `Asia/Kolkata` (`+05:30`), producing a one-day date text mismatch for late-UTC timestamps (e.g., `24 Dec` vs `25 Dec`). Similar `toLocaleString("en-IN")` calls existed in `SecondarySections.tsx` and `app/dashboard/ai/**/*.tsx`.
   - **Fix:** Consolidated date/time helpers in `components/dashboard/shared/format.ts` with explicit `timeZone: "Asia/Kolkata"` and reused `formatShortDate`/`formatDateTime` across `properties-workspace.tsx`, `SecondarySections.tsx`, `app/dashboard/ai/page.tsx`, `usage/page.tsx`, `settings/page.tsx`, and `advanced/page.tsx`.

---

## 3. Authenticated Production Benchmark Results (`https://nammabhoomi.in`)

### A. 5-Run Server Response Times (Full HTML Document vs. Warm RSC Payload)

| Route | Doc Min | Doc Median | Doc p95 | Doc Bytes | RSC Min | RSC Median | RSC p95 | RSC Bytes | All-5 Samples (Doc / RSC ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/dashboard` | 2,265 ms | **3,035 ms** | 3,898 ms | 126,254 | 1,729 ms | **1,916 ms** | 4,654 ms | 54,686 | `[2705,3035,2265,3898,3239]` / `[1863,1729,1916,3076,4654]` |
| `/dashboard/properties` | 2,413 ms | **3,057 ms** | 3,850 ms | 152,940 | 1,787 ms | **2,853 ms** | 3,565 ms | 46,527 | `[3850,3139,2573,2413,3057]` / `[3565,1787,3040,2853,2188]` |
| `/dashboard?view=leads` | 1,546 ms | **2,300 ms** | 2,964 ms | 172,518 | 1,593 ms | **2,236 ms** | 2,339 ms | 41,815 | `[2964,1564,1546,2300,2397]` / `[2339,2236,2223,1593,2260]` |
| `/dashboard/ai` | 1,884 ms | **2,276 ms** | 3,830 ms | 75,163 | 1,545 ms | **2,250 ms** | 2,380 ms | 31,758 | `[1884,2276,3830,2243,2329]` / `[2296,1545,1635,2250,2380]` |
| `/dashboard/marketing/qr-poster` | 1,703 ms | **1,770 ms** | 1,788 ms | 86,725 | 1,576 ms | **1,583 ms** | 1,613 ms | 36,222 | `[1770,1754,1786,1788,1703]` / `[1613,1602,1583,1582,1576]` |

### B. Chrome DevTools Core Web Vitals & Browser Navigation Profiling

| Route (Load Type) | Streaming TTFB | Full `responseEnd` | FCP | LCP | LCP Render Delay | CLS | Decoded HTML | Resources |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/dashboard` (Reload) | 33–40 ms | 5,150 ms | 3,224 ms | **3,220 ms** | 3,180 ms (98.8%) | **0.04** (`_9W3XbW_twoColGrid`) | 126,329 B | 44 |
| `/dashboard/properties` (Reload) | 112–130 ms | 6,274 ms | 6,400 ms | **6,426 ms** | 6,296 ms (98.0%) | **0.00** | 153,042 B | 39 (`14` scripts) |
| `/dashboard` -> `/dashboard/properties` (Warm Click SPA) | — | — | — | **5,172 ms** | `_rsc`: **5,041 ms** (`4,643 B`) | **0.00** (**INP: 78 ms**) | — | — |
| `/dashboard?view=leads` (Reload) | 35–44 ms | 4,663 ms | 3,768 ms | **4,754 ms** | 4,710 ms | **0.00** | 172,569 B | 38 |
| `/dashboard/ai` (Reload) | 33–34 ms | 4,475 ms | 4,556 ms | **4,553 ms** | 4,518 ms | **0.00** | 75,202 B | 40 |
| `/dashboard/marketing/qr-poster` (Reload) | 36–50 ms | 4,300 ms | 4,388 ms | **4,385 ms** | 4,335 ms | **0.03** | 86,737 B | 35 |

### C. Key Browser & Navigation Findings
1. **Interaction responsiveness (`INP`) is already fast (`78 ms`):** Clicking `Properties` in the sidebar switches immediately into the route `loading.tsx` skeleton (`generic "Loading properties" busy`) with zero main-thread JS blocking.
2. **Slowest step is server/RSC round-trip completion (`4.3s–6.3s` Chrome / `1.58s–3.06s` 5-run median):** Streaming headers arrive in `33–130 ms` (`TTFB`), but `FCP` and `LCP` stall until the streamed HTML/RSC payload finishes waiting on upstream Supabase auth + data fetches (`NetworkDependencyTree` critical path on `/dashboard/properties`: HTML `6,292 ms` -> CSS chunk `0bug-f0tk73zm.css` `1,555 ms`).
3. **Background sidebar `_rsc` prefetches compete for upstream SSR bandwidth:** Loading `/dashboard` or `/dashboard/properties` triggers background `?_rsc=` fetches taking `605–2,281 ms` each (`503–1,911 B` each), yet navigating to a dynamic route still executes a live `5,041 ms` uncached RSC request on click because route segments are dynamic/cookie-scoped.

---

## 4. Public Storefront Investigation (`/urbannest-realty-demo`)

### A. Live HTTP Multi-Run Timing (6 Sequential Uncached Requests)

| Run | Status | Total Duration | HTML Payload | `x-vercel-id` | `x-vercel-cache` |
| --- | --- | ---: | ---: | --- | --- |
| 1 | `200` | **6,148 ms** | 87,714 bytes | `bom1::iad1::mgtrx-...` | `MISS` |
| 2 | `200` | 3,528 ms | 87,714 bytes | `bom1::iad1::2djg9-...` | `MISS` |
| 3 | `200` | 2,039 ms | 87,714 bytes | `bom1::iad1::gvw6q-...` | `MISS` |
| 4 | `200` | 2,743 ms | 87,714 bytes | `bom1::iad1::k9lpk-...` | `MISS` |
| 5 | `200` | 3,136 ms | 87,714 bytes | `bom1::iad1::n7mmz-...` | `MISS` |
| 6 | `200` | 2,315 ms | 87,714 bytes | `bom1::iad1::5tsbl-...` | `MISS` |

- **Median:** `3,136 ms` (`2,940 ms` middle-pair mean) | **p95:** `6,148 ms`
- **Chrome Trace (`NAVIGATION_0`):** **LCP `4,076 ms`** (`TTFB`: `170 ms`, `Load delay`: `3,814 ms`, `Load duration`: `0.6 ms`, `Render delay`: `91 ms`), **CLS `0.00`**, DOM Interactive `5,998 ms`, `33` resources (`997 KB`), including `/images/architecture.jpg` (`329,045 B` raw) and 8 eager `_rsc` prefetches up to `2,321 ms`.

### B. Storefront Root Causes (Verified in Code)
1. **Un-memoized Duplicate Queries Across `generateMetadata()` and `AgencySlugPage()`:** Both call `publicAgencyByIdOrSlug(slug)` and `getPublicAgencyProperties()` without `React.cache()`.
2. **Wasted Sequential Lookup in `publicAgencyByIdOrSlug()`:** Queries `.eq("id", slug)` first (always missing for slug URLs) before querying `.eq("public_catalog_slug", slug)`, followed sequentially by `loadAgencyWebsiteConfig()`. Additionally, `getPublicAgencyProperties()` re-validates `agencies` and fetches up to `500` rows even when `generateMetadata()` sets `limit: 1`.
3. **Zero Public Cache (`force-dynamic` + `resolveWebsitePageContext` cookie read):** Every public visitor hits `iad1` SSR and Supabase instead of Vercel edge caching at `bom1`.

---

## 5. Before / After Comparison (Dev vs. Local Build vs. Production)

| Stage | Target | Measured Metric | Result |
| --- | --- | --- | --- |
| Dev (Pre-Opt) | `GET /dashboard?toast=login` (warm) | Server request | `9,900 ms` (`proxy.ts: 1,881 ms`) |
| Dev (Pre-Opt) | `GET /dashboard/properties` (warm) | Server request | `4,800 ms` (`proxy.ts: 1,422 ms`) |
| Local Prod Build (Post-Opt) | `/dashboard` / `qr-poster` | Client JS bundle | `402 KB -> 276 KB` (`-31.3%`) / `699 KB -> 293 KB` (`-58.1%`) |
| Production (Post-Opt `7b8555c`) | 5 Authenticated Routes | Median RSC | **`1,583 ms` – `2,853 ms`** (INP **`78 ms`** on click) |
| Production (Pre-Opt Storefront) | `/urbannest-realty-demo` | 6-run Median / LCP | `3,136 ms` / `4,076 ms` (`MISS`, `no-store`) |

---

## 6. Root Causes Supported by Evidence

1. **Cross-Region Vercel <-> Supabase Topology (`bom1::iad1` + `~312–425 ms` DB RTT):** Serverless SSR executes in US East (`iad1`) while users (`bom1`) and Supabase (`MAA` edge) are in South Asia. Even a single-batch route (`/dashboard/marketing/qr-poster`) hits `1,583 ms` RSC median (`4,385 ms` reload LCP), and multi-query routes reach `2,853 ms` RSC median / `6,426 ms` reload LCP.
2. **Duplicate Uncached Queries & `force-dynamic` on `/[slug]` Storefront:** Re-running agency/property queries inside `generateMetadata()` and `AgencySlugPage()` with cookies read unconditionally blocks Vercel CDN edge caching.
3. **Eager Sidebar/Storefront `_rsc` Prefetches:** Multiple background `?_rsc=` requests (`605–2,321 ms`) fire concurrently during initial page load, saturating browser & serverless concurrency during early hydration.

---

## 7. Recommended Next Optimizations (Ordered by Impact)

1. **Align Vercel Serverless Function Region with Supabase (`bom1` Mumbai / `sin1` Singapore) (`Highest Impact — Est. -1,000 ms to -2,000 ms per request`)**
   - Moving Vercel project functions out of `iad1` removes the cross-ocean round-trip on every Supabase Auth and PostgreSQL query without schema or code changes.
2. **Deduplicate & Cache Public Agency Storefronts (`/[slug]`) (`High Impact`)**
   - Wrap `publicAgencyByIdOrSlug()`, `getPublicAgencyProperties()`, `getPublicAgencyTeam()`, and `getPublicAgencyServices()` in `React.cache()`.
   - Guard `.eq("id", ...)` with a UUID check before querying `public_catalog_slug`, replace `generateMetadata()`'s `limit: 1` full-list fetch with a head/count check, and isolate preview cookie inspection (`?previewTemplate=...`) so public traffic uses ISR + `revalidatePath()` instead of `force-dynamic`.
3. **Suppress Eager Prefetches on Heavy Dynamic Routes (`Medium Impact`)**
   - Set `prefetch={false}` on secondary storefront footer/nav `<Link>` elements and high-cost dashboard sub-links (`import`, nested detail links) so initial loads do not trigger parallel multi-second `_rsc` SSR invocations.
4. **Optimize `/images/architecture.jpg` (`329 KB`) & Defer Non-Critical Overview Widgets (`Low–Medium Impact`)**
   - Serve optimized WebP/AVIF via `<Image>` on storefronts and reserve fixed skeleton height for Overview two-column cards to drive `CLS` from `0.04` to `0.00`.

---

## 8. Redis Justification Verdict

**Redis is NOT justified.**
- Core per-agency datasets are hard-capped at **30 records** by PostgreSQL trigger (`sql/migrations/20261129_agency_record_limits.sql`), and single-query PostgREST RTT (`312–425 ms` direct, multiplied by `iad1` cross-region routing) accounts for the observed `1.58s–3.06s` RSC/Document median latencies — not SQL CPU or query volume.
- Aligning Vercel's function region (`bom1`/`sin1`), adding `React.cache()` + ISR for public storefronts, and trimming redundant prefetches resolve the measured bottlenecks cleanly without introducing external cache invalidation or multi-tenant cache-leak risk.
