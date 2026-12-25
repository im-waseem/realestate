# NammaBhoomi — Phase 3: Production Latency Optimization Report

**Date:** 2026-12-25  
**Target Production Host:** `https://nammabhoomi.in` (Vercel)  
**Production Deployment Baseline:** `7b8555c` / `3c4cb41` (`iad1`)  
**Local Optimization Status:** Implemented and verified locally (`tsc --noEmit`, `eslint`, Vitest `39/39` files / `196/196` tests, `next build` `57/57` static pages); **not committed, pushed, or deployed** pending approval.

---

## 1. Phase 1 — Infrastructure Region Verification & Comparison

### Verified Runtime Topology

| Layer | Actual Verified Location / Value | Evidence |
| --- | --- | --- |
| **Vercel Edge POP (Ingress)** | `bom1` (Mumbai, India) | HTTP header `x-vercel-id: bom1::iad1::...` |
| **Vercel Function Execution** | **`iad1` (US East)** | HTTP header `x-vercel-id: bom1::iad1::...` |
| **Next.js / Vercel Region Config** | None set (Next.js `preferredRegion` is deprecated in `16.4.6`) | No `vercel.json`; `.vercel/` absent; `next.config.ts` & `node_modules/next/dist/docs/.../preferredRegion.md` |
| **Supabase Cloudflare Gateway POP** | `MAA` (Chennai, India edge only — **not DB origin**) | HTTP header `cf-ray: ...-MAA` |
| **Supabase PostgreSQL Database Region** | **`ap-southeast-2` (Sydney, Australia)** | `dig +short AAAA db.konalslsrspiavybodvx.supabase.co` -> `2406:da1c:10e4:6402:0:b09d:780c:8456` -> AWS `ip-ranges.json` prefix `2406:da1c::/35` = `ap-southeast-2` |
| **Supabase Auth Signing Key Algorithm** | Asymmetric **`ES256`** ECDSA (`sig`) | Live `https://konalslsrspiavybodvx.supabase.co/auth/v1/.well-known/jwks.json` |

### Vercel Function Region Comparison (`iad1` vs `bom1` vs `sin1` vs `syd1`)

| Candidate Vercel Function Region | Browser-to-Function Hop (from India `bom1`) | Function-to-DB Hop (to Supabase `ap-southeast-2`) | Tradeoff Summary |
| --- | --- | --- | --- |
| **`iad1` (US East — Current)** | ~200+ ms | ~220–260 ms per sequential query | **Worst case:** traffic crosses the Atlantic/US to `iad1`, then crosses the Pacific for every sequential Auth/DB call. |
| **`bom1` (Mumbai, India)** | <30 ms (local POP) | ~150–170 ms per sequential query | Fastest first-byte for routes with `0–1` DB hops; with `>= 2` sequential DB trips to Sydney, Mumbai->Sydney RTT accumulates (`~300–340 ms+`). |
| **`sin1` (Singapore)** | ~60–70 ms | ~90–100 ms per sequential query | **Balanced midpoint:** sits directly along India <-> Sydney subsea path; cuts Sydney DB RTT roughly in half compared to `bom1` while keeping low latency for Indian agency users. |
| **`syd1` (Sydney, Australia)** | ~140–160 ms (single browser hop) | **<5–10 ms** (in-region AWS `ap-southeast-2`) | **Lowest total latency for multi-query SSR:** pays India <-> Sydney only once for the HTML/RSC response, while all sequential Auth/PostgREST/RPC queries run in-region (`ap-southeast-2`). |

**Recommendation for Approval:** Moving Vercel Function Region out of `iad1` to **`sin1` (Singapore)** or **`syd1` (Sydney)** (or **`bom1`** if migrating/keeping DB close to India) requires explicit user approval in Vercel Project Settings (`Settings -> Functions -> Function Region`) or `vercel.json`.

---

## 2. Phase 2 — End-to-End Trace of `/dashboard/properties` Navigation

Tracing `Sidebar click -> Next.js router -> RSC request -> proxy -> auth -> authorization -> Supabase queries -> render`:

1. **Sidebar Click (`components/dashboard/Sidebar.tsx`):** Had `prefetch={false}` globally on all sub-route `<Link>` elements (no hover/intent warm-up), whereas dashboard content cards (`RecentProperties`, `QuickActions`) omitted `prefetch={false}` and triggered **6+ competing `_rsc` background requests (`605–2,281 ms` each)** on `/dashboard` mount.
2. **Transition Loading UI (`app/dashboard/properties/loading.tsx`):** Rendered `PropertiesWorkspaceSkeleton` without `<AppShell>` chrome, causing the left sidebar and topbar to vanish for the entire ~5s transition during click navigation (`Chrome snapshot: generic "Loading properties" busy`).
3. **`proxy.ts` -> `refreshSupabaseSession()` (`lib/supabase/middleware.ts`):** Executed `await supabase.auth.getUser()` (`467 ms` warm Auth server round-trip) on every page and `_rsc` request.
4. **Authentication & Authorization (`lib/auth.ts` -> `currentUser()`):**
   - Executed **`supabase.auth.getUser()` a second time** (`266 ms`).
   - Executed `profiles.select(...)` sequentially (`467 ms`).
   - Executed `agencies.select(...)` sequentially (`323 ms`).
5. **Route Queries (`app/dashboard/properties/page.tsx`):**
   - Ran `[properties, leads, agencies]` (`568 ms`) AFTER `requireUser()`, re-querying `agencies` even though `currentUser()` already queried `agencies`, and fetching 11 unused legal/land compliance columns (`khata_status`, `rera_*`, `survey_number`, `land_*`, `building_approval_status`).
   - Awaited ALL data before returning `<DashboardRouteShell>`, which then ran `isGlobalWhatsAppEnabled()` + `isGlobalAiEnabled()`.

### Measured Server Pipeline Breakdown (Before vs. After Optimization)

| Pipeline Stage | Before Optimization (5 Round-Trips) | After Local Optimization (2 Round-Trips) |
| --- | ---: | ---: |
| `proxy.ts` session check | 467 ms (`auth.admin.getUserById` / `/auth/v1/user`) | **<1 ms** (cached `ES256` JWKS + `getClaims`, network only on token refresh) |
| Page auth check | 266 ms (duplicate `/auth/v1/user` call) | **<1 ms** (`getClaims` w/ cached JWKS) |
| Profile lookup | 467 ms | **361 ms** (single joined `profiles` + `agency:agencies!profiles_agency_id_fkey(...)`) |
| Agency lookup | 323 ms (+ duplicate in `properties/page.tsx`) | **0 ms** (merged into profile join + `User.agency_slug`) |
| Properties + Leads | 568 ms (`properties` + `leads` + `agencies`) | **458 ms** (`Promise.all([properties, leads])` inside `<Suspense>`) |
| **Total Server DB/Auth** | **2,091 ms** (`5` sequential trips) | **819 ms (`-60.8%`, `2` round-trips)** |

---

## 3. Phases 3 & 4 — Code Optimizations Implemented Locally

1. **Cached Asymmetric `ES256` JWT Verification (`lib/supabase/jwks.ts`, `lib/supabase/middleware.ts`, `lib/auth.ts`):**
   - Fetches and caches Supabase's public JWKS (`/.well-known/jwks.json`, 10-minute in-memory TTL, coalesced concurrent fetches).
   - `verifySupabaseSessionClaims()` invokes `supabase.auth.getClaims(undefined, { jwks })` so valid non-expired JWTs verify via WebCrypto (`ES256`) with zero `/auth/v1/user` HTTP round-trips while keeping automatic refresh on expiry and graceful `getUser()` fallback for mocks/HS256.
2. **Single-Query Profile + Agency Authorization (`lib/auth.ts`, `lib/db.ts`):**
   - Embedded `agency:agencies!profiles_agency_id_fkey(name,status,is_active,features,public_catalog_slug)` directly inside `profiles.select(...)` and exposed `User.agency_slug`, preserving PostgreSQL RLS, `profiles.is_active`, and `agencies.status`/`is_active` checks.
3. **Parallel Shell + Streaming Properties Workspace (`app/dashboard/properties/page.tsx`):**
   - Runs `Promise.all([requireUser(), isGlobalWhatsAppEnabled(), isGlobalAiEnabled()])` concurrently.
   - Eliminates the duplicate `agencies` query and 11 unused legal/land columns.
   - Streams `<DashboardRouteShell>` immediately with `<Suspense fallback={<PropertiesWorkspaceSkeleton />}>` wrapping `<AgencyPropertiesContent />`.
4. **Navigation UX & Selective Prefetching:**
   - Added [DashboardShellSkeleton.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/shared/DashboardShellSkeleton.tsx), shared by [app/dashboard/loading.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/loading.tsx) and [app/dashboard/properties/loading.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/properties/loading.tsx), keeping the sidebar and topbar shell visible during route transitions.
   - Added deduplicated hover/focus `router.prefetch` (`onMouseEnter` / `onFocus`) in [Sidebar.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/Sidebar.tsx) while adding `prefetch={false}` on secondary/row links in [RecentProperties.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/agency/RecentProperties.tsx), [properties-workspace.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/properties-workspace.tsx), and [QuickActions.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/shared/QuickActions.tsx).

---

## 4. Phase 5 — Baseline Measurements & Post-Deploy Verification Status

### Production Baseline (`https://nammabhoomi.in` on `7b8555c` / `iad1`, 5 Runs per Route)

| Route | Document Median / p95 | RSC Median / p95 | Chrome Reload LCP / CLS | Warm SPA Click |
| --- | --- | --- | --- | --- |
| `/dashboard` | 3,035 ms / 3,898 ms | 1,916 ms / 4,654 ms | 3,220 ms / 0.04 | — |
| `/dashboard/properties` | 3,057 ms / 3,850 ms | 2,853 ms / 3,565 ms | 6,426 ms / 0.00 | **INP 78 ms**, `_rsc` 5,041 ms, LCP 5,172 ms |
| `/dashboard?view=leads` | 2,300 ms / 2,964 ms | 2,236 ms / 2,339 ms | 4,754 ms / 0.00 | — |
| `/dashboard/ai` | 2,276 ms / 3,830 ms | 2,250 ms / 2,380 ms | 4,553 ms / 0.00 | — |
| `/dashboard/marketing/qr-poster` | 1,770 ms / 1,788 ms | 1,583 ms / 1,613 ms | 4,385 ms / 0.03 | — |

### Post-Optimization Production Status
- **Not yet measured on `https://nammabhoomi.in`** because committing, pushing, deploying, and changing the Vercel function region are held pending explicit approval.
- Once approved, deploy these changes, re-run the 5-run authenticated production benchmark across all 5 routes (plus Chrome Web Vitals LCP/INP/TTFB/CLS), and compare before/after with and without Vercel region migration (`sin1` or `syd1`).

---

## 5. Remaining Bottlenecks & Redis Verdict

- **Remaining Bottleneck #1 (Cross-Region Hosting):** Even with SSR reduced from 5 to 2 DB/Auth round-trips (`2,091 ms -> 819 ms` locally), running serverless functions in `iad1` still forces two cross-ocean trips (`~450–550 ms+` RTT) per request to Sydney `ap-southeast-2`. Moving Vercel functions closer (`sin1` or `syd1`) or co-locating Supabase in `ap-south-1` removes the majority of remaining server latency.
- **Remaining Bottleneck #2 (`ap-southeast-2` <-> India RTT on Uncached Dynamic SSR):** Because Supabase PostgreSQL sits in Sydney (`ap-southeast-2`), direct India-to-Sydney queries take ~150–450 ms each.
- **Redis Assessment:** **Not justified.** Cutting duplicate `/auth/v1/user` HTTP calls (`getClaims` + JWKS) and merging `profiles`+`agencies` saves >1.2s per request locally with zero external cache infrastructure; per-agency tables remain capped at 30 rows via PostgreSQL triggers.
