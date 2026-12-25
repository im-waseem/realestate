# NammaBhoomi — Full Dashboard Performance Audit & Optimization Report

**Audit Date:** 2026-12-25  
**Target Environment:** Next.js 16.4.6 (App Router / Turbopack), React 19.3.0, Supabase PostgreSQL (`@supabase/ssr` 0.12.7)

---

## 1. Executive Summary & Root Causes Discovered

Despite existing `next/dynamic` lazy client wrappers in `components/dashboard/shared/LazyClients.tsx`, the NammaBhoomi dashboard exhibited slow initial load (`9.9s` warm / `22.7s` cold on `/dashboard`) and multi-second subpage navigation (`4.8s` warm on `/dashboard/properties`). Our codebase and server-log audit uncovered **five verified architectural bottlenecks**:

1. **Sequential 6-Query Auth & Tenant Waterfall Across `proxy.ts` and `lib/auth.ts` (~1.4s–1.9s overhead per navigation)**
   - `proxy.ts` -> `refreshSupabaseSession()` (`lib/supabase/middleware.ts`) executed **3 sequential Supabase calls** on every `/dashboard*` request: `supabase.auth.getUser()` -> `profiles` -> `agencies`.
   - Next.js Server Components then called `currentUser()` / `requireUser()` (`lib/auth.ts`), which was **not wrapped in `React.cache()`** and re-executed the exact same 3 sequential queries (`auth.getUser()` -> `profiles` -> `agencies`) — sometimes multiple times in the same render pass (e.g., `AgencyQrSecuritySettings` alongside `Dashboard`, or `DashboardRouteShell` subpages).
2. **Eager Execution of All Hidden Hash Tabs on `/dashboard` (25+ Server Queries & 402 KB Client JS)**
   - Although `/dashboard` displays only `#overview` on initial entry, `app/dashboard/page.tsx` rendered `<DashboardSection deferMount>` for **all 8–10 secondary views** (`OrdersSection`, `InventorySection`, `LeadsSection`, `AgencyDetailsSection`, `ServicesSection`, `TeamSection`, `GuideSection`, `ToolsSection`, and Super Admin `AgenciesAdminSection` / `AnalyticsAdminSection`).
   - React `deferMount` only deferred client DOM mounting; **every async Server Component still executed its Supabase queries on the server** (`SELECT *` on `properties`, `agencies`, `service_providers`, `leads`, `property_deals`) and pushed every lazy component chunk reference into `/dashboard`'s manifest (`402 KB` raw JS).
3. **Uncached Global `platform_settings` Lookups on Every Request**
   - `isGlobalWhatsAppEnabled()` (`lib/whatsapp/onboarding.ts`) and `isGlobalAiEnabled()` (`lib/ai/access.ts`) queried Supabase `platform_settings` independently on every `/dashboard` and `/dashboard/*` navigation (`DashboardRouteShell` + `Dashboard`).
4. **Over-Fetching (`SELECT *`) & Unbounded Scans in Subpages and Super Admin Views**
   - `/dashboard/properties` (`app/dashboard/properties/page.tsx`) fetched `properties.select("*")` — pulling multi-kilobyte `nearby_places` JSON blobs (`up to 30 KB/row`) unused in the inventory workspace — and scanned all `leads` rows including nulls.
   - `AgenciesAdminSection` (`components/dashboard/sections/SecondarySections.tsx`) and `AgencyOverviewSection` (`components/dashboard/super-admin/AgencyOverviewSection.tsx`) ran `SELECT *` on `agencies` and `service_providers` and unbounded `properties.select("agency_id")` table scans across the entire platform.
   - `/dashboard/marketing/qr-poster` (`app/dashboard/marketing/qr-poster/page.tsx`) ran `agencies.select("*")`.
5. **Eager Heavy Library Imports & Background Prefetch Storm**
   - `lib/qr-poster/renderer.ts` statically imported `jsPDF`, inflating `/dashboard/marketing/qr-poster` to **`699 KB`** raw client JS even before clicking PDF export.
   - `lib/qr/export-qr-png.ts` statically imported `jsqr` on `#agency-details`.
   - `components/dashboard/Sidebar.tsx` left default Next.js `<Link prefetch>` active on ~15 dynamic dashboard routes, triggering concurrent background `/dashboard/*` auth+DB prefetches on mount.
   - Four heavy routes (`/dashboard/ai`, `/dashboard/marketing/qr-poster`, `/dashboard/marketing/website`, `/dashboard/admin/agencies`) lacked route-level `loading.tsx` skeletons.

---

## 2. Baseline Measurements

### A. Observed Authenticated Dev-Server Telemetry (Next.js 16.4.6 Instrumentation)

Captured directly from `npm run dev:https` during authenticated agency sessions before optimization:

| Route | Mode | Total Time | `next.js` | `proxy.ts` | `application-code` |
| --- | --- | --- | --- | --- | --- |
| `GET /dashboard?toast=login` | Cold compile + SSR | **22.7s** | 9.9s | **1,943ms** | **10.8s** |
| `GET /dashboard?toast=login` | Warm SSR | **9.9s** | 80ms | **1,881ms** | **7.9s** |
| `GET /dashboard/properties` | Cold compile + SSR | **13.3s** | 7.9s | **1,924ms** | **3.5s** |
| `GET /dashboard/properties` | Warm SSR | **4.8s** | 146ms | **1,422ms** | **3.3s** |

### B. Unauthenticated Production Baseline (`next start -p 3099`)

| Route | Status | Cold (ms) | Warm (ms) | Body Bytes |
| --- | --- | --- | --- | --- |
| `/` | `200` | 11,450 | 299 | 116,951 |
| `/login` | `200` | 244 | 66 | 18,306 |
| `/dashboard` | `307` (redirect to `/login`) | 22 | 22 | 24 |
| `/dashboard/properties` | `307` (redirect to `/login`) | 112 | 112 | 37 |
| `/urbannest-realty-demo` | `200` | 4,926 | 1,865 | 86,417 |

### C. Baseline Client JS Chunk Footprint (`.next/server/app/dashboard/*_client-reference-manifest.js`)

| Route | Referenced Client Chunks | Raw Client JS Size |
| --- | --- | --- |
| `/dashboard` | 10 chunks | **402 KB** |
| `/dashboard/properties` | 8 chunks | **149 KB** |
| `/dashboard/ai` | 6 chunks | **93 KB** |
| `/dashboard/marketing/qr-poster` | 8 chunks | **699 KB** |

> **Measurement Note:** Live authenticated browser Web Vitals (`FCP`, `LCP`, `INP`, `CLS`) and authenticated `200 OK` post-optimization timings were not captured because the local browser session had no signed-in credentials during verification (`chrome-devtools-mcp` redirected protected `/dashboard/*` routes to `/login`).

---

## 3. Slowest Routes, Components & Database Queries Identified

### Slowest Routes & Components
1. **`app/dashboard/page.tsx` (`/dashboard`)** — Rendered all 8–10 secondary server sections simultaneously alongside Overview (`OrdersSection`, `InventorySection`, `LeadsSection`, `AgencyDetailsSection`, `ServicesSection`, `TeamSection`, `AgenciesAdminSection`, `AnalyticsAdminSection`, `GuideSection`).
2. **`components/dashboard/sections/SecondarySections.tsx` (`AgenciesAdminSection`)** — Super Admin section executing 6 concurrent queries including `agencies.select("*")`, `properties` across all agencies, `leads` (`limit(10000)`), and `service_providers.select("*")`.
3. **`components/dashboard/marketing/PosterDesigner.tsx` (`/dashboard/marketing/qr-poster`)** — Shipped `699 KB` client JS due to static `jsPDF` import (`lib/qr-poster/renderer.ts`).
4. **`app/dashboard/properties/page.tsx` (`/dashboard/properties`)** — `SELECT *` on `properties` transferring unused `nearby_places` JSON blobs plus unfiltered `leads` scan.

### Slowest / Redundant Database Access Patterns
1. `lib/supabase/middleware.ts`: Sequential `auth.getUser()` -> `profiles` -> `agencies` duplicated identically inside `lib/auth.ts` -> `currentUser()` on every `/dashboard*` request.
2. Unmemoized `currentUser()`: Repeatedly invoked inside nested components (`AgencyQrSecuritySettings`, route shells, feature guards).
3. Uncached `platform_settings`: Two queries (`whatsapp_enabled`, `ai_platform_enabled`) executed on every route shell render.
4. Existing PostgreSQL indexes & RPCs verified in `sql/schema/postgres.sql` and `sql/migrations/`: `idx_agencies_status_created`, `idx_profiles_agency_role`, `idx_properties_agency_created`, `idx_leads_agency_created`, `leads_agency_created_status_idx`, `property_deals_agency_status_date_idx`, `realty_dashboard_summary()`, and `realty_agency_overview_metrics(target_days)` are already properly indexed and scoped. Note that `sql/migrations/20261129_agency_record_limits.sql` already caps `properties`, `leads`, and `service_providers` at 30 rows per agency via `BEFORE INSERT OR UPDATE` trigger.

---

## 4. Changes Implemented

### Phase 3 — Database, Auth & Query Optimizations
- **[lib/supabase/middleware.ts](file:///Volumes/ProjectZero/web-development/fullstack/realestate/lib/supabase/middleware.ts)**: Removed the redundant `profiles` and `agencies` sequential DB queries from `refreshSupabaseSession()`. Session authentication/token refresh remains enforced once in `proxy.ts`, while role, `is_active`, and `agency.status === "approved"` enforcement stays intact in Server Components (`lib/auth.ts`) and PostgreSQL RLS.
- **[lib/auth.ts](file:///Volumes/ProjectZero/web-development/fullstack/realestate/lib/auth.ts)**: Wrapped `currentUser()` in React `cache(...)` for per-request deduplication across nested Server Components and layout wrappers without cross-request leakage.
- **[app/dashboard/properties/page.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/properties/page.tsx)**: Replaced `properties.select("*")` with explicit projected columns (omitting unused `nearby_places` JSON) and filtered `leads` lookup using `.not("property_id", "is", null)`.
- **[app/dashboard/marketing/qr-poster/page.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/marketing/qr-poster/page.tsx)**: Replaced `agencies.select("*")` with explicit branding columns needed by `PosterDesigner`.
- **[components/dashboard/sections/SecondarySections.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/sections/SecondarySections.tsx)**:
  - Reused `user.agency_name` in `OrdersSection` and `ServicesSection` for non-super-admin users instead of re-querying `agencies`.
  - Replaced `agencies.select("*")` and `service_providers.select("*")` in `AgenciesAdminSection` with explicit column projections.
- **[components/dashboard/super-admin/AgencyOverviewSection.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/super-admin/AgencyOverviewSection.tsx)**: Bounded `properties.select("agency_id")` with `.limit(10000)`.

### Phase 4 & Phase 6 — Next.js Streaming, On-Demand Views & Bundle Reduction
- **[app/dashboard/page.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/page.tsx) & [components/dashboard/AppShell.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/AppShell.tsx)**:
  - Converted `/dashboard` to stream **only the active view** (`activeView`, defaulting to `"overview"` or inferring `"leads"` / `"agencies"` from search filters). Hidden secondary views (`OrdersSection`, `InventorySection`, `LeadsSection`, `AgencyDetailsSection`, `ServicesSection`, `TeamSection`, `AgenciesAdminSection`, `AnalyticsAdminSection`, `GuideSection`) no longer execute Supabase queries or push unused client chunks during initial Overview load.
  - Added seamless hash + `?view=` synchronization inside `AppShell` so clicking any `#section` navigation item or loading a redirect like `/dashboard?message=...#leads` displays an immediate `<SectionSkeleton />` and streams only the requested section without unmounting the Sidebar or Topbar.
- **[components/dashboard/Sidebar.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/Sidebar.tsx)**: Set `prefetch={false}` on subpage `<Link>` navigation items to prevent simultaneous background auth/Supabase RSC prefetch bursts when mounting the dashboard sidebar.
- **[lib/qr-poster/renderer.ts](file:///Volumes/ProjectZero/web-development/fullstack/realestate/lib/qr-poster/renderer.ts) & [components/dashboard/marketing/PosterDesigner.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/components/dashboard/marketing/PosterDesigner.tsx)**: Converted `exportPosterCanvasToPdf` to load `jspdf` dynamically (`await import("jspdf")`) only on PDF export.
- **[lib/qr/export-qr-png.ts](file:///Volumes/ProjectZero/web-development/fullstack/realestate/lib/qr/export-qr-png.ts)**: Converted `jsqr` import inside `downloadSvgElementAsQrPng` to dynamic `await import("jsqr")` only on QR PNG download.
- **Route Streaming Skeletons**: Added [app/dashboard/ai/loading.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/ai/loading.tsx), [app/dashboard/marketing/qr-poster/loading.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/marketing/qr-poster/loading.tsx), [app/dashboard/marketing/website/loading.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/marketing/website/loading.tsx), and [app/dashboard/admin/agencies/loading.tsx](file:///Volumes/ProjectZero/web-development/fullstack/realestate/app/dashboard/admin/agencies/loading.tsx) reusing shared skeleton primitives.

### Phase 5 — Caching Evaluation & Implementation
- **[lib/ai/access.ts](file:///Volumes/ProjectZero/web-development/fullstack/realestate/lib/ai/access.ts) & [lib/whatsapp/onboarding.ts](file:///Volumes/ProjectZero/web-development/fullstack/realestate/lib/whatsapp/onboarding.ts)**:
  - Cached non-tenant global flags (`isGlobalAiEnabled`, `resolveGlobalWhatsAppEnabled`) with React `cache()` + `unstable_cache(..., { revalidate: 30, tags: ["platform-settings"] })` (bypassed automatically during `VITEST` unit runs), and called `revalidateTag("platform-settings", "max")` in `setGlobalAiEnabled()`.
  - Private tenant records (`properties`, `leads`, `property_deals`, `profiles`, `agencies`) are **never** cached in shared server memory (`unstable_cache` / cross-tenant store) to prevent any cross-tenant data leakage; request-level `React.cache()` handles intra-request deduplication safely.

---

## 5. Before / After Comparison

### Client JavaScript Bundle Footprint (Measured from `.next` Build Output)

| Dashboard Route | Before Raw JS | After Raw JS | Change |
| --- | --- | --- | --- |
| `/dashboard` | 402 KB (10 chunks) | **276 KB** (9 chunks) | **-126 KB (-31.3%)** |
| `/dashboard/marketing/qr-poster` | 699 KB (8 chunks) | **293 KB** (9 chunks) | **-406 KB (-58.1%)** |
| `/dashboard/properties` | 149 KB (8 chunks) | **153 KB** (8 chunks) | +4 KB (from `FormSection`/`PropertiesWorkspace`) |
| `/dashboard/ai` | 93 KB (6 chunks) | **95 KB** (6 chunks) | +2 KB |

### Per-Request Supabase Queries & Waterfall (Authenticated `/dashboard` Overview)

| Request Phase | Before | After |
| --- | --- | --- |
| `proxy.ts` (`refreshSupabaseSession`) | 3 sequential queries (`auth.getUser`, `profiles`, `agencies`) | **1 query** (`auth.getUser` only) |
| Server Component auth (`currentUser`) | 3 uncached queries (repeated by nested widgets) | **1 deduped pass** via `React.cache()` |
| Global platform flags (`platform_settings`) | 2 uncached DB queries per navigation | **0 DB queries on warm cache** (30s TTL + tag invalidation) |
| `/dashboard` Initial Overview Server Sections | All 8–10 tabs executed (~25+ queries total, including `SELECT *`) | **Overview only**: `realty_agency_overview_metrics` RPC + `RecentEnquiries` (limit 6) + `RecentProperties` (limit 6) |
| Total Supabase DB/Auth calls on `/dashboard` Overview | **~28–32 calls** | **7 calls total** (1 proxy auth + 3 request auth + 3 Overview data queries) |

### Production HTTP Timing Check (Unauthenticated `next start -p 3099`)

| Route | Before Warm | After Warm | Notes |
| --- | --- | --- | --- |
| `/` | 299ms | 360ms | Public SSR variance (`10.2s` cold -> `360ms` warm) |
| `/dashboard` (`307` unauthenticated) | 22ms | 33ms | Middleware fast-paths missing session |
| `/dashboard/properties` (`307` unauthenticated) | 112ms | 11ms–56ms | Fast auth redirect |
| `/urbannest-realty-demo` | 1,865ms | 1,925ms | Public storefront route (outside dashboard scope) |

---

## 6. Redis Recommendation (Evidence-Based)

**Recommendation: Do NOT introduce Redis at this time.**

- **Evidence:**
  1. Each agency workspace is bounded at PostgreSQL trigger level to **30 records** for properties, leads, and service providers (`20261129_agency_record_limits.sql`), and Overview metrics already execute in a single `realty_agency_overview_metrics()` SQL RPC backed by composite indexes (`leads_agency_created_status_idx`, `property_deals_agency_status_date_idx`).
  2. The multi-second slowness came from **redundant sequential middleware queries (`1.4s–1.9s`)**, **eager execution of 8 hidden tabs on `/dashboard` (25+ queries)**, and **static `jsPDF` (`406 KB`) client bundling** — not PostgreSQL compute saturation or high-QPS shared read contention.
  3. Global flags (`platform_settings`) are safely handled by Next.js `unstable_cache` + `revalidateTag` with zero extra infrastructure.
- **When to reconsider Redis:** Only if agency row limits are raised to thousands of listings per tenant, public catalog traffic creates sustained hot-read pressure on `/[slug]`, or distributed rate-limiting across multiple serverless regions outgrows PostgreSQL `realty_take_rate_limit()`.

---

## 7. Verification Results

All checks ran cleanly after the final optimization edit:
- **TypeScript (`./node_modules/.bin/tsc --noEmit`)**: Passed (`0` errors).
- **ESLint (all modified/added files)**: Passed (`0` errors).
- **Vitest (`./node_modules/.bin/vitest run`)**: Passed **`39/39` test files, `192/192` tests** (including `tests/lib/auth.test.ts`, `tests/app/whatsapp-visibility.test.ts`, `tests/lib/whatsapp-rls.test.ts`, `tests/lib/ai-rls.test.ts`, `tests/lib/ai-skills-rls.test.ts`, `tests/lib/ai-routines-rls.test.ts`, `tests/components/dashboard-layout.test.ts`, `tests/lib/qr-poster.test.ts`).
- **Next.js Production Build (`./node_modules/.bin/next build`)**: Compiled cleanly (`57/57` static pages generated, all dynamic `/dashboard/*` and API routes built cleanly).

---

## 8. Remaining Bottlenecks & Next Follow-Ups

1. **`auth.getUser()` Network Hop in `proxy.ts` + SSR (`~400ms × 2`)**: Keeping `getUser()` in both `proxy.ts` and `currentUser()` preserves full token rotation and revocation checks, costing ~400ms per hop to the hosted Supabase Auth endpoint. If local asymmetric JWT JWKS verification (`supabase.auth.getClaims()`) is enabled on the Supabase project later, `currentUser()` could skip the second remote `/auth/v1/user` round-trip when `proxy.ts` already validated the request.
2. **Public Storefront (`/[slug]` warm `~1.9s`)**: `/urbannest-realty-demo` was outside the dashboard optimization scope and still takes `~1.9s` warm; auditing its public catalog query fan-out is a worthwhile follow-up.
3. **Single-Row RPCs for `AgencyOverviewSection` (`Super Admin`)**: `AgencyOverviewSection.tsx` still aggregates `properties.select("agency_id")` in Node JS (`limit(10000)`). When total platform properties grow significantly, replace this with a grouped SQL view/RPC.
