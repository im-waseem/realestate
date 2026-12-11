# NammaBhoomi — Technical SEO Checklist (`docs/seo-technical-checklist.md`)

## 1. Crawlability & Indexation
- [x] `app/robots.ts` allows `/`, `/properties`, `/properties/`, `/features`, `/features/`, `/guide`, `/guide/`, `/register`, `/media/`, `/opengraph-image`, and all trust paths.
- [x] `app/robots.ts` disallows `/dashboard`, `/login`, `/forgot-password`, `/reset-password`, `/invite`, `/no-access`, `/account-status`, `/demo`, `/api/`.
- [x] `app/sitemap.ts` emits absolute canonical URLs only, excludes private/auth/unpublished/suspended records, includes image entries, and uses real timestamps.
- [x] Non-canonical routes (`/agency/[id]`, `/properties/[id]` for public properties) issue 308 `permanentRedirect` to `/[slug]` and `/[slug]/property/[propertyId]`.
- [x] `www.nammabhoomi.in` redirects permanently (308) to `https://nammabhoomi.in` in `next.config.ts`.
- [x] Parameterized filter/sort/pagination pages set `robots: { index: false, follow: true }` and canonicalize to the base URL.
- [x] Thin/empty agency storefronts (0 public listings and empty description) are marked `noindex, follow` and omitted from `sitemap.xml`.

## 2. Metadata & Language
- [x] `<html lang="en-IN">` configured in `app/layout.tsx`.
- [x] Consistent `metadataBase` (`https://nammabhoomi.in`) and `buildPageMetadata` helper across all public pages.
- [x] Dynamic metadata on `/[slug]` and `/[slug]/property/[propertyId]` built strictly from public-safe fields.
- [x] Branded 1200×630 default Open Graph image at `app/opengraph-image.tsx`.

## 3. Image SEO & Media Delivery
- [x] `next.config.ts` enables `formats: ["image/avif", "image/webp"]`.
- [x] `app/media/[name]/route.ts` serves public property/logo assets with `Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800`, while keeping private uploads `private, no-store`.
- [x] Property cards, gallery images, and showcase images include descriptive `alt` text with property title, type, and location; decorative icons/background textures use `alt=""`.

## 4. Mobile Usability & Core Web Vitals (INP / LCP / CLS)
- [x] `MotionReveal` and `MotionStagger` use async `IntersectionObserver` without synchronous `getBoundingClientRect()` layout reflow on mount.
- [x] `PropertyDetailsDialog` is lazy-loaded via `next/dynamic({ ssr: false })` on homepage and property cards.
- [x] Mobile `@media (max-width: 767px)` uses `16px` input font sizes (preventing iOS zoom), `>= 44px` interactive tap targets, `touch-action: manipulation`, `overflow-x: clip`, and lighter `backdrop-filter: blur(10px)` for smooth mobile interaction latency.

## 5. Security & Privacy Invariants
- [x] Supabase RLS, private `property-photos` and `agency-rera-documents` buckets, and auth gates on `/dashboard/**` remain intact.
- [x] Public queries (`lib/seo/public-catalog.ts`, `lib/public-agency.ts`, public RPCs) never return `owner_name`, `owner_phone`, `owner_email`, exact `lat`/`lng`, or `address` of listings.
- [x] Closed (`sold`/`rented`), `draft`, `withdrawn`, and `publicly_visible = FALSE` listings and `is_active = FALSE` agencies return `404` on public routes.

## 6. Verification Commands
- `npm run lint` — ESLint & Next Core Web Vitals rules
- `npx tsc --noEmit` — TypeScript check
- `npm test` — Vitest unit & SEO validation suite
- `npm run build` — Production Next.js build
